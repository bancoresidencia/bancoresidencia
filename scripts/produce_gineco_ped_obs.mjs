import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createClient } from '@supabase/supabase-js';
import { sanitizeText } from './solve_questions_engine.mjs';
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

const USE_KEY2 = process.argv.includes('--key2');
const RESOURCE_BASE = (
  (USE_KEY2 ? env.AZURE_OPENAI_ENDPOINT_2 : env.AZURE_OPENAI_ENDPOINT) ||
  'https://aguiarnathan010-3136-resource.services.ai.azure.com'
).replace(/\/$/, '');
const AZURE_KEY = USE_KEY2 ? env.AZURE_OPENAI_API_KEY_2 : env.AZURE_OPENAI_API_KEY;
const DEPLOYMENT = 'gpt-5-mini';
const argWorkers = process.argv.find(a => a.startsWith('--workers='));
const CONCURRENCY = argWorkers ? parseInt(argWorkers.split('=')[1], 10) : 20;
const argState = process.argv.find(a => a.startsWith('--state='));
const STATE_PATH = path.resolve(argState ? argState.split('=')[1] : 'data/backups/production_gineco_ped_obs_state.json');
const DB_PATH = path.resolve('data/supabase_tables/supabase_tables.db');

const argSpecs = process.argv.find(a => a.startsWith('--specialties='));
const SPECIALTIES = argSpecs
  ? argSpecs.split('=')[1].replace(/^['"]|['"]$/g, '').split(',').map(s => s.trim()).filter(Boolean)
  : ['Pediatria', 'Cirurgia Geral'];
const argLimit = process.argv.find(a => a.startsWith('--limit='));
const LIMIT = argLimit ? parseInt(argLimit.split('=')[1], 10) : 0;
const LAB_RUNS_PATH = path.resolve('data/backups/commentary_lab_runs.json');

const SYSTEM_INSTRUCTIONS =
  'Você é um preceptor médico especialista de elite no Brasil. Responda sempre em JSON válido puro, sem markdown extra fora das strings JSON e sem tags HTML.';

const hasBold = s => /\*\*[^*\n]{2,}\*\*/.test(String(s || ''));
const hasHtml = s => /<\/?(?:p|br|div|span|strong|b|i|em|u|ul|ol|li|h[1-6]|table|tr|td|th|sup|sub|blockquote|hr|a|img)(?:\s[^>]*)?>/i.test(String(s || ''));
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
function sanitizePg(str) {
  if (!str) return '';
  return String(str).replace(/\u0000/g, '').replace(/\\u0000/g, '').replace(/[\u0000-\u0008\u000B-\u000C\u000E-\u001F]/g, '');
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

const STATIC_PREFIX_C_LITE = `Você é um Preceptor Médico Especialista de elite no Brasil (Residência Médica / Revalida).
Priorize sempre os achados clínicos do enunciado se a etiqueta de especialidade/tema for genérica ou imprecisa.

REFERÊNCIAS CLÍNICAS VIGENTES (2025/2026 — Consensos Brasileiros e Internacionais):
- Cirurgia/Trauma (CBC/ATLS 11ª ed.): XABCDE (hemorragia exsanguinante 1º); cristalóide restrito 1L + hemotransfusão maciça 1:1:1 + ác. tranexâmico ≤3h; restrição seletiva de coluna cervical (evitar colar rígido rotineiro no trauma penetrante); TCE alvo PAS >100-110mmHg; TNO esplênico/hepático se estável; apendicite (TC/USG + ATB/cirurgia); colecistite (Tokyo + precoce); ERAS/ACERTO.
- Pediatria/Neonatologia (SBP 2026/PNI 2025): reanimação neonatal SBP 2026 (clampeamento ≥60s se boa vitalidade; prematuro sem respiração: estímulo tátil dorsal 15s com cordão intacto, ordenha só se ≥28s; VPP ar ambiente 21% se ≥34s e FiO2 inicial 60% se <34s; MCE 3:1 se FC<60); PNI 2025 (HPV dose única 9-14a; reforço Meningo ACWY aos 12m); bronquiolite (suporte/O2, sem corticoide rotina).
- Ginecologia/Obstetrícia (MS/INCA 2025-2026/FEBRASGO): rastreio CA colo uterino SUS 2025/2026 com DNA-HPV oncogênico primário (25-64a, cada 5 anos se negativo; HPV 16/18 -> colposcopia direta; outros alto risco -> citologia reflexa); CA mama (50-69a bienal MS vs 40-74a anual SBM/FEBRASGO); DMG (TOTG 75g ≥92/180/153); pré-eclâmpsia (MgSO4 na iminência/eclâmpsia); DPP vs PP (toque proibido na PP); HPP (atonia -> ocitocina + ác. tranexâmico).
- Preventiva/SUS: Leis 8.080/90 e 8.142/90 (Conselhos 50% usuários/25% trab/25% gestores; Conferências 4/4a); Decreto 7.508/11; Starfield APS; prevenção quaternária; SnNOut/SpPIn; notificação imediata ≤24h vs semanal.
- Clínica Médica (SBC DBHA 2025 / GOLD 2025 / GINA 2025 / KDIGO / SBD / SBI): DBHA 2025 (Normal <120/80, pré-hipertensão 120-139/80-89, HAS ≥140/90, meta geral <130/80 com MAPA/MRPA); ICFEr (quádrupla terapia); FA (DOACs); Asma GINA 2025 (ICS-formoterol, evitar SABA isolado, critérios <5a); DPOC GOLD 2025 (A/B/E, LAMA/LABA, ICS se eos ≥300, dupilumabe/mepolizumabe/ensifentrina); DRC (iSGLT2 + finerenona); sepse (ATB ≤1h + 30mL/kg + noradrenalina); HIV (TDF+3TC+DTG; PEP ≤72h/28d).

REGRAS ESTRITAS DE SAÍDA (MODO CONCISO PADRÃO-OURO):
- JSON puro com chaves curtas: {"o":{"A":"..."},"f":"...","e":"...","t":"...","g":""}
  * "o": 1 frase clínica cirúrgica por letra (75-110 carac), sem repetir o enunciado. Termo-chave/conduta em **negrito** (nunca frase inteira). Sem começar com "Erro em".
  * Se enunciado POSITIVO: gabarito valida o conceito; demais letras explicam o erro + dado correto.
  * Se enunciado NEGATIVO (INCORRETA/EXCETO): APENAS o gabarito é a afirmação falsa (erro em **negrito** + dado correto); demais letras são VERDADEIRAS (confirme em **negrito**, PROIBIDO inventar erro).
  * Estilo das opções: período direto com ponto final. PROIBIDO rótulos ("correção:", "padrão-ouro:", "erro:"), inglês ou metarretórica ("está correta", "é compatível", "é adequado", "é mostrado").
  * "f" (Comentário Final, 380-480 carac): se houver itens romanos (I, II, III...), estruture EXCLUSIVAMENTE em tópicos "• Item I: ...", "• Item II: ..."; caso contrário, TEXTO CORRIDO ÚNICO sem subtópicos. PROIBIDO período final citando nomes de diretrizes ou sociedades médicas. Termos essenciais em **negrito**.
  * "e" (Armadilha da Questão): 1 frase objetiva com ponto de confusão em **negrito**. Não comece com "Armadilha:".
  * "t" (Take-Home Message): 1 frase densa com ponto principal em **negrito**.
  * "g" (Evolução de Diretrizes): se houve mudança real desde o ano da prova até 2025/2026, explique em 1 frase objetiva; caso contrário "".
  * Negrito obrigatório em TODOS os blocos ("o", "f", "e", "t"). Proibido ponto e vírgula (;) em qualquer campo. Proibido nomes de cursinhos ou marcas comerciais.`;

function selectMode(q) {
  const yr = Number(q.year || 0);
  const band = (yr > 0 && yr <= 2019) ? 'lte2019' : 'gte2020';
  return { band, baseEffort: 'low', lite: false };
}

function buildPromptC(q, lite = false) {
  const goldAnswer = (q.correct_answer || (q.is_anulada ? 'ANULADA' : '')).trim().toUpperCase();
  const formattedOptions = q.options.map(o => `${o.letter}) ${o.text}`).join('\n');
  const negative = isNegativeStem(q.statement);
  const roman = hasRomanStem(q.statement);
  const prefix = lite ? STATIC_PREFIX_C_LITE : STATIC_PREFIX_C;
  return `${prefix}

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

  const ok4of4 =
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

  if (!ok4of4) return null;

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

async function fetchAllPending(targetSpecs) {
  const approvedImageSet = await loadApprovedImageSet(supabase, 'questions_direto');
  const specSet = new Set(targetSpecs);
  const bySpec = new Map(targetSpecs.map(s => [s, []]));
  let lastId = null;
  while (true) {
    let data = null;
    for (let att = 1; att <= 5; att++) {
      let q = supabase
        .from('questions_direto')
        .select('id,code,institution,banca,year,especialidade,tema,type,difficulty,correct_answer,is_anulada,has_gabarito,commentary_tier,statement,options,images')
        .eq('commentary_tier', 'nao_comentada')
        .order('id', { ascending: true })
        .limit(500);
      if (lastId) q = q.gt('id', lastId);
      const res = await q;
      if (!res.error) { data = res.data; break; }
      if (att === 5) throw new Error(res.error.message);
      await new Promise(r => setTimeout(r, 1500 * att));
    }
    if (!data || data.length === 0) break;
    lastId = data[data.length - 1].id;

    for (const r of data) {
      if (!specSet.has(r.especialidade)) continue;
      if (!r.has_gabarito) continue;
      const ans = String(r.correct_answer || '').trim().toUpperCase();
      if (!['A', 'B', 'C', 'D', 'E'].includes(ans) && !r.is_anulada) continue;
      const hasImg = (Array.isArray(r.images) && r.images.length > 0) || /!\[.*?\]\(/i.test(String(r.statement || ''));
      if (hasImg && !isImageApprovedForCommentary(approvedImageSet, r)) continue;
      const opts = Array.isArray(r.options) ? r.options : [];
      if (opts.length < 2 || /(discurs|dissert|aberta)/i.test(String(r.type || ''))) continue;
      if (String(r.statement || '').trim().length < 25) continue;
      bySpec.get(r.especialidade).push(r);
    }
    if (data.length < 500) break;
  }
  return bySpec;
}

function extractText(d) {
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

async function main() {
  fs.mkdirSync(path.dirname(STATE_PATH), { recursive: true });
  const tStart = Date.now();
  const state = {
    status: 'LOADING',
    model: DEPLOYMENT,
    effort: 'low',
    pipeline: 'Pipeline C (Otimizada + Diretrizes 2025/2026)',
    startedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    elapsedSec: 0,
    totalTarget: 0,
    processed: 0,
    ok4of4: 0,
    failed: 0,
    sqliteMirrored: 0,
    inTok: 0,
    cachedTok: 0,
    outTok: 0,
    reasTok: 0,
    costFullUSD: 0,      // $0.25/1M input + $2.00/1M output
    costWithCacheUSD: 0, // com desconto de cache
    byMode: {
      lte2019_minimal: { count: 0, inTok: 0, outTok: 0, reasTok: 0, costFullUSD: 0 },
      lte2019_low: { count: 0, inTok: 0, outTok: 0, reasTok: 0, costFullUSD: 0 },
      gte2020_low: { count: 0, inTok: 0, outTok: 0, reasTok: 0, costFullUSD: 0 }
    },
    bySpecialty: {},
    failures: [],
    recent: []
  };

  const saveState = () => {
    state.updatedAt = new Date().toISOString();
    state.elapsedSec = +((Date.now() - tStart) / 1000).toFixed(1);
    state.costFullUSD = +((state.inTok / 1e6) * 0.25 + (state.outTok / 1e6) * 2.00).toFixed(6);
    state.costWithCacheUSD = +(((state.inTok - state.cachedTok) / 1e6) * 0.25 + (state.cachedTok / 1e6) * 0.025 + (state.outTok / 1e6) * 2.00).toFixed(6);
    fs.writeFileSync(STATE_PATH, JSON.stringify(state, null, 2), 'utf8');
  };

  for (const s of SPECIALTIES) {
    state.bySpecialty[s] = { target: 0, processed: 0, ok4of4: 0, failed: 0, inTok: 0, outTok: 0 };
  }
  saveState();

  const db = fs.existsSync(DB_PATH) ? new DatabaseSync(DB_PATH) : null;
  if (db) db.exec('PRAGMA busy_timeout = 10000;');

  const bySpec = await fetchAllPending(SPECIALTIES);
  let queues = [];
  for (const spec of SPECIALTIES) {
    const list = bySpec.get(spec) || [];
    for (const q of list) queues.push(q);
  }
  if (LIMIT > 0 && queues.length > LIMIT) queues = queues.slice(0, LIMIT);
  for (const q of queues) state.bySpecialty[q.especialidade].target++;
  state.totalTarget = queues.length;
  for (const spec of SPECIALTIES) {
    console.log(`📋 ${spec}: ${state.bySpecialty[spec].target} na fila`);
  }
  state.status = 'RUNNING';
  saveState();

  const minimalSamples = [];

  const sqliteUpd = db
    ? db.prepare(`UPDATE questions_curated_staging SET commentary = ?, options = ?, commentary_tier = 'padrao_ouro' WHERE id IN (?,?,?)`)
    : null;

  let idx = 0;
  let pendingSqlite = [];

  function flushSqlite() {
    if (!db || !sqliteUpd || pendingSqlite.length === 0) return;
    const batch = pendingSqlite.splice(0, pendingSqlite.length);
    try {
      db.exec('BEGIN TRANSACTION');
      for (const m of batch) {
        state.sqliteMirrored += sqliteUpd.run(m.commentary, JSON.stringify(m.options), m.id, `questions_${m.id}`, `questions_expansion_direto_${m.id}`).changes;
      }
      db.exec('COMMIT');
    } catch (e) {
      try { db.exec('ROLLBACK'); } catch { }
      console.error('⚠️ SQLite flush:', e.message);
    }
  }

  async function worker() {
    while (true) {
      const i = idx++;
      if (i >= queues.length) return;
      const q = queues[i];
      const spec = q.especialidade;
      const modeInfo = selectMode(q);
      const prompt = buildPromptC(q, modeInfo.lite);
      let qIn = 0, qCached = 0, qOut = 0, qReas = 0, formatted = null, lastErr = '', usedEffort = modeInfo.baseEffort;

      let rlHits = 0;
      for (let att = 1; att <= 4; att++) {
        const effort = att <= 2 ? modeInfo.baseEffort : 'low';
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
          if (res.status === 429 && rlHits < 6) {
            rlHits++;
            att--;
            const waitMs = (parseInt(res.headers.get('retry-after') || '0', 10) * 1000) || (3000 * rlHits);
            await new Promise(r => setTimeout(r, waitMs));
            continue;
          }
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const d = await res.json();
          qIn += d.usage?.input_tokens || 0;
          qCached += d.usage?.input_tokens_details?.cached_tokens || 0;
          qOut += d.usage?.output_tokens || 0;
          qReas += d.usage?.output_tokens_details?.reasoning_tokens || 0;
          formatted = validateAndFormat(q, extractText(d));
          if (formatted) break;
          lastErr = 'Quality Gate 4/4 reprovou';
        } catch (e) {
          lastErr = e.message;
          await new Promise(r => setTimeout(r, 800 * att));
        }
      }

      let confirmedTier = null;
      if (formatted) {
        const { data, error } = await supabase
          .from('questions_direto')
          .update({ commentary: formatted.fullCommentary, options: formatted.cleanedOptions })
          .eq('id', q.id)
          .select('id, commentary_tier');
        if (error || !data || data.length === 0 || data[0].commentary_tier !== 'padrao_ouro') {
          lastErr = error?.message || `tier=${data?.[0]?.commentary_tier || 'none'}`;
          formatted = null;
        } else {
          confirmedTier = data[0].commentary_tier;
          pendingSqlite.push({ id: q.id, commentary: formatted.fullCommentary, options: formatted.cleanedOptions });
          if (pendingSqlite.length >= 20) flushSqlite();
        }
      }

      state.processed++;
      state.inTok += qIn;
      state.cachedTok += qCached;
      state.outTok += qOut;
      state.reasTok += qReas;
      state.bySpecialty[spec].processed++;
      state.bySpecialty[spec].inTok += qIn;
      state.bySpecialty[spec].outTok += qOut;

      if (formatted && confirmedTier === 'padrao_ouro') {
        state.ok4of4++;
        state.bySpecialty[spec].ok4of4++;
        const mKey = `${modeInfo.band}_${usedEffort}`;
        if (state.byMode[mKey]) {
          state.byMode[mKey].count++;
          state.byMode[mKey].inTok += qIn;
          state.byMode[mKey].outTok += qOut;
          state.byMode[mKey].reasTok += qReas;
          state.byMode[mKey].costFullUSD = +(state.byMode[mKey].costFullUSD + (qIn / 1e6) * 0.25 + (qOut / 1e6) * 2.00).toFixed(6);
        }
        if (usedEffort === 'minimal' && minimalSamples.length < 10) {
          const expl = {};
          for (const o of formatted.cleanedOptions) expl[String(o.letter).toUpperCase()] = o.explanation || '';
          minimalSamples.push({
            uid: `min10_${q.code}`,
            code: q.code,
            category: 'direta',
            institution: q.institution || q.banca || 'Oficial',
            year: q.year || '',
            especialidade: spec,
            tema: q.tema || '',
            difficulty: q.difficulty || '',
            correct_answer: q.correct_answer || '',
            statement: q.statement || '',
            options: q.options || [],
            features: {
              routerEffort: 'minimal',
              charCount: String(q.statement || '').length,
              reasons: [`Ano ${q.year} (≤2019 · Pipeline C Lite)`, 'Exclusiva minimal (0 reasoning)', `Tema: ${q.tema || 'Geral'}`]
            },
            runs: [{
              runId: `${q.code}_excl_minimal`,
              model: 'gpt-5-mini (Pipeline C Lite · Supabase)',
              effort: 'minimal',
              inTok: qIn,
              outTok: qOut,
              reasTok: qReas,
              visTok: qOut - qReas,
              costUSD: +((qIn / 1e6) * 0.25 + (qOut / 1e6) * 2.00).toFixed(6),
              ms: null,
              attempts: 1,
              qgOk: true,
              fullCommentary: formatted.fullCommentary,
              optionExplanations: expl
            }]
          });
        }
      } else {
        state.failed++;
        state.bySpecialty[spec].failed++;
        state.failures.unshift({ code: q.code, especialidade: spec, error: lastErr || 'Falha desconhecida', at: new Date().toLocaleTimeString('pt-BR') });
        if (state.failures.length > 200) state.failures.pop();
      }

      state.recent.unshift({
        code: q.code,
        especialidade: spec,
        status: formatted ? '4/4 padrao_ouro' : 'FALHA',
        inTok: qIn,
        outTok: qOut,
        costUSD: +((qIn / 1e6) * 0.25 + (qOut / 1e6) * 2.00).toFixed(6),
        at: new Date().toLocaleTimeString('pt-BR')
      });
      if (state.recent.length > 30) state.recent.pop();

      if (state.processed % 5 === 0 || state.processed === state.totalTarget) {
        saveState();
      }
      if (state.processed % 25 === 0 || state.processed === state.totalTarget) {
        console.log(`[${state.processed}/${state.totalTarget}] 4/4=${state.ok4of4} fail=${state.failed} | $${((state.inTok / 1e6) * 0.25 + (state.outTok / 1e6) * 2.00).toFixed(4)}`);
      }
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  flushSqlite();
  if (db) db.close();

  if (minimalSamples.length > 0) {
    let existing = [];
    try { if (fs.existsSync(LAB_RUNS_PATH)) existing = JSON.parse(fs.readFileSync(LAB_RUNS_PATH, 'utf8')); } catch { }
    existing = existing.filter(s => s.id !== 'minimal_10_exclusive_lte2019');
    existing.push({
      id: 'minimal_10_exclusive_lte2019',
      label: `Exclusivas MINIMAL (≤ 2019) — ${minimalSamples.length} questões da produção`,
      description: '10 questões geradas exclusivamente em minimal (Pipeline C Lite, gravadas no Supabase).',
      items: minimalSamples
    });
    fs.writeFileSync(LAB_RUNS_PATH, JSON.stringify(existing, null, 2), 'utf8');
  }

  state.status = 'DONE';
  saveState();
  console.log(`\n✅ PRODUÇÃO CONCLUÍDA: ${state.ok4of4}/${state.totalTarget} 4/4 padrão ouro | falhas=${state.failed} | custo=$${state.costFullUSD}`);
  console.log('📊 Por faixa/esforço:', JSON.stringify(state.byMode, null, 2));
}

main().catch(err => {
  console.error('❌ FATAL:', err);
  process.exit(1);
});
