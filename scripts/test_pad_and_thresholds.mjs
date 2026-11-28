import fs from 'fs';
import path from 'path';
import sharp from 'sharp';

const TPL_DIR = path.resolve('data/watermark_templates');

async function loadNoHatTemplate() {
  const src = 'public/images/questoes/ginecologia/analise-a-imagem-a-seguir-com-uma-tumoracao-com-essas-caract-01.webp';
  const { data, info } = await sharp(src)
    .extract({ left: 238, top: 158, width: 168, height: 132 })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const tpl = new Float32Array(info.width * info.height);
  for (let i = 0, j = 0; i < data.length; i += info.channels, j++) {
    tpl[j] = Math.max(-25, Math.min(25, data[i+2] - data[i]));
  }
  return { data: tpl, w: info.width, h: info.height, name: 'no_hat', crossBox: [0.54, 0.08, 0.88, 0.50] };
}

async function loadHatTemplate() {
  const src = path.join(TPL_DIR, 'example_hat_21817.webp');
  const crop = { left: 305, top: 265, width: 315, height: 275 };
  const { data, info } = await sharp(src)
    .extract(crop)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const tpl = new Float32Array(info.width * info.height);
  for (let i = 0, j = 0; i < data.length; i += info.channels, j++) {
    const br = data[i+2] - data[i];
    tpl[j] = Math.abs(br) > 25 ? 0 : br;
  }
  return { data: tpl, w: info.width, h: info.height, name: 'with_hat', crossBox: [0.52, 0.25, 0.85, 0.62] };
}

function resizeTemplate(tpl, tw, th) {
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

  return {
    data: out, w: tw, h: th, norm: Math.sqrt(normSq) || 1,
    cross: { data: cross, x0, y0, w: cw, h: ch, norm: Math.sqrt(cNormSq) || 1 }
  };
}

function matchZNCC(imgMap, iw, ih, rt, stride = 4) {
  const { data: tData, w: tw, h: th, norm: tNorm, cross } = rt;
  if (tw > iw || th > ih) return { full: 0, crossScore: 0, combined: 0 };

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
    if (varPerPx < 1.5) return { full: 0, cScore: 0, combined: 0 };
    const full = dot / (Math.sqrt(varPerPx * n) * tNorm);
    if (full < 0.35) return { full, cScore: 0, combined: full * 0.5 };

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
    const cScore = cVarPerPx < 1.5 ? 0 : cDot / (Math.sqrt(cVarPerPx * cn) * cross.norm);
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

async function scoreImage(imgPath, templates) {
  const meta = await sharp(imgPath).metadata();
  const maxDim = Math.max(meta.width, meta.height);
  const scale = maxDim > 260 ? 260 / maxDim : 1;
  const targetW = Math.max(32, Math.round(meta.width * scale));
  const targetH = Math.max(32, Math.round(meta.height * scale));

  const { data } = await sharp(imgPath)
    .resize(targetW, targetH, { fit: 'fill' })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const imgMap = new Float32Array(targetW * targetH);
  for (let i = 0, j = 0; i < data.length; i += 4, j++) {
    const br = data[i+2] - data[i];
    imgMap[j] = Math.abs(br) > 30 ? 0 : br;
  }

  let best = { combined: 0, full: 0, crossScore: 0, template: '', scaleW: 0 };
  const testWidths = [44, 64, 88, 116];
  for (const tpl of templates) {
    for (const tw of testWidths) {
      const th = Math.round(tw * (tpl.h / tpl.w));
      if (tw > targetW || th > targetH) continue;
      const rt = resizeTemplate(tpl, tw, th);
      const res = matchZNCC(imgMap, targetW, targetH, rt, 4);
      if (res.combined > best.combined) {
        best = { ...res, template: tpl.name, scaleW: tw };
      }
    }
  }
  return best;
}

const templates = [await loadNoHatTemplate(), await loadHatTemplate()];
const sanarFiles = fs.readdirSync('data/imagens_resgatadas_gate6')
  .filter(f => f.endsWith('_sanar.webp'))
  .slice(0, 30)
  .map(f => path.join('data/imagens_resgatadas_gate6', f));

let maxNeg = 0;
const flaggedNegs = [];
const t0 = Date.now();
for (const n of sanarFiles) {
  const r = await scoreImage(n, templates);
  if (r.combined > maxNeg) maxNeg = r.combined;
  if (r.combined >= 0.50) flaggedNegs.push({ file: path.basename(n), ...r });
}
const elapsed = Date.now() - t0;
console.log(`Scanned 30 Sanar images in ${elapsed}ms (${(elapsed/30).toFixed(1)}ms/img). Max score: ${maxNeg.toFixed(4)}`);
console.log('Sanar images >= 0.50:', flaggedNegs);
