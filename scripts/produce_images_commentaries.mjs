#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createClient } from '@supabase/supabase-js';
import { loadApprovedImageSet, isImageApprovedForCommentary } from './image_triage_guard.mjs';
import { solveImageQuestionDeep, extractQuestionImageUrls, resolveImageRef, isImagePathText } from './solve_images_engine.mjs';

const REVIEW_DIR = 'C:/Users/froge/.gemini/antigravity/brain/6da6904c-c2d0-4f4e-8e1b-48ab6c75d1d3/scratch/gineco_img_test';
const REVIEW_BATCH_FILE = path.join(REVIEW_DIR, 'review_batch.json');

async function saveImageToReviewDir(ref, outName) {
  const resolved = resolveImageRef(ref);
  if (!resolved) return null;
  fs.mkdirSync(REVIEW_DIR, { recursive: true });
  const dst = path.join(REVIEW_DIR, outName);
  try {
    if (resolved.startsWith('http')) {
      const r = await fetch(resolved, { signal: AbortSignal.timeout(15000) });
      if (!r.ok) return null;
      fs.writeFileSync(dst, Buffer.from(await r.arrayBuffer()));
      return outName;
    } else if (fs.existsSync(resolved)) {
      fs.copyFileSync(resolved, dst);
      return outName;
    }
  } catch { }
  return null;
}

async function pushDivergenceToLocalhost(q, res) {
  try {
    fs.mkdirSync(REVIEW_DIR, { recursive: true });
    const items = fs.existsSync(REVIEW_BATCH_FILE) ? JSON.parse(fs.readFileSync(REVIEW_BATCH_FILE, 'utf8')) : [];
    if (items.some(x => x.id === q.id)) return;

    const slug = String(q.id).slice(0, 12);
    const stmtUrl = (Array.isArray(q.images) && q.images[0]) ? q.images[0] : '';
    const stmtImg = stmtUrl ? await saveImageToReviewDir(stmtUrl, `div_${slug}_stmt.webp`) : null;

    const optsOut = [];
    for (const o of Array.isArray(res.options) ? res.options : []) {
      const l = String(o.letter || '').toUpperCase();
      let optImg = null;
      if (isImagePathText(o.text)) {
        optImg = await saveImageToReviewDir(o.text, `div_${slug}_opt_${l}.webp`);
      }
      optsOut.push({
        letter: l,
        ...(optImg ? { img: optImg } : { text: o.text || '' }),
        explanation: o.explanation || ''
      });
    }

    const comm = String(res.commentary || '');
    const mainMatch = comm.match(/Principal Motivo de Erro:\s*\n([\s\S]*?)(?:\n\nTake-Home Message:|$)/i);
    const thMatch = comm.match(/Take-Home Message:\s*\n([\s\S]*?)(?:\n\n(?:Evolu|Refer)|$)/i);
    const bodyOnly = comm.split(/\n\nPrincipal Motivo de Erro:/i)[0].trim();

    items.push({
      idx: items.length + 1,
      id: q.id,
      code: q.code,
      banca: q.banca || q.institution || 'Oficial',
      year: q.year || '',
      tema: `${q.especialidade || ''} · ${q.tema || ''}`.trim(),
      db_gabarito: String(q.correct_answer || '').toUpperCase(),
      visual_gabarito: res.suggestedVisualLetter,
      status: 'DIVERGENCIA_GABARITO',
      statement_img: stmtImg,
      statement: q.statement || '',
      imageAnalysis: res.imageAnalysis || '',
      finalCommentary: bodyOnly,
      mainErrorReason: mainMatch ? mainMatch[1].trim() : '',
      takeHomeMessage: thMatch ? thMatch[1].trim() : '',
      options: optsOut
    });
    fs.writeFileSync(REVIEW_BATCH_FILE, JSON.stringify(items, null, 2), 'utf8');
  } catch (e) {
    console.warn(`  ⚠️ Falha ao enviar divergência ${q.code} para localhost:3340:`, e.message);
  }
}

const env = {};
if (fs.existsSync('.env.local')) {
  for (const l of fs.readFileSync('.env.local', 'utf8').split('\n')) {
    const t = l.trim();
    if (!t || t.startsWith('#')) continue;
    const i = t.indexOf('=');
    if (i > 0) env[t.slice(0, i).trim()] = t.slice(i + 1).trim().replace(/^['"]|['"]$/g, '');
  }
}

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SECRET_KEY || env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false, autoRefreshToken: false } }
);

const getArg = (flag, def = null) => {
  const f = process.argv.find(a => a.startsWith(`${flag}=`));
  return f ? f.split('=')[1].trim() : def;
};

const SOURCE_TABLE = getArg('--table', 'questions_direto');
const MODE = getArg('--mode', 'all');
const BATCH_SIZE = parseInt(getArg('--batch', '20'), 10);
const CONCURRENCY = parseInt(getArg('--workers', '2'), 10);
const INTERVAL_MIN = parseFloat(getArg('--interval-min', '6'));
const THINKING_LEVEL = getArg('--thinking', 'low');
const MODEL_OVERRIDE = getArg('--model', null);
const AUDIT_ONLY = process.argv.includes('--audit-only');
const DRY_RUN = process.argv.includes('--dry-run');
const LOOP_MODE = process.argv.includes('--loop');

const STATE_PATH = path.resolve('data/backups/produce_images_state.json');
const DB_PATH = path.resolve('data/supabase_tables/supabase_tables.db');

function loadState() {
  try {
    if (fs.existsSync(STATE_PATH)) return JSON.parse(fs.readFileSync(STATE_PATH, 'utf8'));
  } catch { }
  return { updatedAt: null, cycles: 0, totalOk: 0, totalFail: 0, visuallyVerified: {} };
}

function saveState(state) {
  state.updatedAt = new Date().toISOString();
  fs.mkdirSync(path.dirname(STATE_PATH), { recursive: true });
  fs.writeFileSync(STATE_PATH, JSON.stringify(state, null, 2), 'utf8');
}

async function fetchReadyImageQuestions(approvedSet, state) {
  const ids = Array.from(approvedSet);
  const readyUncommented = [];
  const readyReverify = [];
  let blockedNoImg = 0;
  let blockedNoGab = 0;
  let alreadyVerified = 0;

  for (let i = 0; i < ids.length; i += 200) {
    const chunk = ids.slice(i, i + 200);
    const { data, error } = await supabase
      .from(SOURCE_TABLE)
      .select('id,code,institution,banca,year,especialidade,tema,type,has_gabarito,correct_answer,is_anulada,commentary_tier,statement,options,images')
      .in('id', chunk);

    if (error) throw new Error(`Supabase fetch error: ${error.message}`);

    for (const r of data || []) {
      if (!isImageApprovedForCommentary(approvedSet, r)) continue;
      if (state.visuallyVerified[r.id]) {
        alreadyVerified++;
        continue;
      }
      if (extractQuestionImageUrls(r).length === 0) {
        blockedNoImg++;
        continue;
      }
      const ans = String(r.correct_answer || '').trim().toUpperCase();
      const hasValidGab = Boolean(r.has_gabarito) && (['A', 'B', 'C', 'D', 'E'].includes(ans) || Boolean(r.is_anulada));
      const isDiscWithGab = Boolean(r.has_gabarito) && /(discurs|dissert|aberta)/i.test(String(r.type || ''));
      if (!hasValidGab && !isDiscWithGab && !r.is_anulada) {
        blockedNoGab++;
        continue;
      }

      if (r.commentary_tier === 'nao_comentada' || r.commentary_tier === 'comentada_parcial') {
        readyUncommented.push(r);
      } else {
        readyReverify.push(r);
      }
    }
  }

  const queue = MODE === 'uncommented'
    ? readyUncommented
    : [...readyUncommented, ...readyReverify];

  return {
    queue,
    summary: {
      table: SOURCE_TABLE,
      approvedInTriage: approvedSet.size,
      alreadyVisuallyVerified: alreadyVerified,
      blockedNoImageUrl: blockedNoImg,
      blockedNoGabarito: blockedNoGab,
      readyUncommented: readyUncommented.length,
      readyReverifyOld: readyReverify.length,
      totalReadyNow: queue.length
    }
  };
}

async function runCycle(cycleNum, db, sqliteUpd, state) {
  const approvedSet = await loadApprovedImageSet(supabase, SOURCE_TABLE);
  const { queue, summary } = await fetchReadyImageQuestions(approvedSet, state);

  console.log(`\n🖼️ [Imagens - Ciclo #${cycleNum}] Resumo da Fila (${SOURCE_TABLE}):`, JSON.stringify(summary));
  if (AUDIT_ONLY) return { done: true };

  const batch = queue.slice(0, BATCH_SIZE);
  if (batch.length === 0) {
    console.log('✅ Todas as questões elegíveis com imagem aprovada já foram processadas visualmente.');
    return { done: true };
  }

  const models = MODEL_OVERRIDE ? [MODEL_OVERRIDE] : undefined;
  let ok = 0, fail = 0, idx = 0;

  async function worker() {
    while (true) {
      const i = idx++;
      if (i >= batch.length) return;
      const q = batch[i];
      try {
        const res = await solveImageQuestionDeep(q, { models, thinkingLevel: THINKING_LEVEL });
        if (res.visualGabaritoDivergence) {
          if (!state.divergences) state.divergences = {};
          state.divergences[q.id] = {
            code: q.code,
            dbGabarito: q.correct_answer,
            suggestedVisualLetter: res.suggestedVisualLetter,
            imageAnalysis: res.imageAnalysis,
            model: res.model,
            detectedAt: new Date().toISOString()
          };
          if (!DRY_RUN) {
            saveState(state);
            await pushDivergenceToLocalhost(q, res);
          }
          fail++;
          console.warn(`  ⚠️ ${q.code} (${res.imageCount} img | ${res.model}) -> DIVERGÊNCIA VISUAL (Banco=${q.correct_answer} vs Visual=${res.suggestedVisualLetter}) — enviada ao localhost:3340.`);
          continue;
        }
        if (!DRY_RUN) {
          const { data, error } = await supabase
            .from(SOURCE_TABLE)
            .update({ commentary: res.commentary, options: res.options })
            .eq('id', q.id)
            .select('id, commentary_tier');
          if (error || !data || data.length === 0) {
            throw new Error(error?.message || '0 rows updated');
          }
          if (db && sqliteUpd) {
            try {
              sqliteUpd.run(res.commentary, JSON.stringify(res.options), data[0].commentary_tier || 'padrao_ouro', q.id, `questions_${q.id}`, `questions_expansion_direto_${q.id}`);
            } catch { }
          }
          state.visuallyVerified[q.id] = {
            code: q.code,
            model: res.model,
            imageCount: res.imageCount,
            imageAnalysis: res.imageAnalysis,
            verifiedAt: new Date().toISOString()
          };
          saveState(state);
        }
        ok++;
        console.log(`  [${ok + fail}/${batch.length}] ${q.code} (${res.imageCount} img | ${res.model}) -> ${DRY_RUN ? 'DRY_RUN_OK' : 'padrao_ouro_visual'}`);
      } catch (err) {
        fail++;
        console.error(`  ❌ ${q.code}: ${err.message}`);
      }
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  state.cycles++;
  state.totalOk += ok;
  state.totalFail += fail;
  if (!DRY_RUN) saveState(state);

  console.log(`📊 Ciclo #${cycleNum} finalizado: ok=${ok}/${batch.length} | fail=${fail}`);
  return { done: false };
}

async function main() {
  const db = fs.existsSync(DB_PATH) ? new DatabaseSync(DB_PATH) : null;
  if (db) db.exec('PRAGMA busy_timeout = 10000;');
  const sqliteUpd = db
    ? db.prepare('UPDATE questions_curated_staging SET commentary = ?, options = ?, commentary_tier = ? WHERE id IN (?,?,?)')
    : null;

  const state = loadState();
  let cycle = 1;
  while (true) {
    try {
      const res = await runCycle(cycle++, db, sqliteUpd, state);
      if (AUDIT_ONLY || !LOOP_MODE || res.done) break;
    } catch (err) {
      console.error(`⚠️ Erro transitório no ciclo #${cycle - 1}: ${err.message}`);
      if (AUDIT_ONLY || !LOOP_MODE) throw err;
    }
    console.log(`⏳ Aguardando ${INTERVAL_MIN} min antes do próximo lote de imagens...`);
    await new Promise(r => setTimeout(r, INTERVAL_MIN * 60 * 1000));
  }
  if (db) db.close();
}

main().catch(err => {
  console.error('❌ FATAL produce_images_commentaries:', err.message);
  process.exit(1);
});
