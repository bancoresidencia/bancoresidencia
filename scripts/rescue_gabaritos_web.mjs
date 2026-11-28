#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createClient } from '@supabase/supabase-js';
import { chromium } from 'playwright';
import {
  cleanSnippet,
  findCandidateUrls,
  inspectPageForGabarito,
  scorePageMatch
} from './rescue_gabaritos_engine.mjs';

const env = {};
if (fs.existsSync('.env.local')) {
  for (const line of fs.readFileSync('.env.local', 'utf8').split('\n')) {
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    const i = t.indexOf('=');
    if (i > 0) env[t.slice(0, i).trim()] = t.slice(i + 1).trim().replace(/^['"]|['"]$/g, '');
  }
}

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SECRET_KEY || env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_SERVICE_ROLE_KEY;
const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false }
});

const OUT_DIR = path.resolve('data/gabaritos_rescue');
const MANIFEST_PATH = path.join(OUT_DIR, 'web_gabaritos_candidates.json');
const STATE_PATH = path.resolve('data/backups/rescue_gabaritos_web_state.json');
const DB_PATH = path.resolve('data/supabase_tables/supabase_tables.db');

fs.mkdirSync(OUT_DIR, { recursive: true });
fs.mkdirSync(path.dirname(STATE_PATH), { recursive: true });

const argLimit = process.argv.find(a => a.startsWith('--limit='));
const LIMIT = argLimit ? parseInt(argLimit.split('=')[1], 10) : 20;
const argInterval = process.argv.find(a => a.startsWith('--interval-min='));
const INTERVAL_MIN = argInterval ? parseFloat(argInterval.split('=')[1]) : 2;
const argTier = process.argv.find(a => a.startsWith('--tier='));
const TIER_FILTER = argTier ? argTier.split('=')[1] : 'prioritize_parcial';
const APPLY_MODE = process.argv.includes('--apply');
const LOOP_MODE = process.argv.includes('--loop');
const RETRY_NOT_FOUND = process.argv.includes('--retry-not-found');
const VERBOSE = process.argv.includes('--verbose');

function loadManifest() {
  try {
    if (fs.existsSync(MANIFEST_PATH)) return JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
  } catch { }
  return { items: {}, updated_at: new Date().toISOString() };
}

function saveManifest(data) {
  data.updated_at = new Date().toISOString();
  fs.writeFileSync(MANIFEST_PATH, JSON.stringify(data, null, 2), 'utf8');
}

function loadState() {
  try {
    if (fs.existsSync(STATE_PATH)) return JSON.parse(fs.readFileSync(STATE_PATH, 'utf8'));
  } catch { }
  return { cycles: 0, totalProcessed: 0, totalFound: 0, totalApplied: 0, totalConflicts: 0 };
}

function saveState(state) {
  state.updatedAt = new Date().toISOString();
  fs.writeFileSync(STATE_PATH, JSON.stringify(state, null, 2), 'utf8');
}

async function fetchMissingGabaritoTargets(manifest, limit) {
  const collected = [];
  const tiersOrder = TIER_FILTER === 'comentada_parcial'
    ? ['comentada_parcial']
    : ['comentada_parcial', 'nao_comentada'];

  for (const tier of tiersOrder) {
    if (collected.length >= limit) break;
    let lastId = '';
    while (collected.length < limit) {
      const { data, error } = await supabase
        .from('questions_direto')
        .select('id,code,institution,banca,year,especialidade,tema,type,is_anulada,has_gabarito,correct_answer,commentary_tier,statement,options,commentary')
        .eq('has_gabarito', false)
        .eq('is_anulada', false)
        .eq('commentary_tier', tier)
        .gt('id', lastId)
        .order('id', { ascending: true })
        .limit(200);

      if (error || !data || data.length === 0) break;
      lastId = data[data.length - 1].id;

      for (const r of data) {
        if (/(discurs|dissert|aberta)/i.test(String(r.type || ''))) continue;
        if (!Array.isArray(r.options) || r.options.length < 2) continue;
        const prev = manifest.items[r.id];
        if (prev && prev.status === 'found') continue;
        if (prev && prev.status === 'not_found' && !RETRY_NOT_FOUND) continue;
        collected.push(r);
        if (collected.length >= limit) break;
      }
      if (data.length < 200) break;
    }
  }

  return collected.sort((a, b) => (b.year || 0) - (a.year || 0));
}

async function applyToDatabases(q, candidate, sqliteUpd) {
  const isAnulada = candidate.matched_letter === 'ANULADA';
  const { error } = await supabase
    .from('questions_direto')
    .update({
      correct_answer: candidate.matched_letter,
      has_gabarito: true,
      is_anulada: isAnulada
    })
    .eq('id', q.id);

  if (error) throw new Error(`Supabase error: ${error.message}`);

  if (sqliteUpd) {
    try {
      sqliteUpd.run(candidate.matched_letter, isAnulada ? 1 : 0, q.id);
    } catch { }
  }
}

async function runBatch(cycleNum, sqliteUpd, state) {
  const manifest = loadManifest();
  const targets = await fetchMissingGabaritoTargets(manifest, LIMIT);
  if (targets.length === 0) {
    console.log('✅ Nenhuma questão pendente elegível encontrada para esta fila.');
    return false;
  }

  console.log(`\n🔎 [Ciclo #${cycleNum}] Buscando gabaritos homologados para ${targets.length} questões (apply=${APPLY_MODE})...`);

  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const context = await browser.newContext({
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    viewport: { width: 1366, height: 900 }
  });
  const page = await context.newPage();

  let foundInCycle = 0;
  let appliedInCycle = 0;
  let conflictInCycle = 0;

  try {
    for (let i = 0; i < targets.length; i++) {
      const q = targets[i];
      const options = Array.isArray(q.options) ? q.options : [];
      console.log(`\n[${i + 1}/${targets.length}] ${q.code} (${q.banca || q.institution || '?'} ${q.year || ''}) [${q.commentary_tier}]`);
      console.log(`   "${cleanSnippet(q.statement, 16)}..."`);

      const links = await findCandidateUrls(page, q);
      if (links.length === 0) {
        console.log('   ⚠️ Nenhuma URL candidata retornada na busca.');
        manifest.items[q.id] = { id: q.id, code: q.code, status: 'not_found', checked_at: new Date().toISOString() };
        saveManifest(manifest);
        state.totalProcessed++;
        continue;
      }

      let matched = null;
      for (const link of links) {
        try {
          await page.goto(link, { waitUntil: 'domcontentloaded', timeout: 15000 });
          await page.waitForTimeout(1800);
          const pageText = await page.evaluate(() => document.body?.innerText || '');
          const matchScore = scorePageMatch(pageText, q.statement, options);
          if (VERBOSE) console.log(`     • ${link.slice(0, 80)} -> ok=${matchScore.ok} stmt=${matchScore.stmtRatio} opts=${matchScore.matchedOptions}/${matchScore.totalTextOptions}`);
          if (!matchScore.ok) continue;

          const ans = await inspectPageForGabarito(page, q, options, matchScore);
          if (VERBOSE) console.log(`       ↳ extract:`, ans ? `${ans.matched_letter} (${ans.extraction_method}, ${ans.confidence_tier})` : 'null');
          if (!ans) continue;

          matched = {
            id: q.id,
            code: q.code,
            banca: q.banca || q.institution || null,
            year: q.year || null,
            commentary_tier: q.commentary_tier,
            status: 'found',
            page_url: link,
            stmt_ratio: matchScore.stmtRatio,
            matched_options: matchScore.matchedOptions,
            total_text_options: matchScore.totalTextOptions,
            positional_aligned: matchScore.positionalAligned,
            ...ans,
            applied: false,
            rescued_at: new Date().toISOString()
          };
          break;
        } catch {
          // tenta próximo link candidato
        }
      }

      if (!matched) {
        console.log(`   ❌ ${links.length} links verificados, sem match+gabarito seguro.`);
        manifest.items[q.id] = { id: q.id, code: q.code, status: 'not_found', links_checked: links.length, checked_at: new Date().toISOString() };
        saveManifest(manifest);
        state.totalProcessed++;
        continue;
      }

      foundInCycle++;
      state.totalFound++;

      if (matched.conflict_with_commentary) {
        conflictInCycle++;
        state.totalConflicts++;
        console.log(`   ⚠️ CONFLITO COM COMENTÁRIO EXISTENTE: Web=${matched.matched_letter} (${matched.extraction_method}) -> bloqueado para revisão.`);
      } else if (APPLY_MODE && matched.confidence_tier === 'ALTISSIMA_CONFIANCA') {
        await applyToDatabases(q, matched, sqliteUpd);
        matched.applied = true;
        matched.applied_at = new Date().toISOString();
        appliedInCycle++;
        state.totalApplied++;
        console.log(`   ✅ HOMOLOGADO & APLICADO: Gabarito=${matched.matched_letter} | sim=${matched.text_similarity ?? '-'} | via=${matched.extraction_method} | ${matched.page_url}`);
      } else {
        console.log(`   🟡 CANDIDATO SALVO (${matched.confidence_tier}): Gabarito=${matched.matched_letter} | sim=${matched.text_similarity ?? '-'} | via=${matched.extraction_method} | ${matched.page_url}`);
      }

      manifest.items[q.id] = matched;
      saveManifest(manifest);
      state.totalProcessed++;
    }
  } finally {
    await browser.close();
  }

  state.cycles++;
  state.lastCycle = {
    cycleNum,
    batchSize: targets.length,
    found: foundInCycle,
    applied: appliedInCycle,
    conflicts: conflictInCycle
  };
  saveState(state);
  console.log(`\n📊 Ciclo #${cycleNum} concluído: encontrados=${foundInCycle}/${targets.length} | aplicados=${appliedInCycle} | conflitos=${conflictInCycle}`);
  return true;
}

async function syncPendingManifestApplications(sqliteUpd, state) {
  if (!APPLY_MODE) return;
  const manifest = loadManifest();
  let appliedPre = 0;
  for (const [id, item] of Object.entries(manifest.items || {})) {
    if (
      item &&
      item.status === 'found' &&
      !item.applied &&
      item.confidence_tier === 'ALTISSIMA_CONFIANCA' &&
      !item.conflict_with_commentary
    ) {
      await applyToDatabases({ id }, item, sqliteUpd);
      item.applied = true;
      item.applied_at = new Date().toISOString();
      appliedPre++;
      state.totalApplied++;
    }
  }
  if (appliedPre > 0) {
    saveManifest(manifest);
    saveState(state);
    console.log(`✅ Sincronizados ${appliedPre} gabaritos ALTISSIMA_CONFIANCA pendentes do manifesto para Supabase + SQLite.`);
  }
}

async function main() {
  let db = null;
  let sqliteUpd = null;
  if (fs.existsSync(DB_PATH)) {
    db = new DatabaseSync(DB_PATH);
    db.exec('PRAGMA busy_timeout = 10000;');
    sqliteUpd = db.prepare('UPDATE questions_curated_staging SET correct_answer = ?, is_anulada = ? WHERE id = ?');
  }

  const state = loadState();
  await syncPendingManifestApplications(sqliteUpd, state);
  let cycle = 1;
  do {
    const hadWork = await runBatch(cycle++, sqliteUpd, state);
    if (!LOOP_MODE || !hadWork) break;
    console.log(`⏳ Aguardando ${INTERVAL_MIN} min antes do próximo lote de gabaritos...`);
    await new Promise(r => setTimeout(r, INTERVAL_MIN * 60 * 1000));
  } while (true);

  if (db) db.close();
}

main().catch(err => {
  console.error('❌ Erro fatal em rescue_gabaritos_web:', err);
  process.exit(1);
});
