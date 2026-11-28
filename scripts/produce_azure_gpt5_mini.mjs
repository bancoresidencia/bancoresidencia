import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createClient } from '@supabase/supabase-js';
import { getSpecialtyGuideline, sanitizeText } from './solve_questions_engine.mjs';
import { loadApprovedImageSet, isImageApprovedForCommentary } from './image_triage_guard.mjs';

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

const RESOURCE_BASE = (env.AZURE_OPENAI_ENDPOINT || 'https://aguiarnathan010-3136-resource.services.ai.azure.com').replace(/\/$/, '');
const AZURE_KEY = env.AZURE_OPENAI_API_KEY;
const DEPLOYMENT = env.AZURE_OPENAI_BATCH_DEPLOYMENT || 'gpt-5-mini';

if (!AZURE_KEY) {
  console.error('❌ AZURE_OPENAI_API_KEY ausente no .env.local.');
  process.exit(1);
}

const MODE_BATCH = process.argv.includes('--batch');
const MODE_SYNC = process.argv.includes('--sync') || !MODE_BATCH;
const BALANCED_SAMPLE = process.argv.includes('--balanced');
const NO_UPLOAD = process.argv.includes('--dry-run');
const argLimit = process.argv.find(a => a.startsWith('--limit='));
const LIMIT = argLimit ? parseInt(argLimit.split('=')[1], 10) : 10;
const argOffset = process.argv.find(a => a.startsWith('--offset='));
const OFFSET = argOffset ? parseInt(argOffset.split('=')[1], 10) : 0;
const argWorkers = process.argv.find(a => a.startsWith('--workers='));
const CONCURRENCY = argWorkers ? parseInt(argWorkers.split('=')[1], 10) : 5;
const argBatchId = process.argv.find(a => a.startsWith('--collect-batch='));
const COLLECT_BATCH_ID = argBatchId ? argBatchId.split('=')[1] : null;
const argSpec = process.argv.find(a => a.startsWith('--specialty='));
const SPECIALTY_FILTER = argSpec ? argSpec.split('=')[1].replace(/^['"]|['"]$/g, '') : null;
const FIXED_EFFORT = 'low';

const SYSTEM_INSTRUCTIONS =
  'Você é um preceptor médico especialista de elite no Brasil. Responda sempre em JSON válido puro, sem markdown extra fora das strings JSON e sem tags HTML.';

const hasBold = s => /\*\*[^*\n]{2,}\*\*/.test(String(s || ''));
const hasHtml = s => /<\/?(?:p|br|div|span|strong|b|i|em|u|ul|ol|li|h[1-6]|table|tr|td|th|sup|sub|blockquote|hr|a|img)(?:\s[^>]*)?>/i.test(String(s || ''));

function sanitizePg(str) {
  if (!str) return '';
  return String(str).replace(/\u0000/g, '').replace(/\\u0000/g, '').replace(/[\u0000-\u0008\u000B-\u000C\u000E-\u001F]/g, '');
}

/**
 * Roteador adaptativo determinístico (custo 0 de tokens):
 * - 'low'     : assertivas I/II/III/IV ou V/F, imagens, casos >= 450 chars, discursivas, anuladas ou difíceis.
 * - 'minimal' : objetivas diretas de texto puro (< 450 chars).
 */
export function selectReasoningEffort() {
  return FIXED_EFFORT;
}

function cleanOptionExplanation(str) {
  return normalizeSemicolons(sanitizePg(sanitizeText(str || '')))
    .replace(/^(?:corre[çc][ãa]o|correction|padr[ãa]o-ouro|justificativa|erro)\s*:\s*/i, '')
    .replace(/;\s*(?:corre[çc][ãa]o|correction|padr[ãa]o-ouro)\s*:\s*/gi, '. ')
    .trim();
}

function normalizeSemicolons(str) {
  return String(str || '').replace(/;\s*(\*\*)?([a-zà-úA-ZÀ-Ú0-9])/g, (_, bold = '', ch) => `. ${bold}${ch.toUpperCase()}`);
}

function isNegativeStem(statement) {
  return /\b(incorreta|exceto|falsa|errada|n[ãa]o\s+se\s+aplica|n[ãa]o\s+corresponde|n[ãa]o\s+[ée]\s+corret[ao])\b/i.test(String(statement || ''));
}

function hasRomanStem(statement) {
  const s = String(statement || '');
  return /\b(I|II|III|IV)\b/.test(s) &&
    (s.includes('I.') || s.includes('I -') || s.includes('I –') || s.includes('I)') || s.includes('I :') || s.includes('I, ') || s.includes('I e '));
}

const STATIC_PREFIX_C = `Você é um Preceptor Médico Especialista de elite no Brasil (Residência Médica / Revalida).
Priorize sempre os achados clínicos do enunciado se a etiqueta de especialidade/tema for genérica ou imprecisa.

REFERÊNCIAS CLÍNICAS VIGENTES (2025/2026 — Consensos Brasileiros e Internacionais):
- Cirurgia/Trauma (CBC/ATLS 11ª ed.): XABCDE (hemorragia exsanguinante 1º); cristalóide restrito 1L + hemotransfusão maciça 1:1:1 + ác. tranexâmico ≤3h; restrição seletiva de coluna cervical (evitar colar rígido rotineiro no trauma penetrante); TCE alvo PAS >100-110mmHg; TNO esplênico/hepático se estável; apendicite (TC/USG + ATB/cirurgia); colecistite (Tokyo + precoce); ERAS/ACERTO.
- Pediatria/Neonatologia (SBP 2026/PNI 2025): reanimação neonatal SBP 2026 (clampeamento ≥60s se boa vitalidade; prematuro sem respiração: estímulo tátil dorsal 15s com cordão intacto, ordenha só se ≥28s; VPP ar ambiente 21% se ≥34s e FiO2 inicial 60% se <34s; MCE 3:1 se FC<60); PNI 2025 (HPV dose única 9-14a; reforço Meningo ACWY aos 12m); bronquiolite (suporte/O2, sem corticoide rotina).
- Ginecologia/Obstetrícia (MS/INCA 2025-2026/FEBRASGO): rastreio CA colo uterino SUS 2025/2026 com DNA-HPV oncogênico primário (25-64a, cada 5 anos se negativo; HPV 16/18 -> colposcopia direta; outros alto risco -> citologia reflexa); CA mama (50-69a bienal MS vs 40-74a anual SBM/FEBRASGO); DMG (TOTG 75g ≥92/180/153); pré-eclâmpsia (MgSO4 na iminência/eclâmpsia); DPP vs PP (toque proibido na PP); HPP (atonia -> ocitocina + ác. tranexâmico).
- Preventiva/SUS: Leis 8.080/90 e 8.142/90 (Conselhos 50% usuários/25% trab/25% gestores; Conferências 4/4a); Decreto 7.508/11; Starfield APS; prevenção quaternária; SnNOut/SpPIn; notificação imediata ≤24h vs semanal.
- Clínica Médica (SBC DBHA 2025 / GOLD 2025 / GINA 2025 / KDIGO / SBD / SBI): DBHA 2025 (Normal <120/80, pré-hipertensão 120-139/80-89, HAS ≥140/90, meta geral <130/80 com MAPA/MRPA); ICFEr (quádrupla terapia); FA (DOACs); Asma GINA 2025 (ICS-formoterol, evitar SABA isolado, critérios <5a); DPOC GOLD 2025 (A/B/E, LAMA/LABA, ICS se eos ≥300, dupilumabe/mepolizumabe/ensifentrina); DRC (iSGLT2 + finerenona); sepse (ATB ≤1h + 30mL/kg + noradrenalina); HIV (TDF+3TC+DTG; PEP ≤72h/28d).

REGRAS ESTRITAS DE SAÍDA:
- JSON puro com chaves curtas: {"o":{"A":"..."},"f":"...","e":"...","t":"...","g":""}
  * "o": justificativas por letra. Termo-chave/conduta em **negrito** (nunca frase inteira). Distratores em 1-2 frases (100-140 carac), sem começar com "Erro em".
  * Se enunciado POSITIVO: gabarito valida o conceito; demais letras explicam o erro + informação correta.
  * Se enunciado NEGATIVO (INCORRETA/EXCETO): APENAS o gabarito é a afirmação falsa (aponte o erro em **negrito** + dado correto); demais letras são VERDADEIRAS (confirme o fundamento médico em **negrito**, PROIBIDO inventar erro).
  * Estilo das opções: período direto com ponto final. PROIBIDO rótulos ("correção:", "padrão-ouro:", "erro:"), inglês ou metarretórica ("está correta", "é compatível", "é adequado", "é mostrado").
  * "f" (Comentário Final, ~100-140 palavras / 600-650 carac): se houver itens romanos (I, II, III...), estruture EXCLUSIVAMENTE em tópicos "• Item I: ...", "• Item II: ..."; caso contrário, TEXTO CORRIDO ÚNICO sem subtópicos. PROIBIDO período final citando nomes de diretrizes ou sociedades médicas. Termos essenciais em **negrito**.
  * "e" (Armadilha da Questão): armadilha dos distratores com ponto de confusão em **negrito**. Não comece com "Armadilha:".
  * "t" (Take-Home Message): pérola prática central (1-2 frases densas) com ponto principal em **negrito**.
  * "g" (Evolução de Diretrizes): preencha APENAS se houve mudança real desde o ano da prova até hoje; caso contrário "".
  * Negrito obrigatório em TODOS os blocos ("o", "f", "e", "t"). Proibido ponto e vírgula (;) em qualquer campo. Proibido nomes de cursinhos ou marcas comerciais.`;

export function buildGoldPrompt(q) {
  const goldAnswer = (q.correct_answer || (q.is_anulada ? 'ANULADA' : '')).trim().toUpperCase();
  const formattedOptions = q.options.map(o => `${o.letter}) ${o.text}`).join('\n');
  const negative = isNegativeStem(q.statement);
  const roman = hasRomanStem(q.statement);
  return `${STATIC_PREFIX_C}

QUESTÃO PARA RESOLVER:
- Banca/Ano: ${q.institution || q.banca || 'Oficial'} (${q.year || 2024})
- Referência de Catalogação: ${q.especialidade || 'Clínica'} - ${q.tema || 'Geral'}
- Polaridade: ${negative ? 'NEGATIVA (pede INCORRETA/EXCETO — só a letra ' + goldAnswer + ' é falsa)' : 'POSITIVA (pede correta)'} | Formato de "f": ${roman ? 'Tópicos (• Item I/II/III)' : 'Texto corrido único'}
- 🔒 GABARITO OFICIAL IMUTÁVEL: ${goldAnswer}

Enunciado:
${q.statement}

Alternativas:
${formattedOptions}`;
}

function validateAndFormat(q, rawText) {
  let clean = String(rawText || '').trim().replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/\s*```$/i, '').trim();
  const fb = clean.indexOf('{'), lb = clean.lastIndexOf('}');
  if (fb !== -1 && lb > fb) clean = clean.slice(fb, lb + 1);
  const parsed = JSON.parse(clean);

  const rawOpts = parsed.o || parsed.optionExplanations || {};
  const finalCommentary = normalizeSemicolons(sanitizePg(sanitizeText(parsed.f ?? parsed.finalCommentary ?? ''))).trim();
  const mainErrorReason = normalizeSemicolons(sanitizePg(sanitizeText(parsed.e ?? parsed.mainErrorReason ?? ''))).trim().replace(/^Armadilha\s*:\s*/i, '').trim();
  const takeHomeMessage = normalizeSemicolons(sanitizePg(sanitizeText(parsed.t ?? parsed.takeHomeMessage ?? ''))).trim();
  const guidelineEvolution = normalizeSemicolons(sanitizePg(sanitizeText(parsed.g ?? parsed.guidelineEvolution ?? ''))).trim();

  const explMap = {};
  for (const [k, v] of Object.entries(rawOpts)) {
    explMap[String(k).trim().toUpperCase()] = cleanOptionExplanation(v);
  }

  const okAll =
    finalCommentary.length >= 120 &&
    mainErrorReason.length >= 15 &&
    takeHomeMessage.length >= 15 &&
    hasBold(finalCommentary) &&
    hasBold(mainErrorReason) &&
    hasBold(takeHomeMessage) &&
    !hasHtml(finalCommentary) &&
    !hasHtml(mainErrorReason) &&
    !hasHtml(takeHomeMessage) &&
    q.options.every(o => {
      const lt = String(o.letter || '').trim().toUpperCase();
      const e = explMap[lt] || '';
      return e.length >= 20 && hasBold(e) && !hasHtml(e);
    });

  if (!okAll) return null;

  const fullCommentary = [
    finalCommentary,
    `\nPrincipal Motivo de Erro:\n${mainErrorReason}`,
    `\nTake-Home Message:\n${takeHomeMessage}`,
    guidelineEvolution ? `\nEvolução de Diretrizes:\n${guidelineEvolution}` : '',
    `\nReferências:\n• Em atualização`
  ].filter(Boolean).join('\n');

  const cleanedOptions = q.options.map(o => ({
    ...o,
    text: sanitizePg(o.text),
    explanation: explMap[String(o.letter || '').trim().toUpperCase()]
  }));

  return { fullCommentary, cleanedOptions };
}

function extractResponseText(d) {
  let txt = d.output_text || '';
  if (!txt && Array.isArray(d.output)) {
    for (const item of d.output) {
      if (item.type === 'message' && Array.isArray(item.content)) {
        for (const c of item.content) if (c.text) txt += c.text;
      }
    }
  }
  return txt;
}

async function selectPendingQuestions(limit, offset = 0, balanced = false) {
  const approvedImageSet = await loadApprovedImageSet(supabase, 'questions_direto');
  const poolMin = [];
  const poolLow = [];
  const flat = [];
  let lastId = null;
  let skipped = 0;

  const needMin = balanced ? Math.ceil(limit / 2) : limit;
  const needLow = balanced ? Math.floor(limit / 2) : limit;

  while (true) {
    let q = supabase
      .from('questions_direto')
      .select('id,code,institution,banca,year,especialidade,tema,type,difficulty,correct_answer,is_anulada,has_gabarito,commentary_tier,statement,options,images')
      .eq('commentary_tier', 'nao_comentada')
      .eq('has_gabarito', true)
      .order('id', { ascending: true })
      .limit(1000);
    if (SPECIALTY_FILTER) q = q.eq('especialidade', SPECIALTY_FILTER);
    if (lastId) q = q.gt('id', lastId);
    const { data, error } = await q;
    if (error) throw new Error(error.message);
    if (!data || data.length === 0) break;
    lastId = data[data.length - 1].id;

    for (const r of data) {
      if (r.commentary_tier !== 'nao_comentada' || r.has_gabarito !== true) continue;
      const ans = String(r.correct_answer || '').trim().toUpperCase();
      if (!['A', 'B', 'C', 'D', 'E'].includes(ans) && !r.is_anulada) continue;
      const hasImg = (Array.isArray(r.images) && r.images.length > 0) || /!\[.*?\]\(/i.test(String(r.statement || ''));
      if (hasImg && !isImageApprovedForCommentary(approvedImageSet, r)) continue;
      const opts = Array.isArray(r.options) ? r.options : [];
      if (opts.length < 2 || /(discurs|dissert|aberta)/i.test(String(r.type || ''))) continue;
      if (String(r.statement || '').trim().length < 25) continue;

      if (skipped < offset) {
        skipped++;
        continue;
      }

      const effort = selectReasoningEffort(r);
      r._effort = effort;
      if (balanced) {
        if (effort === 'minimal' && poolMin.length < needMin) poolMin.push(r);
        else if (effort === 'low' && poolLow.length < needLow) poolLow.push(r);
        if (poolMin.length >= needMin && poolLow.length >= needLow) {
          return [...poolMin, ...poolLow];
        }
      } else {
        flat.push(r);
        if (flat.length >= limit) return flat;
      }
    }
    if (data.length < 1000) break;
  }
  return balanced ? [...poolMin, ...poolLow] : flat;
}

async function uploadToSupabaseAndSqlite(items) {
  if (NO_UPLOAD || items.length === 0) return { uploaded: 0, sqliteUpdated: 0 };
  let uploaded = 0;
  for (const item of items) {
    const { data, error } = await supabase
      .from('questions_direto')
      .update({ commentary: item.commentary, options: item.options })
      .eq('id', item.id)
      .select('id, commentary_tier');
    if (error || !data || data.length === 0) {
      console.error(`⚠️ Falha ao gravar ${item.code}: ${error?.message || '0 rows'}`);
    } else {
      item.savedTier = data[0].commentary_tier;
      uploaded++;
    }
  }

  let sqliteUpdated = 0;
  const dbPath = 'data/supabase_tables/supabase_tables.db';
  if (fs.existsSync(dbPath)) {
    const db = new DatabaseSync(dbPath);
    db.exec('PRAGMA busy_timeout = 10000;');
    const upd = db.prepare(`UPDATE questions_curated_staging SET commentary = ?, options = ? WHERE id IN (?,?,?)`);
    db.exec('BEGIN TRANSACTION');
    for (const item of items) {
      if (!item.savedTier) continue;
      sqliteUpdated += upd.run(item.commentary, JSON.stringify(item.options), item.id, `questions_${item.id}`, `questions_expansion_direto_${item.id}`).changes;
    }
    db.exec('COMMIT');
    db.close();
  }
  return { uploaded, sqliteUpdated };
}

async function runSyncMode(questions) {
  const t0 = Date.now();
  let inTok = 0, cachedTok = 0, outTok = 0, reasTok = 0, ok = 0, fail = 0;
  const minStats = { count: 0, inTok: 0, outTok: 0, reasTok: 0 };
  const lowStats = { count: 0, inTok: 0, outTok: 0, reasTok: 0 };
  const readyToSave = [];

  let idx = 0;
  async function worker() {
    while (true) {
      const i = idx++;
      if (i >= questions.length) return;
      const q = questions[i];
      const baseEffort = q._effort || selectReasoningEffort(q);
      const prompt = buildGoldPrompt(q);
      let qIn = 0, qCached = 0, qOut = 0, qReas = 0, formatted = null, usedEffort = baseEffort;

      for (let att = 1; att <= 4; att++) {
        const effort = att === 1 ? baseEffort : 'low';
        usedEffort = effort;
        try {
          const res = await fetch(`${RESOURCE_BASE}/openai/v1/responses`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'api-key': AZURE_KEY },
            body: JSON.stringify({
              model: DEPLOYMENT,
              instructions: SYSTEM_INSTRUCTIONS,
              input: prompt,
              reasoning: { effort },
              max_output_tokens: 3500,
              text: { format: { type: 'json_object' } }
            }),
            signal: AbortSignal.timeout(45000)
          });
          if (!res.ok) throw new Error(`HTTP ${res.status}: ${(await res.text()).slice(0, 160)}`);
          const d = await res.json();
          qIn += d.usage?.input_tokens || 0;
          qCached += d.usage?.input_tokens_details?.cached_tokens || 0;
          qOut += d.usage?.output_tokens || 0;
          qReas += d.usage?.output_tokens_details?.reasoning_tokens || 0;
          formatted = validateAndFormat(q, extractResponseText(d));
          if (formatted) break;
        } catch (e) {
          if (att === 4) console.error(`❌ [SYNC] ${q.code}: ${e.message}`);
          await new Promise(r => setTimeout(r, 1000 * att));
        }
      }

      inTok += qIn; cachedTok += qCached; outTok += qOut; reasTok += qReas;
      if (formatted) {
        ok++;
        const bucket = usedEffort === 'minimal' ? minStats : lowStats;
        bucket.count++; bucket.inTok += qIn; bucket.outTok += qOut; bucket.reasTok += qReas;
        readyToSave.push({ id: q.id, code: q.code, effort: usedEffort, commentary: formatted.fullCommentary, options: formatted.cleanedOptions });
        console.log(`  [SYNC ${ok}/${questions.length}] ${q.code} (${q.especialidade}) | effort=${usedEffort} | in=${qIn} (cache=${qCached}) out=${qOut} (reas=${qReas})`);
      } else {
        fail++;
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, questions.length) }, worker));
  const saved = await uploadToSupabaseAndSqlite(readyToSave);
  const costUSD = ((inTok - cachedTok) / 1e6) * 0.25 + (cachedTok / 1e6) * 0.025 + (outTok / 1e6) * 2.00;
  return {
    mode: 'sync',
    elapsedSec: ((Date.now() - t0) / 1000).toFixed(1),
    total: questions.length,
    ok, fail,
    uploaded: saved.uploaded,
    sqliteUpdated: saved.sqliteUpdated,
    inTok, cachedTok, outTok, reasTok,
    byEffort: { minimal: minStats, low: lowStats },
    costUSD: +costUSD.toFixed(6)
  };
}

async function runBatchMode(questions) {
  const t0 = Date.now();
  const qById = new Map(questions.map(q => [q.id, q]));
  const jsonlLines = questions.map(q => {
    const effort = q._effort || selectReasoningEffort(q);
    return JSON.stringify({
      custom_id: q.id,
      method: 'POST',
      url: '/v1/responses',
      body: {
        model: DEPLOYMENT,
        instructions: SYSTEM_INSTRUCTIONS,
        input: buildGoldPrompt(q),
        reasoning: { effort },
        max_output_tokens: 3500,
        text: { format: { type: 'json_object' } }
      }
    });
  });

  const tmpDir = path.resolve('data/backups');
  fs.mkdirSync(tmpDir, { recursive: true });
  const jsonlPath = path.join(tmpDir, `azure_batch_${Date.now()}.jsonl`);
  fs.writeFileSync(jsonlPath, jsonlLines.join('\n') + '\n', 'utf8');

  // 1. Upload .jsonl file
  const form = new FormData();
  form.append('purpose', 'batch');
  form.append('file', new Blob([fs.readFileSync(jsonlPath)], { type: 'application/jsonl' }), path.basename(jsonlPath));

  const upRes = await fetch(`${RESOURCE_BASE}/openai/v1/files`, {
    method: 'POST',
    headers: { 'api-key': AZURE_KEY },
    body: form
  });
  const upText = await upRes.text();
  if (!upRes.ok) throw new Error(`Upload file HTTP ${upRes.status}: ${upText.slice(0, 300)}`);
  const upData = JSON.parse(upText);
  console.log(`📤 Batch file uploaded: ${upData.id} (${questions.length} requests)`);

  // 2. Create batch job
  const bRes = await fetch(`${RESOURCE_BASE}/openai/v1/batches`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'api-key': AZURE_KEY },
    body: JSON.stringify({
      input_file_id: upData.id,
      endpoint: '/v1/responses',
      completion_window: '24h'
    })
  });
  const bText = await bRes.text();
  if (!bRes.ok) throw new Error(`Create batch HTTP ${bRes.status}: ${bText.slice(0, 400)}`);
  let batch = JSON.parse(bText);
  console.log(`🚀 Batch job created: ${batch.id} | status=${batch.status}`);

  // 3. Poll batch until completed (wait up to ~12 min in active run, else return batch.id for --collect-batch)
  const pollStart = Date.now();
  while (!['completed', 'failed', 'expired', 'cancelled'].includes(batch.status)) {
    if (Date.now() - pollStart > 700000) {
      return { mode: 'batch_pending', batchId: batch.id, status: batch.status, note: `Execute: node scripts/produce_azure_gpt5_mini.mjs --collect-batch=${batch.id}` };
    }
    await new Promise(r => setTimeout(r, 8000));
    const stRes = await fetch(`${RESOURCE_BASE}/openai/v1/batches/${batch.id}`, {
      headers: { 'api-key': AZURE_KEY }
    });
    batch = await stRes.json();
    console.log(`  ⏳ [BATCH ${batch.id}] status=${batch.status} (${JSON.stringify(batch.request_counts || {})})`);
  }

  if (batch.status !== 'completed' || !batch.output_file_id) {
    let errBody = '';
    if (batch.error_file_id) {
      const er = await fetch(`${RESOURCE_BASE}/openai/v1/files/${batch.error_file_id}/content`, { headers: { 'api-key': AZURE_KEY } });
      errBody = await er.text();
    }
    throw new Error(`Batch ended with status=${batch.status}: ${JSON.stringify(batch.errors || errBody).slice(0, 400)}`);
  }

  // 4. Download output file & parse
  const outRes = await fetch(`${RESOURCE_BASE}/openai/v1/files/${batch.output_file_id}/content`, {
    headers: { 'api-key': AZURE_KEY }
  });
  const outText = await outRes.text();

  let inTok = 0, outTok = 0, reasTok = 0, ok = 0, fail = 0;
  const minStats = { count: 0, inTok: 0, outTok: 0, reasTok: 0 };
  const lowStats = { count: 0, inTok: 0, outTok: 0, reasTok: 0 };
  const readyToSave = [];

  for (const line of outText.split('\n')) {
    if (!line.trim()) continue;
    const item = JSON.parse(line);
    const q = qById.get(item.custom_id);
    if (!q) continue;
    const body = item.response?.body || {};
    const qIn = body.usage?.input_tokens || 0;
    const qOut = body.usage?.output_tokens || 0;
    const qReas = body.usage?.output_tokens_details?.reasoning_tokens || 0;
    inTok += qIn; outTok += qOut; reasTok += qReas;

    const formatted = item.response?.status_code === 200 ? validateAndFormat(q, extractResponseText(body)) : null;
    if (formatted) {
      ok++;
      const eff = q._effort || selectReasoningEffort(q);
      const b = eff === 'minimal' ? minStats : lowStats;
      b.count++; b.inTok += qIn; b.outTok += qOut; b.reasTok += qReas;
      readyToSave.push({ id: q.id, code: q.code, effort: eff, commentary: formatted.fullCommentary, options: formatted.cleanedOptions });
    } else {
      fail++;
      console.warn(`  ❌ [BATCH] ${q.code} status=${item.response?.status_code} invalid/gate`);
    }
  }

  const saved = await uploadToSupabaseAndSqlite(readyToSave);
  // Batch API = 50% de desconto sobre Global Standard ($0.125/1M in, $1.00/1M out)
  const costUSD = (inTok / 1e6) * 0.125 + (outTok / 1e6) * 1.00;
  return {
    mode: 'batch',
    batchId: batch.id,
    elapsedSec: ((Date.now() - t0) / 1000).toFixed(1),
    total: questions.length,
    ok, fail,
    uploaded: saved.uploaded,
    sqliteUpdated: saved.sqliteUpdated,
    inTok, outTok, reasTok,
    byEffort: { minimal: minStats, low: lowStats },
    costUSD: +costUSD.toFixed(6)
  };
}

async function main() {
  if (COLLECT_BATCH_ID) {
    console.log(`📥 Coletando batch existente ${COLLECT_BATCH_ID}...`);
    const stRes = await fetch(`${RESOURCE_BASE}/openai/v1/batches/${COLLECT_BATCH_ID}`, { headers: { 'api-key': AZURE_KEY } });
    const b = await stRes.json();
    console.log(JSON.stringify(b, null, 2));
    return;
  }

  const questions = await selectPendingQuestions(LIMIT, OFFSET, BALANCED_SAMPLE);
  const minCount = questions.filter(q => q._effort === 'minimal').length;
  const lowCount = questions.filter(q => q._effort === 'low').length;
  console.log(`📋 Selecionadas ${questions.length} questões (offset=${OFFSET}, minimal=${minCount}, low=${lowCount}, mode=${MODE_BATCH ? 'BATCH' : 'SYNC'})`);

  const result = MODE_BATCH ? await runBatchMode(questions) : await runSyncMode(questions);
  console.log('\n=== RESULTADO FINAL ===');
  console.log(JSON.stringify(result, null, 2));
}

main().catch(err => {
  console.error('❌ FATAL:', err.message);
  process.exit(1);
});
