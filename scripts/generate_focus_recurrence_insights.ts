#!/usr/bin/env npx tsx
/**
 * generate_focus_recurrence_insights.ts
 * Gera insights qualitativos grounded (explicação do subfoco, como a banca cobra
 * e principal armadilha) a partir das questões reais das 4 views canônicas
 * dos alunos e salva em public.focus_recurrence_insights.
 *
 * Uso:
 *   npx tsx scripts/generate_focus_recurrence_insights.ts --focus-slug obstetricia--puerperio-e-lactacao--infeccao-puerperal --dry-run
 *   npx tsx scripts/generate_focus_recurrence_insights.ts --limit 20 --resume
 */

import fs from 'node:fs';
import path from 'node:path';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { callGeminiAi, parseCleanJson } from '../src/lib/gemini';
import { CANONICAL_QUESTION_TABLES } from '../src/services/canonicalQuestionStore';
import { sanitizePostgrestTerm } from '../src/utils/security';

function loadEnvLocalIfNeeded(): void {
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

interface SampleQuestion {
  id: string;
  statement: string;
  options: Array<{ letter?: string; text?: string; explanation?: string }> | null;
  correct_answer: string | null;
  commentary: string | null;
  institution: string | null;
  year: number | null;
}

interface GeneratedInsight {
  focus_explanation: string;
  how_it_charges: string;
  trap_alert: string;
}

async function fetchSubfocoSampleQuestions(
  supabase: SupabaseClient,
  foco: string,
  subfoco: string,
  institutionKey?: string,
  limit = 10
): Promise<SampleQuestion[]> {
  const tables = CANONICAL_QUESTION_TABLES;
  const safeFoco = sanitizePostgrestTerm(foco);
  const safeSub = sanitizePostgrestTerm(subfoco);
  const collected: SampleQuestion[] = [];

  for (const table of tables) {
    if (collected.length >= limit) break;
    let query = supabase
      .from(table)
      .select('id, statement, options, correct_answer, commentary, institution, year')
      .eq('foco', safeFoco)
      .eq('subfoco', safeSub)
      .neq('is_anulada', true)
      .order('year', { ascending: false, nullsFirst: false })
      .limit(limit - collected.length);

    if (institutionKey && institutionKey !== '__ALL__') {
      const cleanInst = sanitizePostgrestTerm(institutionKey);
      query = query.or(`institution.ilike.%${cleanInst}%,banca.ilike.%${cleanInst}%`);
    }

    const { data } = await query;
    if (data && data.length > 0) {
      collected.push(...(data as SampleQuestion[]));
    }
  }

  return collected;
}

function validateInsightPayload(raw: Record<string, unknown>): GeneratedInsight | null {
  const focusExplanation =
    typeof raw.focus_explanation === 'string' ? raw.focus_explanation.trim() : '';
  const howItCharges =
    typeof raw.how_it_charges === 'string' ? raw.how_it_charges.trim() : '';
  const trapAlert = typeof raw.trap_alert === 'string' ? raw.trap_alert.trim() : '';

  if (focusExplanation.length < 30 || howItCharges.length < 20) {
    return null;
  }

  return {
    focus_explanation: focusExplanation,
    how_it_charges: howItCharges,
    trap_alert: trapAlert || 'Atenção a distratores com condutas corretas em momentos clínicos trocados.'
  };
}

async function generateGroundedInsight(params: {
  foco: string;
  subfoco: string;
  institutionKey: string;
  questionCount: number;
  percentage: number;
  samples: SampleQuestion[];
}): Promise<GeneratedInsight | null> {
  const scopeLabel =
    params.institutionKey === '__ALL__'
      ? 'todas as bancas do Brasil'
      : `a banca/instituição ${params.institutionKey}`;

  const sampleText = params.samples
    .slice(0, 10)
    .map((q, idx) => {
      const snippet = q.statement.replace(/\s+/g, ' ').slice(0, 380);
      const ansLetter = (q.correct_answer || '').trim();
      const opts = Array.isArray(q.options) ? q.options : [];
      const correctOpt = opts.find((o) => o?.letter === ansLetter);
      const correctText = correctOpt?.text ? String(correctOpt.text).replace(/\s+/g, ' ').slice(0, 180) : '';
      const justif = opts
        .filter((o) => o?.explanation)
        .slice(0, 3)
        .map((o) => `${o.letter || ''}: ${String(o.explanation).replace(/\s+/g, ' ').slice(0, 140)}`)
        .join(' | ');
      const comm = (q.commentary || '').replace(/\s+/g, ' ').slice(0, 280);
      return `[Q${idx + 1} | ${q.institution || 'Banca'} ${q.year || ''}] Enunciado: ${snippet}${
        ansLetter ? ` | Gabarito (${ansLetter}): ${correctText}` : ''
      }${justif ? ` | Justificativas: ${justif}` : ''}${comm ? ` | Comentário: ${comm}` : ''}`;
    })
    .join('\n');

  const prompt = `Você é preceptor especialista de Residência Médica.
Analise obrigatoriamente TODAS as questões reais abaixo (enunciado, gabarito, justificativas das alternativas e comentário) sobre "${params.foco} > ${params.subfoco}" para ${scopeLabel}.
Dados censitários congelados (NÃO altere nem invente outros números): ${params.questionCount} questões (${params.percentage}% do foco).

Questões reais de amostra:
${sampleText}

Responda ESTRITAMENTE em JSON válido:
{
  "focus_explanation": "Parágrafo objetivo (3 a 4 frases, usando **negrito** obrigatoriamente em todos os termos-chave, critérios, leis/datas e condutas) explicando o conceito central deste subfoco e já entregando a resposta prática/conduta direta para os cenários que mais caem.",
  "how_it_charges": "2 frases diretas com **negrito** nos pontos-chave descrevendo exatamente como ${scopeLabel} cobra este tópico nos enunciados e alternativas.",
  "trap_alert": "1 a 2 frases com **negrito** nos distratores apontando a principal armadilha observada nas justificativas e comentários dessas questões."
}`;

  const rawText = await callGeminiAi(prompt, {
    temperature: 0.2,
    responseMimeType: 'application/json'
  });
  const parsed = parseCleanJson(rawText);
  return validateInsightPayload(parsed);
}

async function main(): Promise<void> {
  loadEnvLocalIfNeeded();
  const args = process.argv.slice(2);
  const dryRun = args.includes('--dry-run');
  const resume = args.includes('--resume');
  const slugIdx = args.indexOf('--focus-slug');
  const targetSlug = slugIdx >= 0 ? args[slugIdx + 1] : null;
  const limitIdx = args.indexOf('--limit');
  const maxSubfocos = limitIdx >= 0 ? Number.parseInt(args[limitIdx + 1], 10) : 50;

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secretKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !secretKey) {
    throw new Error('NEXT_PUBLIC_SUPABASE_URL e SUPABASE_SECRET_KEY são obrigatórios.');
  }

  const supabase = createClient(supabaseUrl, secretKey, {
    auth: { persistSession: false }
  });

  const { data: snap } = await supabase
    .from('recurrence_snapshots')
    .select('id')
    .eq('status', 'certified')
    .order('certified_at', { ascending: false, nullsFirst: false })
    .limit(1)
    .maybeSingle();

  if (!snap) throw new Error('Nenhum snapshot certified encontrado.');

  let focusQuery = supabase
    .from('taxonomy_nodes')
    .select('node_key, foco, material_slug')
    .eq('level', 3)
    .eq('is_active', true)
    .order('order_index', { ascending: true });

  if (targetSlug) {
    focusQuery = focusQuery.or(`material_slug.eq.${targetSlug},slug.eq.${targetSlug}`);
  } else {
    focusQuery = focusQuery.limit(20);
  }

  const { data: focusRows } = await focusQuery;
  let processed = 0;

  for (const fRow of (focusRows ?? []) as Array<{
    node_key: string;
    foco: string;
    material_slug: string;
  }>) {
    const { data: subNodes } = await supabase
      .from('taxonomy_nodes')
      .select('node_key, label')
      .eq('parent_key', fRow.node_key)
      .eq('is_active', true);

    for (const sub of (subNodes ?? []) as Array<{ node_key: string; label: string }>) {
      if (processed >= maxSubfocos) break;

      if (resume) {
        const { data: existing } = await supabase
          .from('focus_recurrence_insights')
          .select('id')
          .eq('node_key', sub.node_key)
          .eq('institution_key', '__ALL__')
          .maybeSingle();
        if (existing) continue;
      }

      const { data: metric } = await supabase
        .from('recurrence_metrics')
        .select('question_count, pct_within_parent')
        .eq('snapshot_id', snap.id)
        .eq('scope_type', 'general')
        .eq('institution_key', '__ALL__')
        .eq('modalidade', 'ALL')
        .eq('node_key', sub.node_key)
        .maybeSingle();

      if (!metric || metric.question_count === 0) continue;

      const samples = await fetchSubfocoSampleQuestions(supabase, fRow.foco, sub.label, '__ALL__', 8);
      if (samples.length === 0) continue;

      const generated = await generateGroundedInsight({
        foco: fRow.foco,
        subfoco: sub.label,
        institutionKey: '__ALL__',
        questionCount: metric.question_count,
        percentage: Number(metric.pct_within_parent),
        samples
      });

      if (!generated) continue;
      processed += 1;

      if (dryRun) {
        console.log(`[dry-run] ${fRow.material_slug} > ${sub.label}:`, generated);
      } else {
        await supabase.from('focus_recurrence_insights').upsert(
          {
            node_key: sub.node_key,
            institution_key: '__ALL__',
            focus_explanation: generated.focus_explanation,
            how_it_charges: generated.how_it_charges,
            trap_alert: generated.trap_alert,
            source_question_ids: samples.map((s) => s.id),
            status: 'certified',
            updated_at: new Date().toISOString()
          },
          { onConflict: 'node_key,institution_key' }
        );
        console.log(`[insights] Salvo: ${fRow.material_slug} > ${sub.label}`);
      }
    }
  }

  console.log(`[insights] Concluído. Total processado: ${processed}`);
}

main().catch((err) => {
  console.error('[insights] FALHA:', err?.message || err);
  process.exit(1);
});
