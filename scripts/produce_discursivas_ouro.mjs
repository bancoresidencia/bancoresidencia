#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createClient } from '@supabase/supabase-js';

function sanitizeText(text) {
  if (!text) return '';
  return String(text)
    .replace(/<\s*br\s*\/?\s*>/gi, '\n')
    .replace(/<\/\s*(?:p|div|li|tr|h[1-6]|blockquote)\s*>/gi, '\n')
    .replace(/<\/?(?:p|br|div|span|strong|b|i|em|u|ul|ol|li|h[1-6]|table|thead|tbody|tr|td|th|sup|sub|blockquote|hr|a|img)(?:\s[^>]*)?>/gi, '')
    .replace(/estrat[ée]gia\s*med/gi, 'Base Médica Teórica')
    .replace(/estrat[ée]gia\s*vestibulares/gi, 'Base Teórica')
    .replace(/medcurso/gi, 'Diretrizes Oficiais')
    .replace(/\bsanar\s*(med|flix|sa[úu]de|resid[êe]ncia)\b/gi, 'Consenso Clínico')
    .replace(/\bsanarmed\b|\bsanarflix\b/gi, 'Consenso Clínico')
    .replace(/medevo/gi, 'Banca de Residência')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

const env = {};
if (fs.existsSync('.env.local')) {
  for (const l of fs.readFileSync('.env.local', 'utf8').split('\n')) {
    const t = l.trim();
    if (!t || t.startsWith('#')) continue;
    const i = t.indexOf('=');
    if (i > 0) env[t.slice(0, i).trim()] = t.slice(i + 1).trim().replace(/^['"]|["']$/g, '');
  }
}

const supabase = createClient(
  env.NEXT_PUBLIC_SUPABASE_URL,
  env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false, autoRefreshToken: false } }
);

const AZURE_ENDPOINTS = [
  env.AZURE_OPENAI_ENDPOINT && env.AZURE_OPENAI_API_KEY
    ? {
        name: 'azure-1',
        base: env.AZURE_OPENAI_ENDPOINT.replace(/\/$/, ''),
        key: env.AZURE_OPENAI_API_KEY,
        dep: env.AZURE_OPENAI_DEPLOYMENT || 'gpt-4.1-mini'
      }
    : null,
  env.AZURE_OPENAI_ENDPOINT_2 && env.AZURE_OPENAI_API_KEY_2
    ? {
        name: 'azure-2',
        base: env.AZURE_OPENAI_ENDPOINT_2.replace(/\/$/, ''),
        key: env.AZURE_OPENAI_API_KEY_2,
        dep: env.AZURE_OPENAI_DEPLOYMENT || 'gpt-4.1-mini'
      }
    : null
].filter(Boolean);

if (AZURE_ENDPOINTS.length === 0) {
  console.error('❌ Nenhum endpoint Azure OpenAI configurado no .env.local.');
  process.exit(1);
}

const DRY_RUN = process.argv.includes('--dry-run');
const argLimit = process.argv.find((a) => a.startsWith('--limit='));
const LIMIT = argLimit ? parseInt(argLimit.split('=')[1], 10) : Infinity;
const argWorkers = process.argv.find((a) => a.startsWith('--workers='));
const CONCURRENCY = argWorkers ? parseInt(argWorkers.split('=')[1], 10) : 12;
const argTable = process.argv.find((a) => a.startsWith('--table='));
const ONLY_TABLE = argTable ? argTable.split('=')[1] : null;

const TARGET_TABLES = ONLY_TABLE
  ? [ONLY_TABLE]
  : ['questions_direto', 'questions_rplus', 'questions_revalida'];

const SYSTEM_PROMPT = `Você é um Professor Médico Sênior do Banco Residência (protocolo professor-questoes-medicas).
Produza comentários clínicos padrão-ouro para questões DISCURSIVAS/DISSERTATIVAS de Residência Médica, R+ e Revalida.

REFERÊNCIAS CLÍNICAS VIGENTES (2025/2026 — para fundamentação e Evolução de Diretrizes):
- Cirurgia/Trauma (CBC/ATLS 11ª ed.): XABCDE (hemorragia exsanguinante 1º); cristalóide restrito 1L + hemotransfusão maciça 1:1:1 + ác. tranexâmico ≤3h; restrição seletiva de coluna cervical; TCE alvo PAS >100-110mmHg; TNO esplênico/hepático se estável; Tokyo para colecistite/colangite; ERAS/ACERTO.
- Pediatria/Neonatologia (SBP 2026/PNI 2025): clampeamento ≥60s se boa vitalidade; estímulo tátil dorsal 15s com cordão intacto em prematuro; VPP 21% se ≥34s e 60% se <34s; MCE 3:1 se FC<60; PNI 2025 (HPV dose única 9-14a, Meningo ACWY aos 12m).
- Ginecologia/Obstetrícia (MS/INCA 2025-2026/FEBRASGO): rastreio CA colo uterino SUS 2025/2026 com DNA-HPV oncogênico primário (25-64a a cada 5 anos se negativo) substituindo citologia isolada; CA mama (50-69a bienal MS vs 40-74a anual SBM/FEBRASGO); DMG (TOTG 75g ≥92/180/153); pré-eclâmpsia (MgSO4); DPP vs PP; HPP (ocitocina + ác. tranexâmico).
- Clínica Médica (SBC DBHA 2025 / GOLD 2025 / GINA 2025 / KDIGO / SBD): DBHA 2025 (Normal <120/80, pré-hipertensão 120-139/80-89, HAS ≥140/90, meta geral <130/80); ICFEr (quádrupla terapia); Asma GINA 2025 (ICS-formoterol); DPOC GOLD 2025 (A/B/E); DRC (iSGLT2 + finerenona); sepse (ATB ≤1h + 30mL/kg + noradrenalina).
- Preventiva/SUS: Leis 8.080/90 e 8.142/90; Decreto 7.508/11; Starfield APS; prevenção quaternária; notificação imediata ≤24h vs semanal.

Regras inegociáveis:
- Zero saudações ("Olá", "Caro estudante", "Vamos analisar").
- Zero tags HTML (<p>, <br>, <b>, etc.) e zero ponto e vírgula (;).
- Negrito Markdown (**termo**) obrigatório nos pontos-chave clínicos de cada campo.
- Rigor científico absoluto baseado em diretrizes oficiais.
- Responda exclusivamente em JSON válido puro.`;

const hasBold = (s) => /\*\*[^*\n]{2,}\*\*/.test(String(s || ''));
const hasHtml = (s) =>
  /<\/?(?:p|br|div|span|strong|b|i|em|u|ul|ol|li|h[1-6]|table|thead|tbody|tr|td|th|sup|sub|blockquote|hr|a|img)(?:\s[^>]*)?>/i.test(
    String(s || '')
  );
const hasGreeting = (s) =>
  /^\s*(?:ol[aá]|car[oa]\s+estudante|prezad[oa]|bem[- ]vindo|vamos\s+analisar|oi[,!\s])/i.test(String(s || ''));

function sanitizePg(str) {
  if (!str) return '';
  return String(str)
    .replace(/\u0000/g, '')
    .replace(/\\u0000/g, '')
    .replace(/[\u0000-\u0008\u000B-\u000C\u000E-\u001F]/g, '');
}

function normalizeSemicolons(str) {
  return String(str || '').replace(/;\s*(\*\*)?([a-zà-úA-ZÀ-Ú0-9])/g, (_, bold = '', ch) => `. ${bold}${ch.toUpperCase()}`);
}

function cleanField(str) {
  return normalizeSemicolons(sanitizePg(sanitizeText(str || '')))
    .replace(/^Armadilha\s*:\s*/i, '')
    .replace(/\bn[ãa]o\s+informado\b/gi, 'não descrito no enunciado')
    .trim();
}

async function resolveImageDataUrls(images) {
  if (!Array.isArray(images) || images.length === 0) return [];
  const urls = [];
  for (const raw of images.slice(0, 3)) {
    if (typeof raw !== 'string' || !raw.trim()) continue;
    const img = raw.trim();
    try {
      if (img.startsWith('/')) {
        const localPath = path.join(process.cwd(), 'public', img.replace(/^\/+/, ''));
        if (fs.existsSync(localPath)) {
          const ext = path.extname(localPath).toLowerCase().replace('.', '') || 'webp';
          const mime = ext === 'jpg' ? 'jpeg' : ext;
          const b64 = fs.readFileSync(localPath).toString('base64');
          urls.push(`data:image/${mime};base64,${b64}`);
        }
      } else if (img.startsWith('http://') || img.startsWith('https://')) {
        const res = await fetch(img, { signal: AbortSignal.timeout(10000) });
        if (res.ok) {
          const ct = (res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
          if (ct.startsWith('image/')) {
            const buf = Buffer.from(await res.arrayBuffer());
            if (buf.byteLength > 256) {
              urls.push(`data:${ct};base64,${buf.toString('base64')}`);
            }
          }
        }
      }
    } catch {
      // ignora imagem inacessível
    }
  }
  return urls;
}

function buildPrompt(q) {
  const officialKey = (q.correct_answer || '').trim();
  const existingComm = (q.commentary || '').trim();
  const hasOfficialKey = Boolean(officialKey && !['DISSERTATIVA', 'DISCURSIVA', 'ANULADA'].includes(officialKey.toUpperCase()));
  const hasExistingComm = existingComm.length >= 40;

  let anchorBlock = '';
  if (hasOfficialKey) {
    anchorBlock = `🔒 GABARITO OFICIAL DA BANCA (ÂNCORA OBRIGATÓRIA — NÃO CONTRADIZER):
${officialKey}
${hasExistingComm ? `\nContexto prévio existente (aproveite o que for preciso e corrija/enriqueça para Padrão-Ouro):\n${existingComm}` : ''}`;
  } else if (hasExistingComm) {
    anchorBlock = `📌 PADRÃO DE RESPOSTA / COMENTÁRIO PRÉVIO EXISTENTE (PRESERVAR PONTOS CLÍNICOS CORRETOS):
${existingComm}
Nota: Esta questão não possui gabarito oficial isolado no banco. Organize/complete o padrão de resposta comentado item a item baseado nas diretrizes vigentes.`;
  } else {
    anchorBlock = `ℹ️ Esta questão discursiva não possui espelho oficial publicado pela banca no banco.
Elabore em "expectedAnswer" o Padrão de Resposta Comentado (Baseado em Diretrizes), respondendo objetivamente a cada comando do enunciado (ex: Item a, Item b ou diagnóstico + conduta), deixando explícito que é baseado nas diretrizes oficiais.`;
  }

  return `QUESTÃO DISCURSIVA PARA CURADORIA PADRÃO-OURO:
- Código: ${q.code || q.id}
- Instituição/Banca: ${q.institution || q.banca || 'Oficial'} (${q.year || 2024})
- Especialidade / Tema: ${q.especialidade || 'Medicina'} | ${q.tema || 'Geral'}

Enunciado:
${q.statement}

${anchorBlock}

RETORNE JSON PURO NO SCHEMA EXATO:
{
  "expectedAnswer": "${hasOfficialKey ? '' : 'Padrão de resposta objetivo item a item com termos-chave em **negrito** (obrigatório quando não há gabarito oficial)'}",
  "finalCommentary": "Síntese clínica direta (180 a 650 caracteres) conectando fisiopatologia/achados à conduta prioritária, com termos essenciais em **negrito** e sem saudações.",
  "mainErrorReason": "Principal armadilha cognitiva ou erro clássico que leva o candidato a perder pontos na discursiva (ex: omitir dose/via, confundir critérios), com ponto crítico em **negrito**.",
  "takeHomeMessage": "1 a 2 frases curtas, densas e memoráveis com o conceito central em **negrito**.",
  "guidelineEvolution": "Preencha APENAS se houve atualização relevante de diretriz entre ${q.year || 'o ano da prova'} e 2025/2026 (indicando conduta à época vs atual). Caso contrário, string vazia \"\".",
  "references": ["Diretriz/Consenso Oficial 1 (Sociedade/Ano)", "Tratado ou PCDT de Referência 2"]
}`;
}

function validateAndFormat(q, rawText) {
  let clean = String(rawText || '')
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  const fb = clean.indexOf('{');
  const lb = clean.lastIndexOf('}');
  if (fb !== -1 && lb > fb) clean = clean.slice(fb, lb + 1);
  const parsed = JSON.parse(clean);

  const officialKey = (q.correct_answer || '').trim();
  const hasOfficialKey = Boolean(officialKey && !['DISSERTATIVA', 'DISCURSIVA', 'ANULADA'].includes(officialKey.toUpperCase()));

  const expectedAnswer = cleanField(parsed.expectedAnswer || '');
  const finalCommentary = cleanField(parsed.finalCommentary || '');
  const mainErrorReason = cleanField(parsed.mainErrorReason || '');
  const takeHomeMessage = cleanField(parsed.takeHomeMessage || '');
  const guidelineEvolution = cleanField(parsed.guidelineEvolution || '');
  const refs = Array.isArray(parsed.references)
    ? parsed.references.map((r) => cleanField(r)).filter((r) => r.length >= 6 && !/em atualiza[çc][ãa]o/i.test(r))
    : [];

  if (!hasOfficialKey && expectedAnswer.length < 25) return { ok: false, reason: `expectedAnswer curto (${expectedAnswer.length})` };
  if (finalCommentary.length < 110 || !hasBold(finalCommentary) || hasHtml(finalCommentary) || hasGreeting(finalCommentary)) {
    return { ok: false, reason: `finalCommentary inválido (len=${finalCommentary.length}, bold=${hasBold(finalCommentary)}, html=${hasHtml(finalCommentary)}, greet=${hasGreeting(finalCommentary)})` };
  }
  if (mainErrorReason.length < 20 || !hasBold(mainErrorReason) || hasHtml(mainErrorReason)) {
    return { ok: false, reason: `mainErrorReason inválido (len=${mainErrorReason.length}, bold=${hasBold(mainErrorReason)})` };
  }
  if (takeHomeMessage.length < 20 || !hasBold(takeHomeMessage) || hasHtml(takeHomeMessage)) {
    return { ok: false, reason: `takeHomeMessage inválido (len=${takeHomeMessage.length}, bold=${hasBold(takeHomeMessage)})` };
  }
  if (refs.length === 0) return { ok: false, reason: 'references vazio (inclua ao menos 1 diretriz ou tratado oficial real)' };

  const blocks = [];
  if (!hasOfficialKey && expectedAnswer) {
    blocks.push(`Padrão de Resposta Comentado (Baseado em Diretrizes):\n${expectedAnswer}`);
  }
  blocks.push(finalCommentary);
  blocks.push(`Principal Motivo de Erro:\n${mainErrorReason}`);
  blocks.push(`Take-Home Message:\n${takeHomeMessage}`);
  if (guidelineEvolution) {
    blocks.push(`Evolução de Diretrizes:\n${guidelineEvolution}`);
  }
  blocks.push(`Referências:\n${refs.map((r) => `• ${r}`).join('\n')}`);

  const fullCommentary = blocks.join('\n\n');
  if (fullCommentary.length < 160 || hasHtml(fullCommentary)) return { ok: false, reason: `fullCommentary inválido (len=${fullCommentary.length})` };
  return { ok: true, commentary: fullCommentary };
}

let endpointIdx = 0;
async function callGroqFallback(q, prompt) {
  const groqKey = env.GROQ_API_KEY;
  if (!groqKey) return null;
  for (const model of ['openai/gpt-oss-120b', 'llama-3.3-70b-versatile']) {
    try {
      const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${groqKey}` },
        body: JSON.stringify({
          model,
          messages: [
            { role: 'system', content: SYSTEM_PROMPT },
            { role: 'user', content: `${prompt}\n\nATENÇÃO: Garanta **negrito** em termos-chave de TODOS os campos.` }
          ],
          response_format: { type: 'json_object' },
          temperature: 0.15,
          max_tokens: 2200
        }),
        signal: AbortSignal.timeout(45000)
      });
      if (!res.ok) continue;
      const data = await res.json();
      const rawContent = data.choices?.[0]?.message?.content;
      const result = validateAndFormat(q, rawContent);
      if (result.ok) {
        return { commentary: result.commentary, usage: data.usage, provider: `groq(${model})` };
      }
    } catch {
      // try next model
    }
  }
  return null;
}

async function callAzure(q, prompt, imageDataUrls) {
  let activeImages = imageDataUrls;
  let lastReason = '';
  for (let att = 1; att <= 5; att++) {
    const ep = AZURE_ENDPOINTS[(endpointIdx++) % AZURE_ENDPOINTS.length];
    const promptWithHint = lastReason
      ? `${prompt}\n\nCORREÇÃO OBRIGATÓRIA (${lastReason}): inclua **negrito** em termos-chave de finalCommentary, mainErrorReason, takeHomeMessage e preencha expectedAnswer completo (se sem gabarito oficial).`
      : prompt;
    const userContent =
      activeImages.length > 0
        ? [{ type: 'text', text: promptWithHint }, ...activeImages.map((url) => ({ type: 'image_url', image_url: { url } }))]
        : promptWithHint;
    try {
      const res = await fetch(`${ep.base}/openai/deployments/${ep.dep}/chat/completions?api-version=2025-01-01-preview`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'api-key': ep.key },
        body: JSON.stringify({
          messages: [
            { role: 'system', content: SYSTEM_PROMPT },
            { role: 'user', content: userContent }
          ],
          response_format: { type: 'json_object' },
          temperature: 0.15,
          max_tokens: 2200
        }),
        signal: AbortSignal.timeout(45000)
      });

      if (res.status === 429) {
        await new Promise((r) => setTimeout(r, 2000 * att));
        continue;
      }
      if (res.status === 400) {
        const errTxt = await res.text();
        if (activeImages.length > 0) {
          activeImages = [];
          continue;
        }
        const groqRes = await callGroqFallback(q, prompt);
        if (groqRes) return groqRes;
        if (att === 5) throw new Error(`${ep.name} HTTP 400: ${errTxt.slice(0, 150)}`);
        continue;
      }
      if (!res.ok) {
        const errTxt = await res.text();
        if (att === 5) throw new Error(`${ep.name} HTTP ${res.status}: ${errTxt.slice(0, 150)}`);
        await new Promise((r) => setTimeout(r, 1200 * att));
        continue;
      }
      const data = await res.json();
      const rawContent = data.choices?.[0]?.message?.content;
      const result = validateAndFormat(q, rawContent);
      if (result.ok) {
        return { commentary: result.commentary, usage: data.usage, provider: ep.name };
      }
      lastReason = result.reason;
      if (att === 5) {
        const groqRes = await callGroqFallback(q, prompt);
        if (groqRes) return groqRes;
        throw new Error(`Falha de validação estrutural: ${lastReason}`);
      }
    } catch (e) {
      if (att === 5) {
        const groqRes = await callGroqFallback(q, prompt);
        if (groqRes) return groqRes;
        throw e;
      }
      await new Promise((r) => setTimeout(r, 1200 * att));
    }
  }
  throw new Error('Max retries exceeded');
}

async function fetchPendingDiscursives() {
  const all = [];
  for (const table of TARGET_TABLES) {
    const { data, error } = await supabase
      .from(table)
      .select('id, code, institution, banca, year, especialidade, tema, type, correct_answer, commentary, commentary_tier, is_anulada, has_gabarito, statement, images')
      .in('type', ['Dissertativa', 'Discursiva'])
      .limit(2000);
    if (error) throw new Error(`${table}: ${error.message}`);

    for (const r of data || []) {
      const ca = (r.correct_answer || '').trim();
      const isAnul = Boolean(r.is_anulada || ca.toUpperCase() === 'ANULADA');
      if (r.commentary_tier === 'padrao_ouro' || isAnul) continue;
      if ((r.statement || '').trim().length < 20) continue;
      all.push({ ...r, _table: table });
    }
  }
  // Prioriza questões com gabarito oficial da banca primeiro
  all.sort((a, b) => {
    const aHas = (a.correct_answer || '').trim().length > 0 ? 1 : 0;
    const bHas = (b.correct_answer || '').trim().length > 0 ? 1 : 0;
    return bHas - aHas || (b.year || 0) - (a.year || 0);
  });
  return Number.isFinite(LIMIT) ? all.slice(0, LIMIT) : all;
}

async function main() {
  const pending = await fetchPendingDiscursives();
  console.log('================================================================================');
  console.log(`🩺 ESTEIRA PADRÃO-OURO DISCURSIVAS (professor-questoes-medicas)`);
  console.log(`- Endpoints Azure ativos: ${AZURE_ENDPOINTS.map((e) => `${e.name}(${e.dep})`).join(', ')}`);
  console.log(`- Pendentes selecionadas: ${pending.length} | Concorrência: ${CONCURRENCY} | Dry-run: ${DRY_RUN}`);
  console.log('================================================================================\n');

  if (pending.length === 0) {
    console.log('✅ Nenhuma discursiva pendente!');
    return;
  }

  let db = null;
  let updSqlite = null;
  if (!DRY_RUN && fs.existsSync('data/supabase_tables/supabase_tables.db')) {
    db = new DatabaseSync('data/supabase_tables/supabase_tables.db');
    db.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 10000;');
    updSqlite = db.prepare(`
      UPDATE questions_curated_staging
      SET commentary = ?, commentary_tier = ?
      WHERE id IN (
        SELECT ssot_id FROM ssot_id_mapping WHERE clean_id = ?
        UNION SELECT ?
      )
    `);
  }

  let idx = 0;
  let ok = 0;
  let ouroConfirmed = 0;
  let fail = 0;
  let totalInTok = 0;
  let totalOutTok = 0;
  const t0 = Date.now();

  async function worker() {
    while (true) {
      const i = idx++;
      if (i >= pending.length) return;
      const q = pending[i];
      try {
        const imgs = await resolveImageDataUrls(q.images);
        const prompt = buildPrompt(q);
        const { commentary, usage } = await callAzure(q, prompt, imgs);
        totalInTok += usage?.prompt_tokens || 0;
        totalOutTok += usage?.completion_tokens || 0;

        if (DRY_RUN) {
          ok++;
          console.log(`\n--- [DRY-RUN ${ok}/${pending.length}] ${q._table} | ${q.code} | CA="${(q.correct_answer || '').slice(0, 60)}" | imgs=${imgs.length} ---`);
          console.log(commentary);
        } else {
          const { data: saved, error: upErr } = await supabase
            .from(q._table)
            .update({ commentary, has_gabarito: true })
            .eq('id', q.id)
            .select('id, commentary_tier');
          if (upErr || !saved || saved.length === 0) {
            throw new Error(`Supabase update error: ${upErr?.message || '0 rows'}`);
          }
          const savedTier = saved[0].commentary_tier;
          if (savedTier === 'padrao_ouro') ouroConfirmed++;
          if (updSqlite) {
            updSqlite.run(commentary, savedTier, q.id, q.id);
          }
          ok++;
          if (ok % 25 === 0 || ok === pending.length) {
            const elapsed = ((Date.now() - t0) / 1000).toFixed(1);
            const rate = (ok / Math.max(1, (Date.now() - t0) / 1000)).toFixed(2);
            console.log(`  [${elapsed}s] ${ok}/${pending.length} OK | Ouro confirmado: ${ouroConfirmed} | Erros: ${fail} | ${rate} q/s`);
          }
        }
      } catch (err) {
        fail++;
        console.error(`❌ [${q._table}] ${q.code || q.id}: ${err.message}`);
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, pending.length) }, worker));
  if (db) db.close();

  const elapsedSec = ((Date.now() - t0) / 1000).toFixed(1);
  console.log('\n================================================================================');
  console.log(`✅ CONCLUÍDO em ${elapsedSec}s | Sucesso: ${ok}/${pending.length} | Ouro confirmado: ${ouroConfirmed} | Falhas: ${fail}`);
  console.log(`📊 Tokens: prompt=${totalInTok.toLocaleString('pt-BR')} | completion=${totalOutTok.toLocaleString('pt-BR')}`);
  console.log('================================================================================');
}

main().catch((err) => {
  console.error('Erro fatal:', err);
  process.exit(1);
});
