import fs from 'fs';
import path from 'path';
import os from 'os';
import { Worker, isMainThread, parentPort, workerData } from 'worker_threads';
import { DatabaseSync } from 'node:sqlite';
import sharp from 'sharp';
import crypto from 'crypto';

const TPL_DIR = path.resolve('data/watermark_templates');

function buildResizedTemplates(rawTemplates, widths) {
  const result = [];
  for (const tpl of rawTemplates) {
    for (const tw of widths) {
      const th = Math.round(tw * (tpl.h / tpl.w));
      const out = new Float32Array(tw * th);
      const scaleX = tpl.w / tw;
      const scaleY = tpl.h / th;
      for (let y = 0; y < th; y++) {
        const sy = Math.min(tpl.h - 1, Math.floor(y * scaleY));
        for (let x = 0; x < tw; x++) {
          const sx = Math.min(tpl.w - 1, Math.floor(x * scaleX));
          out[y * tw + x] = tpl.data[sy * tpl.w + sx];
        }
      }
      let sum = 0;
      for (let i = 0; i < out.length; i++) sum += out[i];
      const mean = sum / out.length;
      let normSq = 0;
      for (let i = 0; i < out.length; i++) {
        out[i] -= mean;
        normSq += out[i] * out[i];
      }

      const [cx0, cy0, cx1, cy1] = tpl.crossBox;
      const x0 = Math.floor(cx0 * tw), y0 = Math.floor(cy0 * th);
      const cw = Math.max(4, Math.floor((cx1 - cx0) * tw));
      const ch = Math.max(4, Math.floor((cy1 - cy0) * th));
      const cross = new Float32Array(cw * ch);
      let cSum = 0;
      for (let y = 0; y < ch; y++) {
        for (let x = 0; x < cw; x++) {
          const v = out[(y0 + y) * tw + (x0 + x)] + mean;
          cross[y * cw + x] = v;
          cSum += v;
        }
      }
      const cMean = cSum / cross.length;
      let cNormSq = 0;
      for (let i = 0; i < cross.length; i++) {
        cross[i] -= cMean;
        cNormSq += cross[i] * cross[i];
      }

      result.push({
        name: tpl.name,
        w: tw,
        h: th,
        data: out,
        norm: Math.sqrt(normSq) || 1,
        cross: { data: cross, x0, y0, w: cw, h: ch, norm: Math.sqrt(cNormSq) || 1 }
      });
    }
  }
  return result;
}

function matchZNCC(imgMap, iw, ih, rt, stride = 4) {
  const { data: tData, w: tw, h: th, norm: tNorm, cross } = rt;
  if (tw > iw || th > ih) return { full: 0, crossScore: 0, combined: 0, x: 0, y: 0 };

  let bestCombined = -1, bestFull = 0, bestCross = 0, bestX = 0, bestY = 0;
  const n = tw * th;
  const cn = cross.w * cross.h;

  const evalAt = (ox, oy) => {
    let sumI = 0, sumI2 = 0, dot = 0;
    for (let y = 0; y < th; y++) {
      const rowOff = (oy + y) * iw + ox;
      const tRowOff = y * tw;
      for (let x = 0; x < tw; x++) {
        const iv = imgMap[rowOff + x];
        sumI += iv;
        sumI2 += iv * iv;
        dot += iv * tData[tRowOff + x];
      }
    }
    const meanI = sumI / n;
    const varPerPx = (sumI2 - n * meanI * meanI) / n;
    if (varPerPx < 2.2) return { full: 0, cScore: 0, combined: 0 };
    const full = dot / (Math.sqrt(varPerPx * n) * tNorm);
    if (full < 0.38) return { full, cScore: 0, combined: full * 0.5 };

    let cSumI = 0, cSumI2 = 0, cDot = 0;
    const cox = ox + cross.x0, coy = oy + cross.y0;
    for (let y = 0; y < cross.h; y++) {
      const rowOff = (coy + y) * iw + cox;
      const cRowOff = y * cross.w;
      for (let x = 0; x < cross.w; x++) {
        const iv = imgMap[rowOff + x];
        cSumI += iv;
        cSumI2 += iv * iv;
        cDot += iv * cross.data[cRowOff + x];
      }
    }
    const cMeanI = cSumI / cn;
    const cVarPerPx = (cSumI2 - cn * cMeanI * cMeanI) / cn;
    const cScore = cVarPerPx < 2.0 ? 0 : cDot / (Math.sqrt(cVarPerPx * cn) * cross.norm);
    const combined = 0.65 * full + 0.35 * cScore;
    return { full, cScore, combined };
  };

  for (let oy = 0; oy <= ih - th; oy += stride) {
    for (let ox = 0; ox <= iw - tw; ox += stride) {
      const r = evalAt(ox, oy);
      if (r.combined > bestCombined) {
        bestCombined = r.combined; bestFull = r.full; bestCross = r.cScore;
        bestX = ox; bestY = oy;
      }
    }
  }

  if (stride > 1) {
    const minY = Math.max(0, bestY - stride), maxY = Math.min(ih - th, bestY + stride);
    const minX = Math.max(0, bestX - stride), maxX = Math.min(iw - tw, bestX + stride);
    for (let oy = minY; oy <= maxY; oy++) {
      for (let ox = minX; ox <= maxX; ox++) {
        const r = evalAt(ox, oy);
        if (r.combined > bestCombined) {
          bestCombined = r.combined; bestFull = r.full; bestCross = r.cScore;
          bestX = ox; bestY = oy;
        }
      }
    }
  }

  return { full: bestFull, crossScore: bestCross, combined: bestCombined, x: bestX, y: bestY };
}

if (!isMainThread) {
  sharp.cache(false);
  const { tasks, rawTemplates } = workerData;
  const resizedTemplates = buildResizedTemplates(rawTemplates, [56, 76, 100, 128]);

  async function processOne(task) {
    try {
      let buf = null;
      if (task.localPath && fs.existsSync(task.localPath)) {
        buf = fs.readFileSync(task.localPath);
      } else if (task.url && task.url.startsWith('http')) {
        const res = await fetch(task.url);
        if (!res.ok) return { ...task, status: 'http_error_' + res.status };
        buf = Buffer.from(await res.arrayBuffer());
      } else {
        return { ...task, status: 'missing_file' };
      }

      const sha256 = crypto.createHash('sha256').update(buf).digest('hex');
      const meta = await sharp(buf).metadata();
      const origW = meta.width || 0, origH = meta.height || 0;
      if (origW < 32 || origH < 32) {
        return { ...task, status: 'too_small', origW, origH, sha256 };
      }

      const maxDim = Math.max(origW, origH);
      const scale = maxDim > 260 ? 260 / maxDim : 1;
      const targetW = Math.max(32, Math.round(origW * scale));
      const targetH = Math.max(32, Math.round(origH * scale));

      const { data } = await sharp(buf)
        .resize(targetW, targetH, { fit: 'fill' })
        .ensureAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });

      // Pad 24px on all 4 sides with 0 so edge/partially cropped marks can still match
      const PAD = 24;
      const pw = targetW + PAD * 2;
      const ph = targetH + PAD * 2;
      const imgMap = new Float32Array(pw * ph);

      for (let y = 0; y < targetH; y++) {
        for (let x = 0; x < targetW; x++) {
          const i = (y * targetW + x) * 4;
          const br = data[i+2] - data[i];
          imgMap[(y + PAD) * pw + (x + PAD)] = Math.abs(br) > 30 ? 0 : br;
        }
      }

      let best = { combined: 0, full: 0, crossScore: 0, template: '', scaleW: 0 };
      for (const rt of resizedTemplates) {
        if (rt.w > pw || rt.h > ph) continue;
        const r = matchZNCC(imgMap, pw, ph, rt, 4);
        if (r.combined > best.combined) {
          best = { ...r, template: rt.name, scaleW: rt.w };
        }
      }

      return {
        ...task,
        status: 'ok',
        origW,
        origH,
        sha256,
        combined: Number(best.combined.toFixed(4)),
        full: Number(best.full.toFixed(4)),
        crossScore: Number(best.crossScore.toFixed(4)),
        template: best.template,
        scaleW: best.scaleW
      };
    } catch (err) {
      return { ...task, status: 'error_' + err.message };
    }
  }

  for (const t of tasks) {
    const res = await processOne(t);
    parentPort.postMessage(res);
  }
  process.exit(0);
}

// MAIN THREAD
const db = new DatabaseSync('data/supabase_tables/supabase_tables.db');

const DIRS = [
  path.resolve('data/imagens_resgatadas_gate6'),
  path.resolve('data/imagens_banco_geral'),
  path.resolve('data/imagens_provaderesidencia'),
  path.resolve('data/imagens_convertidas_webp'),
  path.resolve('data/imagens_medq_originais'),
  path.resolve('public/images/questoes/ginecologia'),
  path.resolve('public/images/questoes/urologia'),
  path.resolve('data/sanar_media/webp')
];

const dirIndex = new Map();
for (const d of DIRS) {
  if (!fs.existsSync(d)) continue;
  for (const f of fs.readdirSync(d)) {
    if (!dirIndex.has(f)) dirIndex.set(f, path.join(d, f));
  }
}

function resolveLocal(url) {
  if (!url) return null;
  const clean = url.split('?')[0];
  const pubPath = path.resolve('public', clean.replace(/^\/+/, ''));
  if (fs.existsSync(pubPath)) return pubPath;
  const base = path.basename(clean);
  if (dirIndex.has(base)) return dirIndex.get(base);
  return null;
}

// Load raw templates
async function getRawTemplates() {
  const s1 = 'public/images/questoes/ginecologia/analise-a-imagem-a-seguir-com-uma-tumoracao-com-essas-caract-01.webp';
  const r1 = await sharp(s1).extract({ left: 238, top: 158, width: 168, height: 132 }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const d1 = new Float32Array(r1.info.width * r1.info.height);
  for (let i = 0, j = 0; i < r1.data.length; i += r1.info.channels, j++) {
    d1[j] = Math.max(-25, Math.min(25, r1.data[i+2] - r1.data[i]));
  }

  const s2 = path.join(TPL_DIR, 'example_hat_21817.webp');
  const r2 = await sharp(s2).extract({ left: 305, top: 265, width: 315, height: 275 }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const d2 = new Float32Array(r2.info.width * r2.info.height);
  for (let i = 0, j = 0; i < r2.data.length; i += r2.info.channels, j++) {
    const br = r2.data[i+2] - r2.data[i];
    d2[j] = Math.abs(br) > 25 ? 0 : br;
  }

  return [
    { name: 'no_hat', w: r1.info.width, h: r1.info.height, data: d1, crossBox: [0.54, 0.08, 0.88, 0.50] },
    { name: 'with_hat', w: r2.info.width, h: r2.info.height, data: d2, crossBox: [0.52, 0.25, 0.85, 0.62] }
  ];
}

const baseRows = db.prepare(`
  SELECT id, code, year, institution, banca, images
  FROM questions_curated_staging
  WHERE (source_tables LIKE '%"questions"%' OR id LIKE 'questions_%')
    AND id NOT LIKE 'questions_expansion_%'
    AND images IS NOT NULL AND images != '[]' AND images != ''
`).all();

const tasks = [];
for (const row of baseRows) {
  let imgs = [];
  try { imgs = JSON.parse(row.images); } catch { imgs = [row.images]; }
  imgs.forEach((url, idx) => {
    let origin = 'other';
    if (url.includes('_sanar.webp')) origin = 'sanar';
    else if (url.includes('manual_')) origin = 'manual';
    else if (url.includes('_queue.webp')) origin = 'queue';
    else if (url.includes('banco_geral')) origin = 'banco_geral';
    else if (url.includes('ginecologia') || url.includes('urologia')) origin = 'gineco_uro';
    else if (url.includes('medq_originais')) origin = 'medq_originais';
    else if (url.includes('imagens_convertidas')) origin = 'imagens_convertidas';

    tasks.push({
      id: row.id.replace(/^questions_/, ''),
      fullId: row.id,
      code: row.code || '',
      year: row.year || '',
      institution: row.institution || '',
      banca: row.banca || '',
      imgIndex: idx + 1,
      url,
      origin,
      localPath: resolveLocal(url)
    });
  });
}

console.log(`Total base questions with images: ${baseRows.length} | Total image items to scan: ${tasks.length}`);

const rawTemplates = await getRawTemplates();
const numWorkers = Math.min(8, os.cpus().length || 4);
const chunkSize = Math.ceil(tasks.length / numWorkers);
const results = [];
let completed = 0;
const tStart = Date.now();

await new Promise((resolve) => {
  let finishedWorkers = 0;
  for (let w = 0; w < numWorkers; w++) {
    const slice = tasks.slice(w * chunkSize, (w + 1) * chunkSize);
    if (slice.length === 0) {
      finishedWorkers++;
      if (finishedWorkers === numWorkers) resolve();
      continue;
    }
    const worker = new Worker(new URL(import.meta.url), {
      workerData: { tasks: slice, rawTemplates }
    });
    worker.on('message', (msg) => {
      results.push(msg);
      completed++;
      if (completed % 250 === 0 || completed === tasks.length) {
        const elapsed = ((Date.now() - tStart) / 1000).toFixed(1);
        process.stdout.write(`\rScanned ${completed}/${tasks.length} images (${elapsed}s)...`);
      }
    });
    worker.on('exit', () => {
      finishedWorkers++;
      if (finishedWorkers === numWorkers) resolve();
    });
  }
});

console.log('\nScan finished!');

// Classify results
// Confirmed: combined >= 0.70 AND crossScore >= 0.72
// Suspect/Borderline: (combined >= 0.56 AND crossScore >= 0.68) OR (full >= 0.50 AND crossScore >= 0.75)
const confirmed = [];
const suspect = [];
const errors = [];

for (const r of results) {
  if (r.status !== 'ok') {
    errors.push(r);
    continue;
  }
  if (r.combined >= 0.70 && r.crossScore >= 0.72) {
    confirmed.push({ ...r, tier: 'confirmed' });
  } else if ((r.combined >= 0.56 && r.crossScore >= 0.68) || (r.full >= 0.48 && r.crossScore >= 0.76)) {
    suspect.push({ ...r, tier: 'suspect' });
  }
}

const byOrigin = {};
for (const r of [...confirmed, ...suspect]) {
  if (!byOrigin[r.origin]) byOrigin[r.origin] = { confirmed: 0, suspect: 0 };
  byOrigin[r.origin][r.tier]++;
}

console.log('\n=== AUDIT SUMMARY (Base 132k Questions) ===');
console.log(`Total images scanned: ${results.length}`);
console.log(`Errors/Missing: ${errors.length}`);
console.log(`Confirmed MedQ Mascot Watermark: ${confirmed.length}`);
console.log(`Suspect / Borderline (colored/cropped backgrounds): ${suspect.length}`);
console.log('Breakdown by image origin:');
console.table(byOrigin);

const outJson = {
  generated_at: new Date().toISOString(),
  total_questions: baseRows.length,
  total_images_scanned: results.length,
  confirmed_count: confirmed.length,
  suspect_count: suspect.length,
  errors_count: errors.length,
  by_origin: byOrigin,
  confirmed,
  suspect,
  errors
};

fs.writeFileSync('data/base_132k_mascot_watermark_audit.json', JSON.stringify(outJson, null, 2), 'utf8');

// Also write CSV matching user's format
const csvLines = ['id;code;year;institution;banca;origin;img_index;url;width;height;sha256;tier;template;combined_score;full_score;cross_score'];
for (const r of [...confirmed, ...suspect]) {
  csvLines.push([
    r.id, r.code, r.year, r.institution, r.banca, r.origin, r.imgIndex,
    r.url, r.origW, r.origH, r.sha256, r.tier, r.template,
    r.combined, r.full, r.crossScore
  ].join(';'));
}
fs.writeFileSync('data/base_132k_mascot_watermark_flagged.csv', csvLines.join('\n'), 'utf8');
console.log('Saved data/base_132k_mascot_watermark_audit.json and data/base_132k_mascot_watermark_flagged.csv');
