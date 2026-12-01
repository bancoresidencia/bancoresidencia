#!/usr/bin/env node
/**
 * validate_census_integrity.mjs
 * Quality Gate do Motor Censitário — Fase 1 (Banco Residência)
 *
 * Valida a integridade de focus_exam_analytics no Supabase:
 * compara total_questions de cada registro com um COUNT(*) real
 * sobre a tabela questions (is_anulada = false).
 *
 * Uso:
 *   node scripts/validate_census_integrity.mjs [--focus-slug <slug>] [--fix-flag]
 *
 * Flags:
 *   --focus-slug <slug>  Valida apenas um foco específico
 *   --fail-fast          Aborta na primeira discrepância (default: relata todas)
 *   --set-needs-recalc   Marca needs_recalc=true nos registros divergentes
 *
 * Resultado:
 *   - Exit 0: todos os registros certificados estão íntegros
 *   - Exit 1: há discrepâncias — NÃO bloqueia o deploy; relata e encerra
 *
 * IMPORTANTE: Este script NÃO é um gate de pré-deploy (não bloqueia next build).
 * Deve ser executado como checagem pós-worker/cron ou antes de certificar um foco.
 */

import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
  console.error('[validate_census_integrity] ERRO: Variáveis NEXT_PUBLIC_SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY são obrigatórias.');
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { persistSession: false }
});

const args = process.argv.slice(2);
const focusSlugArg = args.includes('--focus-slug') ? args[args.indexOf('--focus-slug') + 1] : null;
const failFast = args.includes('--fail-fast');
const setNeedsRecalc = args.includes('--set-needs-recalc');

async function getAnalyticsRecords() {
  let query = supabase
    .from('focus_exam_analytics')
    .select('id, focus_slug, focus, total_questions, status, needs_recalc')
    .eq('status', 'certified');

  if (focusSlugArg) {
    query = query.eq('focus_slug', focusSlugArg);
  }

  const { data, error } = await query;
  if (error) throw new Error(`Erro ao buscar focus_exam_analytics: ${error.message}`);
  return data || [];
}

async function countRealQuestions(focus) {
  const { count, error } = await supabase
    .from('questions')
    .select('*', { count: 'exact', head: true })
    .eq('foco', focus)
    .eq('is_anulada', false);

  if (error) {
    // Fallback: tenta com view questions_all se questions não for acessível diretamente
    const { count: count2, error: err2 } = await supabase
      .from('questions_all')
      .select('*', { count: 'exact', head: true })
      .eq('foco', focus)
      .eq('is_anulada', false);

    if (err2) throw new Error(`Erro ao contar questões para foco "${focus}": ${err2.message}`);
    return count2 ?? 0;
  }
  return count ?? 0;
}

async function markNeedsRecalc(id, focusSlug) {
  const { error } = await supabase
    .from('focus_exam_analytics')
    .update({ needs_recalc: true })
    .eq('id', id);

  if (error) {
    console.warn(`[validate_census_integrity] AVISO: Não foi possível marcar needs_recalc para ${focusSlug}: ${error.message}`);
  } else {
    console.log(`  → needs_recalc=true marcado para ${focusSlug}`);
  }
}

async function main() {
  console.log('\n🔍 [validate_census_integrity] Iniciando validação de integridade censitária...\n');
  console.log(`  Supabase URL: ${SUPABASE_URL}`);
  console.log(`  Foco filtrado: ${focusSlugArg || 'todos os certificados'}`);
  console.log(`  Fail-fast: ${failFast}`);
  console.log('');

  const records = await getAnalyticsRecords();

  if (records.length === 0) {
    console.log('⚠️  Nenhum registro certificado encontrado. Nada a validar.\n');
    process.exit(0);
  }

  console.log(`📋 ${records.length} registro(s) certificado(s) a validar.\n`);

  const divergences = [];

  for (const record of records) {
    const realCount = await countRealQuestions(record.focus);
    const delta = Math.abs(record.total_questions - realCount);

    if (delta > 0) {
      const msg = `❌ DIVERGÊNCIA: "${record.focus_slug}" | analytics=${record.total_questions} | supabase=${realCount} | Δ=${delta}`;
      console.error(msg);

      divergences.push({ ...record, realCount, delta });

      if (setNeedsRecalc) {
        await markNeedsRecalc(record.id, record.focus_slug);
      }

      if (failFast) {
        console.error('\n🚨 --fail-fast ativado. Abortando na primeira divergência.\n');
        process.exit(1);
      }
    } else {
      console.log(`✅ OK: "${record.focus_slug}" | ${realCount} questões`);
    }
  }

  console.log('');

  if (divergences.length === 0) {
    console.log(`✅ Todos os ${records.length} registros certificados estão íntegros.\n`);
    process.exit(0);
  } else {
    console.error(`\n❌ ${divergences.length} divergência(s) encontrada(s):`);
    divergences.forEach((d) => {
      console.error(`   - ${d.focus_slug}: analytics=${d.total_questions}, real=${d.realCount}, Δ=${d.delta}`);
    });
    console.error('\n💡 Execute o worker de recálculo para os focos marcados com needs_recalc=true.');
    console.error('   Este script NÃO bloqueia o deploy. Corrija os focos antes de certificá-los.\n');
    // Exit 1 mas sem bloquear CI/deploy — chamar como pós-worker, não em next build
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('[validate_census_integrity] ERRO FATAL:', err.message);
  process.exit(1);
});
