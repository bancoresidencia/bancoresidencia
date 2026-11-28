import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createClient } from '@supabase/supabase-js';
import { getSpecialtyGuideline, sanitizeText } from './solve_questions_engine.mjs';

const PORT = process.env.LAB_PORT ? parseInt(process.env.LAB_PORT, 10) : 3337;
const DB_PATH = path.resolve('data/supabase_tables/supabase_tables.db');
const SCRATCH_DIR = 'C:/Users/froge/.gemini/antigravity/brain/6da6904c-c2d0-4f4e-8e1b-48ab6c75d1d3/scratch';
const LAB_STORE_PATH = path.resolve('data/backups/commentary_lab_runs.json');
const REVIEWS_PATH = path.resolve('data/backups/commentary_lab_reviews.json');

const env = {};
if (fs.existsSync('.env.local')) {
  for (const l of fs.readFileSync('.env.local', 'utf8').split('\n')) {
    const t = l.trim();
    if (!t || t.startsWith('#')) continue;
    const i = t.indexOf('=');
    if (i > 0) env[t.slice(0, i).trim()] = t.slice(i + 1).trim().replace(/^['"]|['"]$/g, '');
  }
}

const supabase = env.NEXT_PUBLIC_SUPABASE_URL && (env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY)
  ? createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false }
    })
  : null;

const RESOURCE_BASE = (env.AZURE_OPENAI_ENDPOINT || 'https://aguiarnathan010-3136-resource.services.ai.azure.com').replace(/\/$/, '');
const AZURE_KEY = env.AZURE_OPENAI_API_KEY || '';

const PRICING = {
  'gpt-5-mini': { inPer1M: 0.25, outPer1M: 2.00 },
  'gpt-4.1-mini': { inPer1M: 0.40, outPer1M: 1.60 }
};

function calcCost(model, inTok, outTok) {
  const p = PRICING[model] || PRICING['gpt-5-mini'];
  return +((inTok / 1e6) * p.inPer1M + (outTok / 1e6) * p.outPer1M).toFixed(6);
}

const db = fs.existsSync(DB_PATH) ? new DatabaseSync(DB_PATH) : null;

function lookupQuestionMeta(code) {
  if (!db || !code) return null;
  try {
    const row = db.prepare(`
      SELECT id, code, institution, banca, year, especialidade, tema, foco, subfoco,
             type, difficulty, correct_answer, is_anulada, statement, options
      FROM questions_curated_staging
      WHERE code = ?
      LIMIT 1
    `).get(code);
    if (!row) return null;
    return {
      ...row,
      options: typeof row.options === 'string' ? JSON.parse(row.options) : (row.options || [])
    };
  } catch {
    return null;
  }
}

function classifyQuestionFeatures(q) {
  const stmt = String(q.statement || '');
  const opts = Array.isArray(q.options) ? q.options : [];
  const hasRoman = /\b(I|II|III|IV)\b/.test(stmt) && /(I\.|I -|I –|I\)|I :|I, |I e |V ou F|verdadeiro ou falso)/i.test(stmt);
  const hasImg = (Array.isArray(q.images) && q.images.length > 0) || /!\[.*?\]\(/i.test(stmt);
  const isDisc = opts.length < 2 || /(discurs|dissert|aberta)/i.test(String(q.type || ''));
  const isHard = /dif[ií]cil|hard/i.test(String(q.difficulty || ''));
  const isNegative = /\b(incorreta|exceto|falsa|errada|não se aplica|não corresponde)\b/i.test(stmt);
  const reasons = [];
  if (hasRoman) reasons.push('Assertivas I/II/III/IV ou V/F');
  if (hasImg) reasons.push('Possui imagem');
  if (isDisc) reasons.push('Discursiva/aberta');
  if (q.is_anulada) reasons.push('Anulada');
  if (isHard) reasons.push('Dificuldade alta');
  if (stmt.length >= 450) reasons.push(`Enunciado longo (${stmt.length} chars)`);
  if (isNegative) reasons.push('Enunciado negativo (INCORRETA/EXCETO)');
  if (reasons.length === 0) reasons.push(`Objetiva direta (${stmt.length} chars)`);
  const routerEffort = (hasRoman || hasImg || isDisc || Boolean(q.is_anulada) || isHard || stmt.length >= 450) ? 'low' : 'minimal';
  return { routerEffort, charCount: stmt.length, hasRoman, hasImg, isDisc, isHard, isNegative, reasons };
}

function formatFullFromParsed(parsed) {
  if (!parsed) return '';
  return [
    parsed.finalCommentary || '',
    parsed.mainErrorReason ? `\nPrincipal Motivo de Erro:\n${parsed.mainErrorReason}` : '',
    parsed.takeHomeMessage ? `\nTake-Home Message:\n${parsed.takeHomeMessage}` : '',
    parsed.guidelineEvolution ? `\nEvolução de Diretrizes:\n${parsed.guidelineEvolution}` : '',
    '\nReferências:\n• Em atualização'
  ].filter(Boolean).join('\n');
}

function loadJsonSafe(p, fallback) {
  try {
    if (fs.existsSync(p)) return JSON.parse(fs.readFileSync(p, 'utf8'));
  } catch {}
  return fallback;
}

function buildDataset() {
  const suites = [];

  // 0. Antes vs Depois (3 questões)
  const beforeAfterPath = path.join(SCRATCH_DIR, 'compare_before_after.json');
  const beforeAfter = loadJsonSafe(beforeAfterPath, null);
  if (beforeAfter && Array.isArray(beforeAfter.items)) {
    suites.push(beforeAfter);
  }

  // 0.5 Publicadas no Banco — Teste Sync GPT-5-mini (5 minimal + 5 low)
  const PUBLISHED_10 = [
    { code: 'EXP-DIR-148344', effort: 'minimal', inTok: 1085, outTok: 430, reasTok: 0 },
    { code: 'EXP-DIR-24649',  effort: 'minimal', inTok: 1143, outTok: 462, reasTok: 0 },
    { code: 'EXP-DIR-8380',   effort: 'minimal', inTok: 996,  outTok: 438, reasTok: 0 },
    { code: 'EXP-DIR-9005',   effort: 'minimal', inTok: 1157, outTok: 522, reasTok: 0 },
    { code: 'EXP-DIR-54218',  effort: 'minimal', inTok: 1073, outTok: 537, reasTok: 0 },
    { code: 'EXP-DIR-4824',   effort: 'low',     inTok: 1349, outTok: 562, reasTok: 64 },
    { code: 'EXP-DIR-674',    effort: 'low',     inTok: 1060, outTok: 841, reasTok: 256 },
    { code: 'EXP-DIR-3141',   effort: 'low',     inTok: 1090, outTok: 756, reasTok: 192 },
    { code: 'EXP-DIR-198186', effort: 'low',     inTok: 1253, outTok: 1175, reasTok: 576 },
    { code: 'EXP-DIR-41355',  effort: 'low',     inTok: 1296, outTok: 1443, reasTok: 896 }
  ];
  if (db) {
    const stmtPub = db.prepare(`
      SELECT id, code, institution, banca, year, especialidade, tema, foco, subfoco,
             type, difficulty, correct_answer, is_anulada, statement, options, commentary
      FROM questions_curated_staging
      WHERE code = ?
      LIMIT 1
    `);
    const pubItems = [];
    for (const p of PUBLISHED_10) {
      const row = stmtPub.get(p.code);
      if (!row) continue;
      const opts = typeof row.options === 'string' ? JSON.parse(row.options) : (row.options || []);
      const q = { ...row, options: opts };
      const features = classifyQuestionFeatures(q);
      const expl = {};
      for (const o of opts) expl[String(o.letter).toUpperCase()] = o.explanation || '';
      pubItems.push({
        uid: `pub_${p.code}`,
        code: p.code,
        category: p.effort === 'low' ? 'complexa' : 'direta',
        institution: q.institution || q.banca || 'Oficial',
        year: q.year || '',
        especialidade: q.especialidade || '',
        tema: q.tema || '',
        foco: q.foco || '',
        subfoco: q.subfoco || '',
        difficulty: q.difficulty || '',
        correct_answer: q.correct_answer || '',
        statement: q.statement || '',
        options: opts,
        features,
        runs: [{
          runId: `${p.code}_pub_${p.effort}`,
          model: 'gpt-5-mini (PUBLICADA)',
          effort: p.effort,
          inTok: p.inTok,
          outTok: p.outTok,
          reasTok: p.reasTok,
          visTok: p.outTok - p.reasTok,
          costUSD: calcCost('gpt-5-mini', p.inTok, p.outTok),
          ms: null,
          attempts: 1,
          qgOk: true,
          fullCommentary: q.commentary || '',
          optionExplanations: expl
        }]
      });
    }
    if (pubItems.length > 0) {
      suites.push({
        id: 'published_gpt5_mini_10',
        label: `Publicadas no Banco — GPT-5-mini minimal + low (${pubItems.length} questões)`,
        description: 'As 10 questões publicadas no Supabase/SQLite pelo roteador adaptativo (5 minimal + 5 low).',
        items: pubItems
      });
    }
  }

  // 1. compare_minimal_vs_low.json
  const minVsLowPath = path.join(SCRATCH_DIR, 'compare_minimal_vs_low.json');
  const minVsLow = loadJsonSafe(minVsLowPath, null);
  if (Array.isArray(minVsLow)) {
    suites.push({
      id: 'compare_minimal_vs_low',
      label: 'GPT-5-mini: minimal vs low (6 questões)',
      description: '3 questões diretas + 3 complexas geradas lado a lado com o mesmo prompt.',
      items: minVsLow.map(item => {
        const meta = lookupQuestionMeta(item.code) || {};
        const q = { ...meta, ...item };
        const features = classifyQuestionFeatures(q);
        return {
          uid: `mvl_${item.code}`,
          code: item.code,
          category: item.category || (features.routerEffort === 'low' ? 'complexa' : 'direta'),
          institution: q.institution || q.banca || 'Oficial',
          year: q.year || '',
          especialidade: q.especialidade || '',
          tema: q.tema || '',
          foco: q.foco || '',
          subfoco: q.subfoco || '',
          difficulty: q.difficulty || '',
          correct_answer: q.correct_answer || '',
          statement: q.statement || '',
          options: q.options || [],
          features,
          runs: [
            {
              runId: `${item.code}_minimal`,
              model: 'gpt-5-mini',
              effort: 'minimal',
              inTok: item.minimal.inTok,
              outTok: item.minimal.outTok,
              reasTok: item.minimal.reasTok || 0,
              visTok: (item.minimal.outTok || 0) - (item.minimal.reasTok || 0),
              costUSD: item.minimal.costUSD ?? calcCost('gpt-5-mini', item.minimal.inTok, item.minimal.outTok),
              ms: item.minimal.ms || null,
              attempts: 1,
              qgOk: item.minimal.qgOk,
              fullCommentary: item.minimal.fullCommentary,
              optionExplanations: item.minimal.optionExplanations || {}
            },
            {
              runId: `${item.code}_low`,
              model: 'gpt-5-mini',
              effort: 'low',
              inTok: item.low.inTok,
              outTok: item.low.outTok,
              reasTok: item.low.reasTok || 0,
              visTok: (item.low.outTok || 0) - (item.low.reasTok || 0),
              costUSD: item.low.costUSD ?? calcCost('gpt-5-mini', item.low.inTok, item.low.outTok),
              ms: item.low.ms || null,
              attempts: 1,
              qgOk: item.low.qgOk,
              fullCommentary: item.low.fullCommentary,
              optionExplanations: item.low.optionExplanations || {}
            }
          ]
        };
      })
    });
  }

  // 2. compare_5_vs_41.json
  const cmp541Path = path.join(SCRATCH_DIR, 'compare_5_vs_41.json');
  const cmp541 = loadJsonSafe(cmp541Path, null);
  if (cmp541 && (Array.isArray(cmp541.gpt41mini) || Array.isArray(cmp541.gpt5mini))) {
    const byCode = new Map();
    const ingest = (arr, modelName, defaultEffort) => {
      for (const r of (arr || [])) {
        if (!byCode.has(r.code)) {
          const meta = lookupQuestionMeta(r.code) || {};
          const opts = meta.options?.length ? meta.options : (r.parsed?.options || []).map(o => ({ letter: o.letter, text: o.text }));
          const q = { ...meta, code: r.code, especialidade: meta.especialidade || r.especialidade, options: opts };
          byCode.set(r.code, {
            uid: `5v41_${r.code}`,
            code: r.code,
            category: classifyQuestionFeatures(q).routerEffort === 'low' ? 'complexa' : 'direta',
            institution: q.institution || q.banca || 'Oficial',
            year: q.year || '',
            especialidade: q.especialidade || '',
            tema: q.tema || '',
            foco: q.foco || '',
            subfoco: q.subfoco || '',
            difficulty: q.difficulty || '',
            correct_answer: q.correct_answer || '',
            statement: q.statement || '(Enunciado não encontrado no SQLite local)',
            options: q.options || [],
            features: classifyQuestionFeatures(q),
            runs: []
          });
        }
        const entry = byCode.get(r.code);
        const expl = {};
        for (const o of (r.parsed?.options || [])) expl[String(o.letter).toUpperCase()] = o.explanation;
        entry.runs.push({
          runId: `${r.code}_${modelName}`,
          model: modelName,
          effort: r.effort || defaultEffort,
          inTok: r.inputTokens || 0,
          outTok: r.outputTokens || 0,
          reasTok: r.reasoningTokens || 0,
          visTok: (r.outputTokens || 0) - (r.reasoningTokens || 0),
          costUSD: calcCost(modelName, r.inputTokens || 0, r.outputTokens || 0),
          ms: r.ms || null,
          attempts: r.attempts || 1,
          qgOk: true,
          fullCommentary: formatFullFromParsed(r.parsed),
          optionExplanations: expl
        });
      }
    };
    ingest(cmp541.gpt41mini, 'gpt-4.1-mini', 'N/A (não-reasoning)');
    ingest(cmp541.gpt5mini, 'gpt-5-mini', 'low');
    suites.push({
      id: 'compare_5_vs_41',
      label: 'GPT-5-mini vs GPT-4.1-mini (3 questões)',
      description: 'Comparativo direto entre os dois modelos nas mesmas questões.',
      items: Array.from(byCode.values())
    });
  }

  // 3. gpt41mini_5_preview.json
  const p41Path = path.join(SCRATCH_DIR, 'gpt41mini_5_preview.json');
  const p41 = loadJsonSafe(p41Path, null);
  if (Array.isArray(p41)) {
    suites.push({
      id: 'gpt41mini_5_preview',
      label: 'GPT-4.1-mini Preview (5 questões)',
      description: 'Bateria inicial com gpt-4.1-mini.',
      items: p41.map(item => {
        const meta = lookupQuestionMeta(item.code) || {};
        const q = { ...meta, ...item };
        const features = classifyQuestionFeatures(q);
        const expl = {};
        for (const o of (item.options || [])) expl[String(o.letter).toUpperCase()] = o.explanation || '';
        const inTok = item.tokens?.input || 0;
        const outTok = item.tokens?.output || 0;
        return {
          uid: `p41_${item.code}`,
          code: item.code,
          category: features.routerEffort === 'low' ? 'complexa' : 'direta',
          institution: q.institution || q.banca || 'Oficial',
          year: q.year || '',
          especialidade: q.especialidade || '',
          tema: q.tema || '',
          foco: q.foco || '',
          subfoco: q.subfoco || '',
          difficulty: q.difficulty || '',
          correct_answer: q.correct_answer || '',
          statement: q.statement || '',
          options: q.options || [],
          features,
          runs: [{
            runId: `${item.code}_gpt41mini`,
            model: 'gpt-4.1-mini',
            effort: 'N/A (não-reasoning)',
            inTok,
            outTok,
            reasTok: 0,
            visTok: outTok,
            costUSD: calcCost('gpt-4.1-mini', inTok, outTok),
            ms: item.ms || null,
            attempts: 1,
            qgOk: true,
            fullCommentary: item.commentary || '',
            optionExplanations: expl
          }]
        };
      })
    });
  }

  // 4. Custom lab runs saved via UI
  const labRuns = loadJsonSafe(LAB_STORE_PATH, []);
  if (Array.isArray(labRuns) && labRuns.length > 0) {
    for (const s of labRuns) suites.unshift(s);
  }

  return suites;
}

function buildCurrentPrompt(q) {
  const goldAnswer = (q.correct_answer || (q.is_anulada ? 'ANULADA' : '')).trim().toUpperCase();
  const negative = /\b(incorreta|exceto|falsa|errada|n[ãa]o\s+se\s+aplica|n[ãa]o\s+corresponde|n[ãa]o\s+[ée]\s+corret[ao])\b/i.test(String(q.statement || ''));
  const formattedOptions = q.options.map(o => `${o.letter}) ${o.text}`).join('\n');
  const optLetters = q.options.map(o => o.letter).join(', ');
  const optionsSchemaExample = q.options
    .map(o => {
      const isGold = o.letter === goldAnswer;
      if (negative) {
        return isGold
          ? `    "${o.letter}": "Afirmação falsa (gabarito): explique o erro clínico em **negrito** e informe a conduta ou dado correto em período direto."`
          : `    "${o.letter}": "Afirmação verdadeira: confirme objetivamente o fundamento médico com termo-chave em **negrito**, sem inventar erro."`;
      }
      return isGold
        ? `    "${o.letter}": "Conduta ou conceito central em **negrito** que valida a alternativa em período direto."`
        : `    "${o.letter}": "Conceito incorreto em **negrito** seguido da informação médica correta em 1 ou 2 frases fluidas."`;
    })
    .join(',\n');

  const roleInstruction = getSpecialtyGuideline(q.especialidade, q.tema);
  const polarityRule = negative
    ? `   - ATENÇÃO (QUESTÃO NEGATIVA — Pede a INCORRETA/EXCETO):
     * A letra ${goldAnswer} é a ÚNICA afirmação FALSA: aponte o conceito incorreto em **negrito** e apresente o dado ou conduta correta.
     * As demais letras são afirmações VERDADEIRAS pela banca: confirme objetivamente o fundamento médico de cada uma com termo-chave em **negrito**. PROIBIDO inventar erro ou corrigir afirmações verdadeiras.`
    : `   - Letra ${goldAnswer} (correta): destaque o conceito ou conduta mandatória em **negrito** (nunca negrite a frase inteira).
   - Demais letras (incorretas): 1 a 2 frases curtas (100-140 caracteres), destacando o erro em **negrito** e apresentando a informação correta de forma fluida.`;

  return `${roleInstruction}
Fundamente com rigor acadêmico, concisão e exatidão clínica o gabarito oficial da banca examinadora.

Dados da Questão:
- Instituição/Banca: ${q.institution || q.banca || 'Oficial'} (${q.year || 2024})
- Especialidade/Tema: ${q.especialidade || 'Clínica'} - ${q.tema || 'Geral'}

Enunciado:
${q.statement}

Alternativas:
${formattedOptions}

🔒 GABARITO OFICIAL IMUTÁVEL (ÂNCORA DE OURO): ALTERNATIVA ${goldAnswer}.
Fundamente tecnicamente o gabarito ${goldAnswer} e as demais alternativas. Proibido divergir do gabarito oficial.

REGRAS OBRIGATÓRIAS:
1. Justificativas das Opções (${optLetters}):
${polarityRule}
   - Estilo obrigatório: período direto e natural com ponto final. PROIBIDO usar ponto e vírgula (;), rótulos como "correção:", "padrão-ouro:", "erro:" ou palavras em inglês.
   - Sem metarretórica: vá direto ao raciocínio clínico, sem "está correta", "é compatível", "é adequado" ou "é mostrado".
   - Exemplo bom: "O relatório instituiu **maior controle estatal do ensino médico**, exigindo padronização curricular nas universidades."
2. Comentário Final ("finalCommentary"):
   - TEXTO CORRIDO ÚNICO (~100 a 140 palavras / 600 a 650 caracteres), unindo diagnóstico à conduta, termos essenciais em **negrito**, sem subtópicos e sem nomes de cursinhos.
3. Principal Motivo de Erro ("mainErrorReason"):
   - Analise a pegadinha dos distratores destacando obrigatoriamente o ponto de confusão em **negrito**.
4. Take-Home Message ("takeHomeMessage"):
   - Pérola prática central (1 a 2 frases densas) destacando obrigatoriamente o ponto principal em **negrito**.
5. Negrito obrigatório em TODOS os blocos: todas as justificativas de alternativas, o Comentário Final, o Principal Motivo de Erro e a Take-Home Message devem conter termos-chave marcados com **...**.
6. Evolução de Diretrizes ("guidelineEvolution"):
   - Preencha APENAS se houve mudança real desde o ano da prova; caso contrário retorne "".

Responda ESTRITAMENTE em JSON válido:
{
  "optionExplanations": {
${optionsSchemaExample}
  },
  "finalCommentary": "...",
  "mainErrorReason": "...",
  "takeHomeMessage": "...",
  "guidelineEvolution": ""
}`;
}

async function runLiveComparison({ models, efforts, count, filterCategory, offset }) {
  if (!supabase || !AZURE_KEY) {
    throw new Error('Supabase ou AZURE_OPENAI_API_KEY não configurados no .env.local.');
  }
  const picked = [];
  let lastId = null;
  let skipped = 0;

  while (picked.length < count) {
    let q = supabase
      .from('questions_direto')
      .select('id,code,institution,banca,year,especialidade,tema,foco,subfoco,type,difficulty,correct_answer,is_anulada,has_gabarito,commentary_tier,statement,options,images')
      .order('id', { ascending: true })
      .limit(500);
    if (lastId) q = q.gt('id', lastId);
    const { data, error } = await q;
    if (error) throw new Error(error.message);
    if (!data || data.length === 0) break;
    lastId = data[data.length - 1].id;

    for (const r of data) {
      if (r.commentary_tier !== 'nao_comentada' || r.has_gabarito !== true) continue;
      const ans = String(r.correct_answer || '').trim().toUpperCase();
      if (!['A', 'B', 'C', 'D', 'E'].includes(ans)) continue;
      if (Array.isArray(r.images) && r.images.length > 0) continue;
      if (/!\[.*?\]\(/i.test(String(r.statement || ''))) continue;
      const opts = Array.isArray(r.options) ? r.options : [];
      if (opts.length < 4 || /(discurs|dissert|aberta)/i.test(String(r.type || ''))) continue;
      if (String(r.statement || '').trim().length < 25) continue;

      const feat = classifyQuestionFeatures(r);
      const cat = feat.routerEffort === 'low' ? 'complexa' : 'direta';
      if (filterCategory !== 'todas' && cat !== filterCategory) continue;

      if (skipped < offset) { skipped++; continue; }
      picked.push({ ...r, _cat: cat, _features: feat });
      if (picked.length >= count) break;
    }
  }

  const hasBold = s => /\*\*[^*\n]{2,}\*\*/.test(String(s || ''));
  const items = await Promise.all(picked.map(async q => {
    const prompt = buildCurrentPrompt(q);
    const combos = [];
    for (const m of models) {
      if (m === 'gpt-4.1-mini') {
        combos.push({ model: m, effort: 'none' });
      } else {
        for (const e of efforts) combos.push({ model: m, effort: e });
      }
    }

    const runs = await Promise.all(combos.map(async ({ model, effort }) => {
      const t0 = Date.now();
      const body = {
        model,
        instructions: 'Você é um preceptor médico especialista de elite no Brasil. Responda sempre em JSON válido puro, sem markdown extra fora das strings JSON e sem tags HTML.',
        input: prompt,
        max_output_tokens: 3500,
        text: { format: { type: 'json_object' } }
      };
      if (model === 'gpt-5-mini' && effort !== 'none') {
        body.reasoning = { effort };
      }
      const res = await fetch(`${RESOURCE_BASE}/openai/v1/responses`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'api-key': AZURE_KEY },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(60000)
      });
      const ms = Date.now() - t0;
      if (!res.ok) {
        return {
          runId: `${q.code}_${model}_${effort}`,
          model,
          effort: effort === 'none' ? 'N/A' : effort,
          inTok: 0, outTok: 0, reasTok: 0, visTok: 0, costUSD: 0, ms,
          attempts: 1, qgOk: false,
          fullCommentary: `ERRO HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`,
          optionExplanations: {}
        };
      }
      const d = await res.json();
      let txt = d.output_text || '';
      if (!txt && Array.isArray(d.output)) {
        for (const it of d.output) {
          if (it.type === 'message' && Array.isArray(it.content)) {
            for (const c of it.content) if (c.text) txt += c.text;
          }
        }
      }
      let parsed = null;
      let qgOk = false;
      const expl = {};
      try {
        let clean = txt.trim().replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/\s*```$/i, '').trim();
        const fb = clean.indexOf('{'), lb = clean.lastIndexOf('}');
        if (fb !== -1 && lb > fb) clean = clean.slice(fb, lb + 1);
        parsed = JSON.parse(clean);
        for (const [k, v] of Object.entries(parsed.optionExplanations || {})) {
          expl[String(k).trim().toUpperCase()] = sanitizeText(v || '').trim().replace(/;\s*(\*\*)?([a-zà-úA-ZÀ-Ú0-9])/g, (_, bold = '', ch) => `. ${bold}${ch.toUpperCase()}`);
        }
        qgOk = hasBold(parsed.finalCommentary) && hasBold(parsed.mainErrorReason) && hasBold(parsed.takeHomeMessage) &&
          q.options.every(o => hasBold(expl[String(o.letter).toUpperCase()]));
      } catch {}

      const inTok = d.usage?.input_tokens || 0;
      const outTok = d.usage?.output_tokens || 0;
      const reasTok = d.usage?.output_tokens_details?.reasoning_tokens || 0;
      return {
        runId: `${q.code}_${model}_${effort}`,
        model,
        effort: effort === 'none' ? 'N/A (não-reasoning)' : effort,
        inTok,
        outTok,
        reasTok,
        visTok: outTok - reasTok,
        costUSD: calcCost(model, inTok, outTok),
        ms,
        attempts: 1,
        qgOk,
        fullCommentary: parsed ? formatFullFromParsed({
          finalCommentary: sanitizeText(parsed.finalCommentary || ''),
          mainErrorReason: sanitizeText(parsed.mainErrorReason || ''),
          takeHomeMessage: sanitizeText(parsed.takeHomeMessage || ''),
          guidelineEvolution: sanitizeText(parsed.guidelineEvolution || '')
        }) : txt,
        optionExplanations: expl
      };
    }));

    return {
      uid: `live_${Date.now()}_${q.code}`,
      code: q.code,
      category: q._cat,
      institution: q.institution || q.banca || 'Oficial',
      year: q.year || '',
      especialidade: q.especialidade || '',
      tema: q.tema || '',
      foco: q.foco || '',
      subfoco: q.subfoco || '',
      difficulty: q.difficulty || '',
      correct_answer: q.correct_answer || '',
      statement: q.statement || '',
      options: q.options || [],
      features: q._features,
      runs
    };
  }));

  const suite = {
    id: `live_${Date.now()}`,
    label: `Teste Ao Vivo (${models.join(' + ')} | ${efforts.join('/')}) — ${items.length} q.`,
    description: `Gerado em ${new Date().toLocaleString('pt-BR')} (sem gravação no banco). Filtro: ${filterCategory}, offset=${offset}.`,
    items
  };

  const prev = loadJsonSafe(LAB_STORE_PATH, []);
  prev.push(suite);
  fs.mkdirSync(path.dirname(LAB_STORE_PATH), { recursive: true });
  fs.writeFileSync(LAB_STORE_PATH, JSON.stringify(prev, null, 2), 'utf8');
  return suite;
}

const HTML_PAGE = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>Lab de Qualidade de Comentários — Banco Residência</title>
<style>
  :root {
    --bg: #0f1115;
    --surface: #171a21;
    --surface-2: #1f242d;
    --border: #2a303c;
    --text: #e6eaf2;
    --muted: #98a2b3;
    --accent: #3b82f6;
    --ok: #22c55e;
    --warn: #f59e0b;
    --bad: #ef4444;
  }
  * { box-sizing: border-box; }
  body {
    margin: 0; font-family: Inter, system-ui, -apple-system, sans-serif;
    background: var(--bg); color: var(--text); line-height: 1.5;
  }
  header {
    position: sticky; top: 0; z-index: 20;
    background: rgba(15,17,21,0.95); backdrop-filter: blur(8px);
    border-bottom: 1px solid var(--border); padding: 14px 24px;
    display: flex; flex-wrap: wrap; gap: 12px; align-items: center; justify-content: space-between;
  }
  header h1 { margin: 0; font-size: 18px; font-weight: 700; }
  .controls { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; }
  select, input, button {
    background: var(--surface-2); color: var(--text); border: 1px solid var(--border);
    border-radius: 8px; padding: 7px 11px; font-size: 13px;
  }
  button { cursor: pointer; font-weight: 600; }
  button.primary { background: var(--accent); border-color: var(--accent); color: #fff; }
  button:disabled { opacity: 0.5; cursor: not-allowed; }
  main { max-width: 1760px; margin: 0 auto; padding: 20px 24px 60px; }
  .summary-bar {
    display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
    gap: 12px; margin-bottom: 20px;
  }
  .stat-card {
    background: var(--surface); border: 1px solid var(--border); border-radius: 10px; padding: 12px 14px;
  }
  .stat-card .lbl { font-size: 11px; text-transform: uppercase; color: var(--muted); letter-spacing: .04em; }
  .stat-card .val { font-size: 18px; font-weight: 700; margin-top: 4px; }
  .stat-card .sub { font-size: 12px; color: var(--muted); margin-top: 2px; }
  .runner-box {
    background: var(--surface); border: 1px solid var(--border); border-radius: 10px;
    padding: 14px 16px; margin-bottom: 20px; display: flex; flex-wrap: wrap; gap: 12px; align-items: center;
  }
  .q-card {
    background: var(--surface); border: 1px solid var(--border); border-radius: 12px;
    margin-bottom: 24px; overflow: hidden;
  }
  .q-head {
    background: var(--surface-2); padding: 14px 18px; border-bottom: 1px solid var(--border);
    display: flex; flex-wrap: wrap; gap: 8px; align-items: center; justify-content: space-between;
  }
  .badges { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
  .badge {
    font-size: 11px; font-weight: 600; padding: 3px 8px; border-radius: 999px;
    background: #252b36; border: 1px solid var(--border); color: var(--text);
  }
  .badge.gold { background: rgba(34,197,94,0.15); border-color: rgba(34,197,94,0.4); color: #86efac; }
  .badge.direta { background: rgba(59,130,246,0.15); border-color: rgba(59,130,246,0.4); color: #93c5fd; }
  .badge.complexa { background: rgba(245,158,11,0.15); border-color: rgba(245,158,11,0.4); color: #fcd34d; }
  .q-body { padding: 18px; }
  .stmt { font-size: 14px; white-space: pre-wrap; margin-bottom: 14px; }
  .features-strip {
    font-size: 12px; color: var(--muted); background: #12151b; border: 1px solid var(--border);
    border-radius: 8px; padding: 8px 12px; margin-bottom: 14px;
  }
  .opts-list { display: flex; flex-direction: column; gap: 6px; margin-bottom: 16px; }
  .opt-item {
    padding: 8px 12px; border-radius: 8px; border: 1px solid var(--border);
    background: #13161c; font-size: 13px;
  }
  .opt-item.correct { border-color: rgba(34,197,94,0.55); background: rgba(34,197,94,0.08); }
  .runs-grid {
    display: grid; grid-template-columns: repeat(auto-fit, minmax(380px, 1fr));
    gap: 14px;
  }
  .runs-grid.cols-3 {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
  .runs-grid.cols-2 {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .effort-group { margin-top: 16px; }
  .effort-title {
    font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: .06em;
    color: #93c5fd; margin: 0 0 8px; padding: 6px 10px; background: #141923;
    border-left: 3px solid var(--accent); border-radius: 4px;
  }
  @media (max-width: 1180px) {
    .runs-grid.cols-3 { grid-template-columns: 1fr; }
  }
  .run-col {
    background: #12151b; border: 1px solid var(--border); border-radius: 10px;
    display: flex; flex-direction: column; overflow: hidden;
  }
  .run-head {
    padding: 10px 14px; background: #1a1f28; border-bottom: 1px solid var(--border);
    display: flex; flex-wrap: wrap; gap: 8px; justify-content: space-between; align-items: center;
  }
  .metrics {
    display: grid; grid-template-columns: repeat(5, 1fr); gap: 6px;
    padding: 10px 14px; background: #151820; border-bottom: 1px solid var(--border); font-size: 12px;
  }
  .metrics div span { display: block; color: var(--muted); font-size: 10px; text-transform: uppercase; }
  .run-content { padding: 14px; font-size: 13px; }
  .expl-block { margin-bottom: 12px; }
  .expl-row {
    padding: 6px 8px; border-left: 3px solid var(--border); margin-bottom: 6px; background: rgba(255,255,255,0.02);
    border-radius: 0 6px 6px 0;
  }
  .expl-row.is-gold { border-left-color: var(--ok); background: rgba(34,197,94,0.05); }
  .full-comm { white-space: pre-wrap; border-top: 1px dashed var(--border); padding-top: 10px; }
  .review-bar {
    margin-top: 12px; padding-top: 10px; border-top: 1px solid var(--border);
    display: flex; flex-wrap: wrap; gap: 8px; align-items: center;
  }
  .rev-btn.active-ok { background: rgba(34,197,94,0.22); border-color: var(--ok); color: #86efac; }
  .rev-btn.active-warn { background: rgba(245,158,11,0.22); border-color: var(--warn); color: #fcd34d; }
  .rev-btn.active-bad { background: rgba(239,68,68,0.22); border-color: var(--bad); color: #fca5a5; }
  strong { color: #fff; }
</style>
</head>
<body>
<header>
  <h1>Lab de Qualidade de Comentários — Comparador de Modelos</h1>
  <div class="controls">
    <select id="suiteSelect"></select>
    <select id="catFilter">
      <option value="todas">Todas categorias</option>
      <option value="direta">Somente Diretas</option>
      <option value="complexa">Somente Complexas</option>
    </select>
    <select id="effortFilter">
      <option value="todos">Todos esforços</option>
      <option value="low">Só low</option>
      <option value="medium">Só medium</option>
      <option value="high">Só high</option>
      <option value="minimal">Só minimal</option>
    </select>
    <input id="searchBox" type="text" placeholder="Buscar código, tema ou texto..." />
  </div>
</header>

<main>
  <div class="runner-box">
    <strong>Nova Bateria Ao Vivo (sem gravar no banco):</strong>
    <label><input type="checkbox" id="mGpt5" checked /> gpt-5-mini</label>
    <label><input type="checkbox" id="mGpt41" /> gpt-4.1-mini</label>
    <select id="effortSel">
      <option value="minimal,low">gpt-5-mini: minimal + low (lado a lado)</option>
      <option value="minimal">gpt-5-mini: só minimal</option>
      <option value="low">gpt-5-mini: só low</option>
      <option value="medium">gpt-5-mini: só medium</option>
    </select>
    <select id="liveCat">
      <option value="todas">Diretas + Complexas</option>
      <option value="direta">Só Diretas</option>
      <option value="complexa">Só Complexas</option>
    </select>
    <input id="liveCount" type="number" min="1" max="10" value="3" style="width:72px" title="Qtd de questões" />
    <input id="liveOffset" type="number" min="0" value="40" style="width:82px" title="Offset" />
    <button id="runBtn" class="primary">Rodar Bateria</button>
    <span id="runStatus" style="font-size:12px;color:var(--muted)"></span>
  </div>

  <div id="summaryBar" class="summary-bar"></div>
  <div id="cardsContainer"></div>
</main>

<script>
let state = { suites: [], reviews: {} };

function esc(s) {
  return String(s || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}
function md(s) {
  return esc(s).replace(/\\*\\*([^*\\n]+)\\*\\*/g, '<strong>$1</strong>');
}

async function loadData() {
  const res = await fetch('/api/data');
  state = await res.json();
  const sel = document.getElementById('suiteSelect');
  const prevVal = sel.value;
  sel.innerHTML = state.suites.map(s => '<option value="' + esc(s.id) + '">' + esc(s.label) + '</option>').join('');
  if (prevVal && state.suites.some(s => s.id === prevVal)) sel.value = prevVal;
  render();
}

function renderSummary(items) {
  const byBucket = new Map();
  for (const q of items) {
    for (const r of q.runs) {
      const k = r.model + ' | ' + r.effort;
      if (!byBucket.has(k)) byBucket.set(k, { n: 0, inTok: 0, outTok: 0, reasTok: 0, cost: 0, ok: 0 });
      const b = byBucket.get(k);
      b.n++; b.inTok += r.inTok; b.outTok += r.outTok; b.reasTok += r.reasTok; b.cost += r.costUSD;
      if (r.qgOk) b.ok++;
    }
  }
  const bar = document.getElementById('summaryBar');
  bar.innerHTML = Array.from(byBucket.entries()).map(([k, b]) => {
    const per1k = (b.cost / b.n) * 1000;
    return '<div class="stat-card">' +
      '<div class="lbl">' + esc(k) + ' (' + b.n + ' exec.)</div>' +
      '<div class="val">$' + b.cost.toFixed(5) + ' <span style="font-size:12px;color:var(--muted)">(~$' + per1k.toFixed(2) + '/1k)</span></div>' +
      '<div class="sub">In: ' + Math.round(b.inTok/b.n) + '/q | Out: ' + Math.round(b.outTok/b.n) + '/q (reas: ' + Math.round(b.reasTok/b.n) + ') | QG: ' + b.ok + '/' + b.n + '</div>' +
    '</div>';
  }).join('');
}

async function saveReview(runId, status, note) {
  await fetch('/api/review', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ runId, status, note })
  });
  state.reviews[runId] = { status, note };
  render();
}

function render() {
  const suiteId = document.getElementById('suiteSelect').value;
  const cat = document.getElementById('catFilter').value;
  const effFilter = document.getElementById('effortFilter').value;
  const qTerm = document.getElementById('searchBox').value.trim().toLowerCase();
  const suite = state.suites.find(s => s.id === suiteId) || state.suites[0];
  if (!suite) return;

  const items = suite.items.filter(it => {
    if (cat !== 'todas' && it.category !== cat) return false;
    if (qTerm) {
      const hay = (it.code + ' ' + it.especialidade + ' ' + it.tema + ' ' + it.statement).toLowerCase();
      if (!hay.includes(qTerm)) return false;
    }
    return true;
  }).map(it => ({
    ...it,
    runs: effFilter === 'todos' ? it.runs : it.runs.filter(r => String(r.effort || '').toLowerCase() === effFilter)
  }));

  renderSummary(items);

  const renderRunCard = (it, r) => {
    const rev = state.reviews[r.runId] || {};
    const per1k = r.costUSD * 1000;
    const explHtml = (it.options || []).map(o => {
      const lt = String(o.letter).toUpperCase();
      const isGold = lt === String(it.correct_answer).toUpperCase();
      const txt = r.optionExplanations?.[lt] || '';
      return '<div class="expl-row ' + (isGold ? 'is-gold' : '') + '"><strong>' + esc(lt) + ':</strong> ' + md(txt) + '</div>';
    }).join('');

    return '<div class="run-col">' +
      '<div class="run-head">' +
        '<div><strong>' + esc(r.model) + '</strong> · <span class="badge">' + esc(r.effort) + '</span></div>' +
        '<div class="badges">' +
          '<span class="badge ' + (r.qgOk ? 'gold' : '') + '">' + (r.qgOk ? 'QG OK' : 'QG FALHA') + '</span>' +
          (r.ms ? '<span class="badge">' + (r.ms/1000).toFixed(1) + 's</span>' : '') +
        '</div>' +
      '</div>' +
      '<div class="metrics">' +
        '<div><span>Input</span>' + r.inTok + '</div>' +
        '<div><span>Output</span>' + r.outTok + '</div>' +
        '<div><span>Reasoning</span>' + r.reasTok + '</div>' +
        '<div><span>Custo</span>$' + r.costUSD.toFixed(6) + '</div>' +
        '<div><span>Proj. / 1k</span>~$' + per1k.toFixed(2) + '</div>' +
      '</div>' +
      '<div class="run-content">' +
        '<div class="expl-block">' + explHtml + '</div>' +
        '<div class="full-comm">' + md(r.fullCommentary) + '</div>' +
        '<div class="review-bar">' +
          '<button class="rev-btn ' + (rev.status==='ok'?'active-ok':'') + '" onclick="saveReview(\\'' + esc(r.runId) + '\\',\\'ok\\', document.getElementById(\\'note_' + esc(r.runId) + '\\').value)">Aprovar</button>' +
          '<button class="rev-btn ' + (rev.status==='warn'?'active-warn':'') + '" onclick="saveReview(\\'' + esc(r.runId) + '\\',\\'warn\\', document.getElementById(\\'note_' + esc(r.runId) + '\\').value)">Ressalva</button>' +
          '<button class="rev-btn ' + (rev.status==='bad'?'active-bad':'') + '" onclick="saveReview(\\'' + esc(r.runId) + '\\',\\'bad\\', document.getElementById(\\'note_' + esc(r.runId) + '\\').value)">Reprovar</button>' +
          '<input id="note_' + esc(r.runId) + '" type="text" placeholder="Observação..." value="' + esc(rev.note || '') + '" style="flex:1;min-width:140px" />' +
        '</div>' +
      '</div>' +
    '</div>';
  };

  const cont = document.getElementById('cardsContainer');
  cont.innerHTML = items.map(it => {
    const optsHtml = (it.options || []).map(o => {
      const isGold = String(o.letter).toUpperCase() === String(it.correct_answer).toUpperCase();
      return '<div class="opt-item ' + (isGold ? 'correct' : '') + '"><strong>' + esc(o.letter) + ')</strong> ' + esc(o.text) + (isGold ? ' <span class="badge gold">Gabarito</span>' : '') + '</div>';
    }).join('');

    // Agrupa por esforço para colocar as pipelines LADO A LADO dentro de cada esforço
    const effortOrder = ['minimal', 'low', 'medium', 'high'];
    const byEff = new Map();
    for (const r of it.runs) {
      const ek = String(r.effort || 'outro').toLowerCase();
      if (!byEff.has(ek)) byEff.set(ek, []);
      byEff.get(ek).push(r);
    }
    const sortedKeys = Array.from(byEff.keys()).sort((a, b) => {
      const ia = effortOrder.indexOf(a), ib = effortOrder.indexOf(b);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    });

    const groupsHtml = sortedKeys.map(ek => {
      const grp = byEff.get(ek);
      const cls = grp.length === 3 ? 'cols-3' : (grp.length === 2 ? 'cols-2' : '');
      const header = sortedKeys.length > 1 ? '<div class="effort-title">Esforço: ' + esc(ek) + ' — Comparação lado a lado (' + grp.length + ' pipelines/modelos)</div>' : '';
      return '<div class="effort-group">' + header + '<div class="runs-grid ' + cls + '">' + grp.map(r => renderRunCard(it, r)).join('') + '</div></div>';
    }).join('');

    return '<div class="q-card">' +
      '<div class="q-head">' +
        '<div class="badges">' +
          '<strong>' + esc(it.code) + '</strong>' +
          '<span class="badge ' + esc(it.category) + '">' + esc(it.category.toUpperCase()) + '</span>' +
          '<span class="badge">' + esc(it.institution) + (it.year ? ' (' + esc(it.year) + ')' : '') + '</span>' +
          '<span class="badge">' + esc(it.especialidade) + (it.tema ? ' · ' + esc(it.tema) : '') + '</span>' +
          (it.foco ? '<span class="badge">Foco: ' + esc(it.foco) + '</span>' : '') +
          (it.difficulty ? '<span class="badge">Dif: ' + esc(it.difficulty) + '</span>' : '') +
          '<span class="badge gold">Gabarito: ' + esc(it.correct_answer) + '</span>' +
        '</div>' +
      '</div>' +
      '<div class="q-body">' +
        '<div class="features-strip"><strong>Características detectadas (roteador):</strong> ' +
          esc((it.features?.reasons || []).join(' · ')) +
          ' | <strong>Classificação do roteador:</strong> <code>' + esc(it.features?.routerEffort || '-') + '</code>' +
        '</div>' +
        '<div class="stmt">' + esc(it.statement) + '</div>' +
        '<div class="opts-list">' + optsHtml + '</div>' +
        groupsHtml +
      '</div>' +
    '</div>';
  }).join('');
}

document.getElementById('suiteSelect').addEventListener('change', render);
document.getElementById('catFilter').addEventListener('change', render);
document.getElementById('effortFilter').addEventListener('change', render);
document.getElementById('searchBox').addEventListener('input', render);

document.getElementById('runBtn').addEventListener('click', async () => {
  const models = [];
  if (document.getElementById('mGpt5').checked) models.push('gpt-5-mini');
  if (document.getElementById('mGpt41').checked) models.push('gpt-4.1-mini');
  if (models.length === 0) return alert('Selecione pelo menos 1 modelo.');
  const efforts = document.getElementById('effortSel').value.split(',');
  const filterCategory = document.getElementById('liveCat').value;
  const count = parseInt(document.getElementById('liveCount').value, 10) || 3;
  const offset = parseInt(document.getElementById('liveOffset').value, 10) || 0;

  const btn = document.getElementById('runBtn');
  const st = document.getElementById('runStatus');
  btn.disabled = true;
  st.textContent = 'Gerando bateria de teste... aguarde.';
  try {
    const res = await fetch('/api/run-test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ models, efforts, count, filterCategory, offset })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Erro ao rodar teste');
    st.textContent = 'Concluído: ' + data.suite.label;
    await loadData();
    document.getElementById('suiteSelect').value = data.suite.id;
    render();
  } catch (e) {
    st.textContent = 'Erro: ' + e.message;
  } finally {
    btn.disabled = false;
  }
});

loadData();
</script>
</body>
</html>`;

const server = http.createServer(async (req, res) => {
  try {
    if (req.method === 'GET' && req.url === '/') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(HTML_PAGE);
      return;
    }

    if (req.method === 'GET' && req.url === '/api/data') {
      const suites = buildDataset();
      const reviews = loadJsonSafe(REVIEWS_PATH, {});
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ suites, reviews }));
      return;
    }

    if (req.method === 'POST' && (req.url === '/api/review' || req.url === '/api/run-test')) {
      let body = '';
      for await (const chunk of req) body += chunk;
      const payload = body ? JSON.parse(body) : {};

      if (req.url === '/api/review') {
        const reviews = loadJsonSafe(REVIEWS_PATH, {});
        reviews[payload.runId] = { status: payload.status, note: payload.note || '', updatedAt: new Date().toISOString() };
        fs.mkdirSync(path.dirname(REVIEWS_PATH), { recursive: true });
        fs.writeFileSync(REVIEWS_PATH, JSON.stringify(reviews, null, 2), 'utf8');
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true }));
        return;
      }

      if (req.url === '/api/run-test') {
        const suite = await runLiveComparison(payload);
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: true, suite }));
        return;
      }
    }

    res.writeHead(404);
    res.end('Not found');
  } catch (err) {
    res.writeHead(500, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: err.message }));
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`✅ Lab de Qualidade de Comentários ativo em http://localhost:${PORT}`);
});
