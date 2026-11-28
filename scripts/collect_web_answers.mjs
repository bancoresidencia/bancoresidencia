#!/usr/bin/env node
/**
 * Coletor organizado de gabaritos na web para questões de múltipla escolha
 * nas filas `aprovada` e `para_correcao` da triagem de imagens.
 *
 * Regras:
 * - Valida correspondência por enunciado + alternativas antes de aceitar o gabarito.
 * - Extrai o texto da alternativa correta na web e faz match semântico contra as
 *   alternativas locais (nunca confia apenas na letra isolada).
 * - Com `--apply-supabase`, homologa automaticamente no Supabase apenas gabaritos
 *   faltantes (ou idênticos) com match de alternativa confirmado; divergências são
 *   registradas no manifesto para revisão humana.
 */
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { chromium } from 'playwright';
import {
  normalizeText,
  firstNWords,
  extractTargetedKeywords,
  scorePageMatch,
  searchBing,
  extractCorrectAnswerFromPage
} from './web_rescue_engine.mjs';

const DB_PATH = path.resolve('data/supabase_tables/supabase_tables.db');
const OUT_MANIFEST = path.resolve('data/images_para_correcao/web_answers_collected.json');

function loadEnvLocal() {
  const envPath = path.resolve('.env.local');
  const env = {};
  if (!fs.existsSync(envPath)) return env;
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.+)\s*$/);
    if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, '').trim();
  }
  return env;
}

function loadManifest() {
  try {
    if (fs.existsSync(OUT_MANIFEST)) return JSON.parse(fs.readFileSync(OUT_MANIFEST, 'utf8'));
  } catch {}
  return { items: {}, updated_at: new Date().toISOString() };
}

function saveManifest(data) {
  data.updated_at = new Date().toISOString();
  fs.mkdirSync(path.dirname(OUT_MANIFEST), { recursive: true });
  fs.writeFileSync(OUT_MANIFEST, JSON.stringify(data, null, 2), 'utf8');
}

function parseArgs() {
  const args = process.argv.slice(2);
  const getArg = (prefix, def = null) => {
    const hit = args.find(a => a.startsWith(prefix));
    return hit ? hit.slice(prefix.length) : def;
  };
  const statuses = (getArg('--status=', 'aprovada,para_correcao') || 'aprovada,para_correcao')
    .split(',').map(s => s.trim()).filter(Boolean);
  const limit = args.includes('--all') ? 99999 : parseInt(getArg('--limit=', '20'), 10);
  const wordCount = parseInt(getArg('--word-count=', '25'), 10);
  const urlsFile = getArg('--urls-file=', null);
  const onlyMissing = !args.includes('--all-answers');
  const force = args.includes('--force');
  const dryRun = args.includes('--dry-run');
  const applySupabase = args.includes('--apply-supabase');
  return { statuses, limit, wordCount, urlsFile, onlyMissing, force, dryRun, applySupabase };
}

async function patchSupabaseAnswer(env, sourceTable, questionId, letter) {
  const url = env.NEXT_PUBLIC_SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SECRET_KEY
    || env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('Credenciais Supabase ausentes em .env.local');

  const tables = sourceTable === 'questions' ? ['questions'] : [sourceTable, 'questions'];
  for (const tbl of tables) {
    const resp = await fetch(`${url}/rest/v1/${tbl}?id=eq.${encodeURIComponent(questionId)}`, {
      method: 'PATCH',
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/json',
        Prefer: 'return=minimal'
      },
      body: JSON.stringify({ correct_answer: letter })
    });
    if (!resp.ok && tbl === sourceTable) {
      const errTxt = await resp.text().catch(() => '');
      throw new Error(`Supabase PATCH ${tbl} (${resp.status}): ${errTxt.slice(0, 120)}`);
    }
  }
}

async function main() {
  const opts = parseArgs();
  const env = loadEnvLocal();
  const preloadedUrls = opts.urlsFile && fs.existsSync(opts.urlsFile)
    ? JSON.parse(fs.readFileSync(opts.urlsFile, 'utf8'))
    : null;

  const db = new DatabaseSync(DB_PATH);
  db.exec('PRAGMA busy_timeout = 5000;');
  const placeholders = opts.statuses.map(() => '?').join(',');
  const rows = db.prepare(`
    SELECT i.status, q.source_table, q.question_id, q.code, q.institution, q.year, q.statement, q.options, q.correct_answer
    FROM image_triage_items i
    JOIN image_triage_questions q ON q.source_table = i.source_table AND q.question_id = i.question_id
    WHERE i.status IN (${placeholders})
      AND q.options IS NOT NULL AND length(q.options) > 5
      AND (i.source_table != 'questions' OR NOT EXISTS (
        SELECT 1 FROM image_triage_items m WHERE m.question_id = i.question_id AND m.source_table != 'questions'
      ))
    ORDER BY q.year DESC NULLS LAST, q.code ASC
  `).all(...opts.statuses);

  const manifest = loadManifest();
  const targets = rows.filter(r => {
    if (preloadedUrls && !preloadedUrls[r.code]) return false;
    let parsedOpts = [];
    try { parsedOpts = JSON.parse(r.options || '[]'); } catch {}
    if (!Array.isArray(parsedOpts) || parsedOpts.length < 2) return false;
    if (opts.onlyMissing && r.correct_answer && String(r.correct_answer).trim() !== '') return false;
    const key = `${r.source_table}__${r.question_id}`;
    if (!opts.force && manifest.items[key]?.web_answer_matched_letter) return false;
    return true;
  }).slice(0, opts.limit);

  console.log(`🎯 [Coletor de Gabaritos ${opts.wordCount}w] Status: ${opts.statuses.join(',')} | Alvos: ${targets.length} (de ${rows.length} múltipla escolha)`);
  if (opts.dryRun) {
    for (const t of targets.slice(0, 10)) {
      console.log(`  • [${t.status}] ${t.code} | local=${t.correct_answer || '(vazio)'} | "${firstNWords(t.statement, 16)}..."`);
    }
    db.close();
    return;
  }
  if (targets.length === 0) {
    db.close();
    return;
  }

  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const context = await browser.newContext({
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    viewport: { width: 1366, height: 900 }
  });
  const page = await context.newPage();

  let collected = 0;
  let homologated = 0;
  let divergences = 0;

  try {
    for (const row of targets) {
      const key = `${row.source_table}__${row.question_id}`;
      const options = JSON.parse(row.options || '[]');
      const snippet = firstNWords(row.statement, opts.wordCount);
      console.log(`\n📌 [${row.code}] (${row.status}) "${snippet.slice(0, 80)}..."`);

      let links = preloadedUrls && Array.isArray(preloadedUrls[row.code]) ? [...preloadedUrls[row.code]] : [];
      if (links.length === 0) {
        const kw = extractTargetedKeywords(row.statement, opts.wordCount);
        const searchRes = await searchBing(page, `${kw} ${row.institution || ''} ${row.year || ''} questao`.trim());
        if (searchRes.blocked) {
          console.log('  ⚠️ Busca bloqueada por verificação anti-bot. Interrompendo.');
          break;
        }
        links = searchRes.links;
      }

      let foundEntry = null;
      for (const link of links) {
        try {
          await page.goto(link, { waitUntil: 'domcontentloaded', timeout: 15000 });
          await page.waitForTimeout(2200);
          const pageText = await page.evaluate(() => document.body?.innerText || '');
          const score = scorePageMatch(pageText, row.statement, options, opts.wordCount);
          console.log(`   • ${link.slice(0, 65)} -> stmt=${score.stmtRatio}, opts=${score.matchedOptions}/${score.totalTextOptions}`);
          if (!score.ok) continue;

          const ansInfo = await extractCorrectAnswerFromPage(page, options);
          if (!ansInfo.web_answer_text && !ansInfo.matched_letter) {
            console.log('     ⚠️ Questão bateu, mas gabarito não encontrado na página.');
            continue;
          }

          const localLetter = row.correct_answer ? String(row.correct_answer).trim().toUpperCase() : null;
          const localOpt = localLetter ? options.find(o => String(o.letter || '').trim().toUpperCase() === localLetter) : null;
          const matchesLocal = (localLetter && ansInfo.matched_letter) ? (localLetter === ansInfo.matched_letter) : null;

          let didHomologate = false;
          if (opts.applySupabase && ansInfo.matched_letter && (!localLetter || matchesLocal === true)) {
            await patchSupabaseAnswer(env, row.source_table, row.question_id, ansInfo.matched_letter);
            db.prepare('UPDATE image_triage_questions SET correct_answer = ? WHERE source_table = ? AND question_id = ?')
              .run(ansInfo.matched_letter, row.source_table, row.question_id);
            didHomologate = true;
            homologated++;
          } else if (matchesLocal === false) {
            divergences++;
          }

          foundEntry = {
            source_table: row.source_table,
            question_id: row.question_id,
            code: row.code,
            status: row.status,
            page_url: page.url(),
            stmt_ratio: score.stmtRatio,
            matched_options: score.matchedOptions,
            total_text_options: score.totalTextOptions,
            local_correct_letter: localLetter,
            local_correct_text: localOpt?.text || null,
            web_answer_text: ansInfo.web_answer_text,
            web_answer_matched_letter: ansInfo.matched_letter,
            web_answer_matches_local: matchesLocal,
            homologated_to_supabase: didHomologate,
            collected_at: new Date().toISOString()
          };
          manifest.items[key] = foundEntry;
          saveManifest(manifest);
          collected++;
          console.log(`   ✅ GABARITO: ${ansInfo.matched_letter || '?'} | "${(ansInfo.web_answer_text || '').slice(0, 80)}"${didHomologate ? ' [HOMOLOGADO SUPABASE]' : ''}${matchesLocal === false ? ' [⚠️ DIVERGÊNCIA]' : ''}`);
          break;
        } catch (err) {
          console.log(`   ⚠️ Erro ao abrir ${link.slice(0, 60)}: ${err.message.split('\n')[0]}`);
        }
      }
    }
  } finally {
    await browser.close();
    db.close();
  }

  console.log(`\n🏁 Concluído: ${collected}/${targets.length} gabaritos coletados | Homologados no Supabase: ${homologated} | Divergências: ${divergences}`);
}

main().catch(err => { console.error(err); process.exit(1); });
