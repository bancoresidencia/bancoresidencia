#!/usr/bin/env npx tsx
/**
 * run_recurrence_census_engine.ts
 * Motor Censitário de Recorrência Estatística (5 níveis + Geral + Instituições + Similaridade).
 *
 * Fonte exclusiva: as 4 views canônicas disponíveis para os alunos no Supabase:
 *   - view_questions_acesso_direto
 *   - view_questions_revalida
 *   - view_questions_rplus
 *   - view_questions_titulo
 *
 * Uso:
 *   npx tsx scripts/run_recurrence_census_engine.ts --dry-run
 *   npx tsx scripts/run_recurrence_census_engine.ts --publish
 *   npx tsx scripts/run_recurrence_census_engine.ts --dry-run --export-editorial-heatmap data/editorial_heatmap.json
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { resolveCanonicalViewsForModalidades } from '../src/services/canonicalQuestionStore';
import {
  aggregateRecurrenceCensus,
  type RawCensusQuestion
} from '../src/utils/recurrenceCensusAggregator';

function loadEnvLocalIfNeeded(): void {
  if (
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
    (process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY)
  ) {
    return;
  }
  const envPath = path.resolve(process.cwd(), '.env.local');
  if (!fs.existsSync(envPath)) return;

  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIndex = trimmed.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = trimmed.slice(0, eqIndex).trim();
    let val = trimmed.slice(eqIndex + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

async function fetchAllCanonicalStudentQuestions(
  supabase: SupabaseClient
): Promise<RawCensusQuestion[]> {
  const views = resolveCanonicalViewsForModalidades();
  const pageSize = 1000;
  const collected: RawCensusQuestion[] = [];

  for (const viewName of views) {
    let lastId: string | null = null;
    let viewTotal = 0;
    while (true) {
      let query = supabase
        .from(viewName)
        .select(
          'id, especialidade, tema, foco, subfoco, sub_subfoco, institution, banca, year, modalidade, difficulty, is_anulada'
        )
        .neq('is_anulada', true)
        .order('id', { ascending: true })
        .limit(pageSize);

      if (lastId) {
        query = query.gt('id', lastId);
      }

      const { data, error } = await query;

      if (error) {
        throw new Error(`Erro ao ler view ${viewName} (lastId ${lastId ?? 'start'}): ${error.message}`);
      }
      if (!data || data.length === 0) break;

      const rows = data as RawCensusQuestion[];
      collected.push(...rows);
      viewTotal += rows.length;
      const nextLastId = rows[rows.length - 1]?.id;
      if (!nextLastId || rows.length < pageSize) break;
      lastId = nextLastId;
    }
    console.log(`[census] ${viewName}: ${viewTotal} questões ativas lidas.`);
  }

  return collected;
}

async function insertInBatches<T extends Record<string, unknown>>(
  supabase: SupabaseClient,
  table: string,
  rows: T[],
  batchSize = 1000,
  concurrency = 5
): Promise<void> {
  const chunks: T[][] = [];
  for (let i = 0; i < rows.length; i += batchSize) {
    chunks.push(rows.slice(i, i + batchSize));
  }

  let nextIdx = 0;
  let inserted = 0;

  async function worker(): Promise<void> {
    while (true) {
      const idx = nextIdx++;
      if (idx >= chunks.length) return;
      const batch = chunks[idx];
      let attempt = 0;
      while (true) {
        const { error } = await supabase.from(table).insert(batch);
        if (!error) break;
        attempt += 1;
        if (attempt >= 3) {
          throw new Error(`Erro ao inserir em ${table} (lote ${idx}): ${error.message}`);
        }
        await new Promise((r) => setTimeout(r, 500 * attempt));
      }
      inserted += batch.length;
      if (inserted % 50000 < batchSize || inserted === rows.length) {
        console.log(`[census] ${table}: ${inserted}/${rows.length} linhas gravadas...`);
      }
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(concurrency, Math.max(1, chunks.length)) }, () => worker())
  );
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const shouldPublish = args.includes('--publish');
  const dryRun = args.includes('--dry-run') || !shouldPublish;
  const exportIdx = args.indexOf('--export-editorial-heatmap');
  const exportPath = exportIdx >= 0 ? args[exportIdx + 1] : null;

  loadEnvLocalIfNeeded();
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secretKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !secretKey) {
    throw new Error(
      'Variáveis NEXT_PUBLIC_SUPABASE_URL e SUPABASE_SECRET_KEY (ou SUPABASE_SERVICE_ROLE_KEY) são obrigatórias.'
    );
  }

  const supabase = createClient(supabaseUrl, secretKey, {
    auth: { persistSession: false }
  });

  console.log('[census] Lendo exclusivamente as views canônicas disponíveis para alunos...');
  const questions = await fetchAllCanonicalStudentQuestions(supabase);
  const snapshotId = crypto.randomUUID();
  const result = aggregateRecurrenceCensus(questions, snapshotId);

  console.log(
    `[census] Agregação concluída -> Total: ${result.totalQuestionsScanned}, ` +
      `Matched L1: ${result.matchedLevel1Count}, Unmatched: ${result.unmatchedCount}, ` +
      `Instituições: ${result.institutionsCount}, Métricas: ${result.metrics.length}, ` +
      `Perfis: ${result.profiles.length}, Similaridades: ${result.similarities.length}`
  );

  if (exportPath) {
    const generalFocos = result.metrics
      .filter((m) => m.scopeType === 'general' && m.modalidade === 'ALL' && m.level === 3)
      .sort((a, b) => b.heatScore - a.heatScore || b.questionCount - a.questionCount);
    const absExport = path.resolve(process.cwd(), exportPath);
    fs.mkdirSync(path.dirname(absExport), { recursive: true });
    fs.writeFileSync(absExport, JSON.stringify(generalFocos, null, 2), 'utf8');
    console.log(`[census] Heatmap editorial exportado para ${absExport} (${generalFocos.length} focos).`);
  }

  if (dryRun) {
    console.log('[census] Modo --dry-run ativo. Nenhuma escrita realizada no Supabase.');
    return;
  }

  const runKey = `census-${new Date().toISOString().replace(/[:.]/g, '-')}`;
  const { error: snapErr } = await supabase.from('recurrence_snapshots').insert({
    id: snapshotId,
    run_key: runKey,
    taxonomy_version: '3.0.0',
    year_min: result.yearMin,
    year_max: result.yearMax,
    total_questions_scanned: result.totalQuestionsScanned,
    institutions_count: result.institutionsCount,
    status: 'draft',
    audit_hash: result.auditHash,
    notes: 'Censo executado sobre as 4 views canônicas de alunos'
  });
  if (snapErr) throw new Error(`Erro ao criar snapshot draft: ${snapErr.message}`);

  await insertInBatches(
    supabase,
    'recurrence_metrics',
    result.metrics.map((m) => ({
      snapshot_id: m.snapshotId,
      scope_type: m.scopeType,
      institution_key: m.institutionKey,
      modalidade: m.modalidade,
      node_key: m.nodeKey,
      level: m.level,
      parent_key: m.parentKey,
      question_count: m.questionCount,
      parent_total_questions: m.parentTotalQuestions,
      scope_total_questions: m.scopeTotalQuestions,
      pct_within_parent: m.pctWithinParent,
      pct_of_scope: m.pctOfScope,
      weighted_score: m.weightedScore,
      heat_score: m.heatScore,
      priority_tier: m.priorityTier,
      trend: m.trend,
      is_reliable_sample: m.isReliableSample,
      by_year: m.byYear,
      difficulty_breakdown: m.difficultyBreakdown
    }))
  );

  await insertInBatches(
    supabase,
    'institution_recurrence_profiles',
    result.profiles.map((p) => ({
      snapshot_id: p.snapshotId,
      institution_key: p.institutionKey,
      modalidade: p.modalidade,
      institution_name: p.institutionName,
      uf: p.uf,
      macrorregiao: p.macrorregiao,
      banca_organizadora: p.bancaOrganizadora,
      total_questions: p.totalQuestions,
      year_min: p.yearMin,
      year_max: p.yearMax,
      by_year: p.byYear,
      top_especialidades: p.topEspecialidades,
      top_temas: p.topTemas,
      top_focos: p.topFocos,
      is_reliable_sample: p.isReliableSample
    }))
  );

  await insertInBatches(
    supabase,
    'institution_recurrence_similarity',
    result.similarities.map((s) => ({
      snapshot_id: s.snapshotId,
      modalidade: s.modalidade,
      comparison_level: s.comparisonLevel,
      institution_a: s.institutionA,
      institution_b: s.institutionB,
      cosine_similarity: s.cosineSimilarity,
      js_similarity: s.jsSimilarity,
      overlap_score: s.overlapScore,
      composite_similarity: s.compositeSimilarity,
      shared_top_nodes: s.sharedTopNodes,
      divergent_nodes: s.divergentNodes,
      sample_size_a: s.sampleSizeA,
      sample_size_b: s.sampleSizeB
    }))
  );

  // Arquiva snapshots certificados anteriores e promove o atual atomicamente
  await supabase
    .from('recurrence_snapshots')
    .update({ status: 'archived' })
    .eq('status', 'certified');

  const { error: promoteErr } = await supabase
    .from('recurrence_snapshots')
    .update({ status: 'certified', certified_at: new Date().toISOString() })
    .eq('id', snapshotId);

  if (promoteErr) throw new Error(`Erro ao certificar snapshot: ${promoteErr.message}`);
  console.log(`[census] Snapshot ${runKey} publicado e certificado com sucesso!`);
}

main().catch((err) => {
  console.error('[census] FALHA:', err?.message || err);
  process.exit(1);
});
