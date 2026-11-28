import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createClient } from '@supabase/supabase-js';
import {
  API_KEYS,
  getSpecialtyGuideline,
  sanitizeText,
  fetchImagePart,
  solveQuestionDeep,
  solveOptionExplanationsOnly
} from './solve_questions_engine.mjs';

const env = {};
if (fs.existsSync('.env.local')) {
  for (const l of fs.readFileSync('.env.local', 'utf8').split('\n')) {
    const t = l.trim();
    if (!t || t.startsWith('#')) continue;
    const i = t.indexOf('=');
    if (i > 0) env[t.slice(0, i).trim()] = t.slice(i + 1).trim().replace(/^['"]|['"]$/g, '');
  }
}

const supabase = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false }
});

const LITE_MODELS = [
  'gemini-3.1-flash-lite',
  'gemini-3.1-flash-lite-preview',
  'gemini-3.5-flash-lite',
  'gemini-flash-lite-latest'
];

const argBatch = process.argv.find(a => a.startsWith('--batch='));
const BATCH_SIZE = argBatch ? parseInt(argBatch.split('=')[1], 10) : 30;
const argWorkers = process.argv.find(a => a.startsWith('--workers='));
const CONCURRENCY = argWorkers ? parseInt(argWorkers.split('=')[1], 10) : 3;
const argInterval = process.argv.find(a => a.startsWith('--interval-min='));
const INTERVAL_MIN = argInterval ? parseFloat(argInterval.split('=')[1]) : 10;
const LOOP_MODE = process.argv.includes('--loop');
const DRY_RUN = process.argv.includes('--dry-run');

const STATE_PATH = path.resolve('data/backups/repair_parcial_gemini_state.json');
const DB_PATH = path.resolve('data/supabase_tables/supabase_tables.db');

const hasBold = s => /\*\*[^*\n]{2,}\*\*/.test(String(s || ''));
const normalizeSemicolons = s => String(s || '').replace(/;\s*(\*\*)?([a-zà-úA-ZÀ-Ú0-9])/g, (_, b = '', c) => `. ${b}${c.toUpperCase()}`);
const sanitizePg = s => String(s || '').replace(/\u0000/g, '').replace(/\\u0000/g, '').replace(/[\u0000-\u0008\u000B-\u000C\u000E-\u001F]/g, '');

let pairCursor = 0;
const cooldownUntil = new Map();

function nextFreePair() {
  const now = Date.now();
  const total = API_KEYS.length * LITE_MODELS.length;
  for (let i = 0; i < total; i++) {
    const idx = (pairCursor + i) % total;
    const keyIdx = Math.floor(idx / LITE_MODELS.length);
    const model = LITE_MODELS[idx % LITE_MODELS.length];
    const pk = `${keyIdx}_${model}`;
    if ((cooldownUntil.get(pk) || 0) <= now) {
      pairCursor = (idx + 1) % total;
      return { key: API_KEYS[keyIdx], keyIdx, model, pk };
    }
  }
  return null;
}

function classifyParcial(r) {
  const ans = String(r.correct_answer || '').trim().toUpperCase();
  if (!r.has_gabarito || (!['A', 'B', 'C', 'D', 'E'].includes(ans) && !r.is_anulada)) return null;
  const opts = Array.isArray(r.options) ? r.options : [];
  if (opts.length < 2 || /(discurs|dissert|aberta)/i.test(String(r.type || ''))) return null;

  const comm = String(r.commentary || '').trim();
  const hasArmadilha = /(?:Armadilha da Questão|Principal Motivo(?:\s+(?:de|do)\s+Erro)?)\s*:/i.test(comm);
  const hasTakeHome = /(?:Take[- ]?Home Message|Pérola Prática)\s*:/i.test(comm);
  const withExpl = opts.filter(o => String(o?.explanation || '').trim().length >= 15).length;

  // Fase 1: Comentário bom + opções OK, falta apenas Armadilha e/ou Take-Home
  if (comm.length >= 150 && withExpl === opts.length && (!hasArmadilha || !hasTakeHome)) {
    return { phase: 1, label: 'armadilha_takehome', needArmadilha: !hasArmadilha, needTakeHome: !hasTakeHome };
  }
  // Fase 2: Comentário bom, mas faltam justificativas nas alternativas
  if (comm.length >= 150 && withExpl < opts.length) {
    return { phase: 2, label: 'justificativas', needArmadilha: !hasArmadilha, needTakeHome: !hasTakeHome };
  }
  // Fase 3: Comentário vazio ou curto (< 150 chars)
  if (comm.length < 150) {
    return { phase: 3, label: 'full_deep' };
  }
  return null;
}

async function generateMissingBlocks(q, needArmadilha, needTakeHome) {
  const goldAnswer = (q.correct_answer || '').trim().toUpperCase();
  const optsText = (q.options || []).map(o => `${o.letter}) ${o.text}`).join('\n');
  const fields = [];
  if (needArmadilha) fields.push(`  "armadilha": "1 a 2 frases objetivas explicando a pegadinha dos distratores com o ponto de confusão em **negrito**. Não comece com 'Armadilha:'."`);
  if (needTakeHome) fields.push(`  "takeHome": "1 a 2 frases densas com a pérola prática central e termo principal em **negrito**."`);

  const prompt = `${getSpecialtyGuideline(q.especialidade, q.tema)}
Gere EXCLUSIVAMENTE os blocos faltantes para completar o comentário abaixo, mantendo coerência total com o gabarito ${goldAnswer}.

Enunciado:
${q.statement || ''}

Alternativas:
${optsText}

Comentário já aprovado:
${q.commentary || ''}

REGRAS:
- Use **negrito** obrigatório nos termos-chave.
- Períodos diretos com ponto final (proibido usar ponto e vírgula ';', tags HTML ou nomes de cursinhos).

Responda ESTRITAMENTE em JSON válido:
{
${fields.join(',\n')}
}`;

  const imageParts = [];
  for (const url of (Array.isArray(q.images) ? q.images : [])) {
    const part = await fetchImagePart(url);
    if (part) imageParts.push(part);
  }
  const contents = [{ parts: [{ text: prompt }, ...imageParts] }];

  for (let att = 1; att <= 12; att++) {
    const pair = nextFreePair();
    if (!pair) {
      await new Promise(r => setTimeout(r, 8000));
      continue;
    }
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${pair.model}:generateContent?key=${pair.key}`;
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents,
          generationConfig: { responseMimeType: 'application/json', temperature: 0.15, maxOutputTokens: 500 }
        }),
        signal: AbortSignal.timeout(25000)
      });
      if (res.status === 429 || res.status === 403 || res.status === 404) {
        cooldownUntil.set(pair.pk, Date.now() + (res.status === 429 ? 65000 : 3600000));
        continue;
      }
      if (!res.ok) continue;
      const d = await res.json();
      const raw = d.candidates?.[0]?.content?.parts?.[0]?.text || '';
      const parsed = JSON.parse(raw);

      const arm = needArmadilha
        ? normalizeSemicolons(sanitizePg(sanitizeText(parsed.armadilha || ''))).replace(/^Armadilha\s*:\s*/i, '').trim()
        : '';
      const th = needTakeHome
        ? normalizeSemicolons(sanitizePg(sanitizeText(parsed.takeHome || ''))).trim()
        : '';

      if (needArmadilha && (arm.length < 15 || !hasBold(arm))) continue;
      if (needTakeHome && (th.length < 15 || !hasBold(th))) continue;
      return { armadilha: arm, takeHome: th, model: pair.model };
    } catch {
      await new Promise(r => setTimeout(r, 1000));
    }
  }
  throw new Error('Cota gratuita temporariamente esgotada nos pares flash-lite');
}

function injectBlocksIntoCommentary(existingComm, armadilha, takeHome) {
  let base = String(existingComm || '').trim();
  const additions = [];
  if (armadilha) additions.push(`Principal Motivo de Erro:\n${armadilha}`);
  if (takeHome) additions.push(`Take-Home Message:\n${takeHome}`);
  if (additions.length === 0) return base;

  const refMatch = base.match(/\n{1,2}(?:#{1,4}\s*|\*{1,2})?(?:Referências|Base Teórica|Evolução de Diretrizes)\b/i);
  if (refMatch && refMatch.index !== undefined) {
    const before = base.slice(0, refMatch.index).trimEnd();
    const after = base.slice(refMatch.index).trimStart();
    return `${before}\n\n${additions.join('\n\n')}\n\n${after}`;
  }
  return `${base}\n\n${additions.join('\n\n')}\n\nReferências:\n• Em atualização`;
}

const sessionSkipIds = new Set();

async function fetchPrioritizedBatch(limit) {
  const p1 = [], p2 = [], p3 = [];
  let lastId = null;

  while (p1.length < limit && (p1.length + p2.length + p3.length) < limit * 2) {
    let data = null;
    for (let att = 1; att <= 3; att++) {
      let q = supabase
        .from('questions_direto')
        .select('id,code,institution,banca,year,especialidade,tema,type,correct_answer,is_anulada,has_gabarito,commentary_tier,statement,options,commentary,images')
        .eq('commentary_tier', 'comentada_parcial')
        .eq('has_gabarito', true)
        .order('id', { ascending: true })
        .limit(100);
      if (lastId) q = q.gt('id', lastId);
      const res = await q;
      if (!res.error) { data = res.data; break; }
      await new Promise(r => setTimeout(r, 1200 * att));
    }
    if (!data) {
      // Fallback sem ORDER BY id (imune a statement timeout do Postgres)
      const fb = await supabase
        .from('questions_direto')
        .select('id,code,institution,banca,year,especialidade,tema,type,correct_answer,is_anulada,has_gabarito,commentary_tier,statement,options,commentary,images')
        .eq('commentary_tier', 'comentada_parcial')
        .eq('has_gabarito', true)
        .limit(Math.max(limit * 3, 150));
      if (!fb.error && fb.data) {
        for (const r of fb.data) {
          if (sessionSkipIds.has(r.id)) continue;
          const cls = classifyParcial(r);
          if (!cls) { sessionSkipIds.add(r.id); continue; }
          const item = { ...r, _cls: cls };
          if (cls.phase === 1) p1.push(item);
          else if (cls.phase === 2 && p2.length < limit) p2.push(item);
          else if (cls.phase === 3 && p3.length < limit) p3.push(item);
        }
      }
      break;
    }
    if (data.length === 0) break;
    lastId = data[data.length - 1].id;

    for (const r of data) {
      if (sessionSkipIds.has(r.id)) continue;
      const cls = classifyParcial(r);
      if (!cls) { sessionSkipIds.add(r.id); continue; }
      const item = { ...r, _cls: cls };
      if (cls.phase === 1) p1.push(item);
      else if (cls.phase === 2 && p2.length < limit) p2.push(item);
      else if (cls.phase === 3 && p3.length < limit) p3.push(item);
    }
    if (data.length < 100) break;
    if (p1.length >= limit) break;
  }

  return [...p1, ...p2, ...p3].slice(0, limit);
}

async function processOne(q, db, sqliteUpd) {
  const cls = q._cls;
  let newCommentary = q.commentary;
  let newOptions = q.options;

  if (cls.phase === 1) {
    const gen = await generateMissingBlocks(q, cls.needArmadilha, cls.needTakeHome);
    newCommentary = sanitizePg(injectBlocksIntoCommentary(q.commentary, gen.armadilha, gen.takeHome));
  } else if (cls.phase === 2) {
    const qObj = {
      id: q.id,
      institution: q.institution || q.banca,
      year: q.year,
      especialidade: q.especialidade,
      tema: q.tema,
      statement: q.statement,
      options: q.options,
      correctAnswer: q.correct_answer,
      commentary: q.commentary,
      images: q.images
    };
    const res = await solveOptionExplanationsOnly(qObj, q.especialidade, null, false);
    newOptions = (res.options || []).map(o => ({ ...o, text: sanitizePg(o.text), explanation: normalizeSemicolons(sanitizePg(o.explanation)) }));
    if (cls.needArmadilha || cls.needTakeHome) {
      const gen = await generateMissingBlocks(q, cls.needArmadilha, cls.needTakeHome);
      newCommentary = sanitizePg(injectBlocksIntoCommentary(q.commentary, gen.armadilha, gen.takeHome));
    }
  } else {
    const qObj = {
      id: q.id,
      institution: q.institution || q.banca,
      year: q.year,
      especialidade: q.especialidade,
      tema: q.tema,
      type: q.type,
      statement: q.statement,
      options: q.options,
      correctAnswer: q.correct_answer,
      is_anulada: q.is_anulada,
      images: q.images
    };
    const res = await solveQuestionDeep(qObj, q.especialidade, null, false);
    newCommentary = sanitizePg(res.commentary);
    newOptions = (res.options || []).map(o => ({ ...o, text: sanitizePg(o.text), explanation: normalizeSemicolons(sanitizePg(o.explanation)) }));
  }

  if (DRY_RUN) return { ok: true, tier: 'dry_run', phase: cls.label };

  const { data, error } = await supabase
    .from('questions_direto')
    .update({ commentary: newCommentary, options: newOptions })
    .eq('id', q.id)
    .select('id, commentary_tier');

  if (error || !data || data.length === 0) {
    throw new Error(error?.message || '0 rows updated');
  }

  if (db && sqliteUpd) {
    sqliteUpd.run(newCommentary, JSON.stringify(newOptions), data[0].commentary_tier || 'padrao_ouro', q.id, `questions_${q.id}`, `questions_expansion_direto_${q.id}`);
  }
  return { ok: true, tier: data[0].commentary_tier, phase: cls.label };
}

async function runCycle(cycleNum, db, sqliteUpd) {
  const batch = await fetchPrioritizedBatch(BATCH_SIZE);
  console.log(`\n🔄 Ciclo #${cycleNum}: ${batch.length} questões selecionadas (Fase1=${batch.filter(x=>x._cls.phase===1).length}, Fase2=${batch.filter(x=>x._cls.phase===2).length}, Fase3=${batch.filter(x=>x._cls.phase===3).length})`);
  if (batch.length === 0) return { done: true, ok: 0, fail: 0, promoted: 0 };

  let ok = 0, fail = 0, promoted = 0, idx = 0;
  async function worker() {
    while (true) {
      const i = idx++;
      if (i >= batch.length) return;
      const q = batch[i];
      try {
        const res = await processOne(q, db, sqliteUpd);
        ok++;
        if (res.tier === 'padrao_ouro') promoted++;
        console.log(`  [${ok + fail}/${batch.length}] ${q.code} (${q._cls.label}) -> tier=${res.tier}`);
      } catch (e) {
        fail++;
        console.error(`  ❌ ${q.code} (${q._cls.label}): ${e.message}`);
      }
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));

  const prev = fs.existsSync(STATE_PATH) ? JSON.parse(fs.readFileSync(STATE_PATH, 'utf8')) : { cycles: 0, totalOk: 0, totalPromoted: 0, totalFail: 0 };
  const nextState = {
    updatedAt: new Date().toISOString(),
    cycles: prev.cycles + 1,
    totalOk: prev.totalOk + ok,
    totalPromoted: prev.totalPromoted + promoted,
    totalFail: prev.totalFail + fail,
    lastCycle: { cycleNum, batchSize: batch.length, ok, promoted, fail }
  };
  fs.mkdirSync(path.dirname(STATE_PATH), { recursive: true });
  fs.writeFileSync(STATE_PATH, JSON.stringify(nextState, null, 2), 'utf8');
  return { done: false, ok, fail, promoted };
}

async function main() {
  if (API_KEYS.length === 0) throw new Error('Nenhuma GEMINI_API_KEY gratuita encontrada.');
  const db = fs.existsSync(DB_PATH) ? new DatabaseSync(DB_PATH) : null;
  if (db) db.exec('PRAGMA busy_timeout = 10000;');
  const sqliteUpd = db
    ? db.prepare(`UPDATE questions_curated_staging SET commentary = ?, options = ?, commentary_tier = ? WHERE id IN (?,?,?)`)
    : null;

  let cycle = 1;
  while (true) {
    try {
      const res = await runCycle(cycle++, db, sqliteUpd);
      if (!LOOP_MODE) break;
      if (res.done) {
        console.log(`💤 Fila vazia no momento; aguardando ${INTERVAL_MIN} min por novos gabaritos homologados...`);
      }
    } catch (err) {
      console.error(`⚠️ Erro no ciclo #${cycle - 1}: ${err.message}`);
      if (!LOOP_MODE) break;
    }
    console.log(`⏳ Aguardando ${INTERVAL_MIN} min antes do próximo lote gratuito...`);
    await new Promise(r => setTimeout(r, INTERVAL_MIN * 60 * 1000));
  }
  if (db) db.close();
}

main().catch(err => {
  console.error('❌ FATAL:', err.message);
  process.exit(1);
});
