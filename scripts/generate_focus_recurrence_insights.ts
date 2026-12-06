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

function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

async function fetchSubfocoSampleQuestions(
  supabase: SupabaseClient,
  foco: string,
  subfoco: string,
  institutionKey?: string,
  limit = 15,
  yearsBack = 7
): Promise<SampleQuestion[]> {
  const tables = CANONICAL_QUESTION_TABLES;
  const safeFoco = sanitizePostgrestTerm(foco);
  const safeSub = sanitizePostgrestTerm(subfoco);
  const currentYear = new Date().getFullYear();
  const recentCutYear = currentYear - 2; // Prioridade máxima: últimos 2-3 anos (diretrizes novas)
  const minYear = currentYear - yearsBack;

  const queryPool = async (band: 'newest' | 'mid' | 'older'): Promise<SampleQuestion[]> => {
    const pool: SampleQuestion[] = [];
    const perTableLimit = Math.max(25, Math.ceil((limit * 2) / tables.length));

    for (const table of tables) {
      let query = supabase
        .from(table)
        .select('id, statement, options, correct_answer, commentary, institution, year')
        .eq('foco', safeFoco)
        .eq('subfoco', safeSub)
        .neq('is_anulada', true)
        .limit(perTableLimit);

      if (band === 'newest') {
        query = query.gte('year', recentCutYear);
      } else if (band === 'mid') {
        query = query.gte('year', minYear).lt('year', recentCutYear);
      } else {
        query = query.or(`year.lt.${minYear},year.is.null`);
      }

      if (institutionKey && institutionKey !== '__ALL__') {
        const cleanInst = sanitizePostgrestTerm(institutionKey);
        query = query.or(`institution.ilike.%${cleanInst}%,banca.ilike.%${cleanInst}%`);
      }

      const { data } = await query;
      if (data && data.length > 0) {
        pool.push(...(data as SampleQuestion[]));
      }
    }
    return shuffleArray(pool);
  };

  const seenIds = new Set<string>();
  const collected: SampleQuestion[] = [];

  // 1) Prioriza questões dos últimos 2-3 anos (até 10 de 15, ou mais se faltarem de anos médios)
  const newestCap = Math.min(limit, Math.ceil(limit * 0.67));
  for (const q of await queryPool('newest')) {
    if (collected.length >= newestCap) break;
    if (!seenIds.has(q.id)) {
      seenIds.add(q.id);
      collected.push(q);
    }
  }

  // 2) Completa dentro da janela de 7 anos
  if (collected.length < limit) {
    for (const q of await queryPool('mid')) {
      if (collected.length >= limit) break;
      if (!seenIds.has(q.id)) {
        seenIds.add(q.id);
        collected.push(q);
      }
    }
  }

  // 3) Se ainda não atingiu o limite (ex.: < 15 nos 7 anos), completa com mais recentes disponíveis ou anteriores
  if (collected.length < limit) {
    for (const q of await queryPool('newest')) {
      if (collected.length >= limit) break;
      if (!seenIds.has(q.id)) {
        seenIds.add(q.id);
        collected.push(q);
      }
    }
  }

  if (collected.length < limit) {
    for (const q of await queryPool('older')) {
      if (collected.length >= limit) break;
      if (!seenIds.has(q.id)) {
        seenIds.add(q.id);
        collected.push(q);
      }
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

  const hasBold = (s: string) => /\*\*[^*]+\*\*/.test(s);
  if (
    focusExplanation.length < 40 ||
    howItCharges.length < 20 ||
    !hasBold(focusExplanation) ||
    !hasBold(howItCharges) ||
    !hasBold(trapAlert)
  ) {
    return null;
  }

  return {
    focus_explanation: focusExplanation,
    how_it_charges: howItCharges,
    trap_alert: trapAlert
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
    .slice(0, 15)
    .map((q, idx) => {
      const snippet = q.statement.replace(/\s+/g, ' ').slice(0, 1200);
      const ansLetter = (q.correct_answer || '').trim();
      const opts = Array.isArray(q.options) ? q.options : [];
      const correctOpt = opts.find((o) => o?.letter === ansLetter);
      const correctText = correctOpt?.text ? String(correctOpt.text).replace(/\s+/g, ' ').slice(0, 400) : '';
      const justif = opts
        .filter((o) => o?.explanation)
        .map((o) => `${o.letter || ''}: ${String(o.explanation).replace(/\s+/g, ' ').slice(0, 350)}`)
        .join(' | ');
      const comm = (q.commentary || '').replace(/\s+/g, ' ').slice(0, 900);
      return `[Q${idx + 1} | ${q.institution || 'Banca'} ${q.year || ''}] Enunciado: ${snippet}${
        ansLetter ? ` | Gabarito (${ansLetter}): ${correctText}` : ''
      }${justif ? ` | Justificativas: ${justif}` : ''}${comm ? ` | Comentário: ${comm}` : ''}`;
    })
    .join('\n');

  const prompt = `Você é preceptor especialista de Residência Médica.
Analise obrigatoriamente TODAS as ${params.samples.length} questões reais abaixo (enunciado, gabarito, justificativas das alternativas e comentário) sobre "${params.foco} > ${params.subfoco}" para ${scopeLabel}.
Dados censitários congelados (NÃO altere nem invente outros números): ${params.questionCount} questões (${params.percentage}% do foco).
OBJETIVO CENTRAL: O aluno deve conseguir resolver a maioria das questões deste subfoco apenas lendo estes 3 campos — entregue diretamente critérios diagnósticos exatos, valores de corte, condutas de 1ª linha, exceções e os distratores reais.
REGRA DE ATUALIZAÇÃO DE DIRETRIZ: Dê prioridade máxima às questões mais recentes (2024–2026) e à diretriz médica vigente mais atual (ex.: teste molecular DNA-HPV no lugar da citologia/Papanicolau isolado quando aplicável). Se houver divergência entre questões antigas e diretriz nova, adote a diretriz nova como conduta principal e sinalize a mudança em trap_alert.

Questões reais de amostra:
${sampleText}

Responda ESTRITAMENTE em JSON válido:
{
  "focus_explanation": "Parágrafo objetivo e denso (3 a 4 frases, usando **negrito** obrigatoriamente em todos os termos-chave, critérios, leis/datas, valores de corte e condutas) explicando o conceito central deste subfoco e já entregando a resposta prática/conduta direta para os cenários que mais caem.",
  "how_it_charges": "2 frases diretas com **negrito** nos pontos-chave descrevendo exatamente como ${scopeLabel} monta os enunciados, perfis clínicos e comandos de prova.",
  "trap_alert": "1 a 2 frases cirúrgicas com **negrito** nos distratores apontando as principais armadilhas observadas nas justificativas e comentários dessas questões."
}`;

  const rawText = await callGeminiAi(prompt, {
    temperature: 0.2,
    responseMimeType: 'application/json',
    maxOutputTokens: 2048,
    timeoutMs: 22000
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
  const slugsIdx = args.indexOf('--focus-slugs');
  const targetSlugs = slugsIdx >= 0 ? args[slugsIdx + 1].split(',').map((s) => s.trim()).filter(Boolean) : [];
  const limitIdx = args.indexOf('--limit');
  const maxSubfocos = limitIdx >= 0 ? Number.parseInt(args[limitIdx + 1], 10) : 100;
  const sampleIdx = args.indexOf('--sample-limit');
  const sampleLimit = sampleIdx >= 0 ? Number.parseInt(args[sampleIdx + 1], 10) : 15;
  const yearsIdx = args.indexOf('--years');
  const yearsBack = yearsIdx >= 0 ? Number.parseInt(args[yearsIdx + 1], 10) : 7;
  const espIdx = args.indexOf('--especialidade');
  const targetEspecialidade = espIdx >= 0 ? args[espIdx + 1] : null;
  const temasIdx = args.indexOf('--temas');
  const targetTemas = temasIdx >= 0 ? args[temasIdx + 1].split(',').map((s) => s.trim()).filter(Boolean) : [];
  const concIdx = args.indexOf('--concurrency');
  const concurrency = Math.max(1, Math.min(8, concIdx >= 0 ? Number.parseInt(args[concIdx + 1], 10) : 4));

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
    .select('node_key, tema, foco, material_slug')
    .eq('level', 3)
    .eq('is_active', true)
    .order('order_index', { ascending: true });

  if (targetSlugs.length > 0) {
    focusQuery = focusQuery.in('material_slug', targetSlugs);
  } else if (targetSlug) {
    focusQuery = focusQuery.or(`material_slug.eq.${targetSlug},slug.eq.${targetSlug}`);
  } else if (targetEspecialidade || targetTemas.length > 0) {
    if (targetEspecialidade) focusQuery = focusQuery.eq('especialidade', targetEspecialidade);
    if (targetTemas.length > 0) focusQuery = focusQuery.in('tema', targetTemas);
  } else {
    focusQuery = focusQuery.limit(20);
  }

  const { data: focusRows } = await focusQuery;
  const fRows = (focusRows ?? []) as Array<{
    node_key: string;
    tema: string;
    foco: string;
    material_slug: string;
  }>;

  const existingSet = new Set<string>();
  if (resume) {
    let from = 0;
    while (true) {
      const { data: existingRows } = await supabase
        .from('focus_recurrence_insights')
        .select('node_key')
        .eq('institution_key', '__ALL__')
        .range(from, from + 999);
      if (!existingRows || existingRows.length === 0) break;
      for (const r of existingRows) existingSet.add(r.node_key);
      if (existingRows.length < 1000) break;
      from += 1000;
    }
  }

  interface PendingSubfoco {
    fRow: { node_key: string; tema: string; foco: string; material_slug: string };
    sub: { node_key: string; label: string };
    questionCount: number;
    percentage: number;
  }

  const queue: PendingSubfoco[] = [];
  for (const fRow of fRows) {
    if (queue.length >= maxSubfocos) break;
    const { data: subNodes } = await supabase
      .from('taxonomy_nodes')
      .select('node_key, label')
      .eq('parent_key', fRow.node_key)
      .eq('is_active', true)
      .order('order_index', { ascending: true });

    for (const sub of (subNodes ?? []) as Array<{ node_key: string; label: string }>) {
      if (queue.length >= maxSubfocos) break;
      if (resume && existingSet.has(sub.node_key)) continue;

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
      queue.push({
        fRow,
        sub,
        questionCount: metric.question_count,
        percentage: Number(metric.pct_within_parent)
      });
    }
  }

  console.log(`[insights] Fila preparada: ${queue.length} subfocos (concurrency=${concurrency}).`);
  let processed = 0;
  let completed = 0;
  let cursor = 0;

  const worker = async (): Promise<void> => {
    while (true) {
      const idx = cursor++;
      if (idx >= queue.length) break;
      const item = queue[idx];
      const { fRow, sub, questionCount, percentage } = item;

      const samples = await fetchSubfocoSampleQuestions(
        supabase,
        fRow.foco,
        sub.label,
        '__ALL__',
        sampleLimit,
        yearsBack
      );
      if (samples.length === 0) {
        completed += 1;
        continue;
      }

      let generated: GeneratedInsight | null = null;
      for (let attempt = 1; attempt <= 2; attempt++) {
        try {
          generated = await generateGroundedInsight({
            foco: fRow.foco,
            subfoco: sub.label,
            institutionKey: '__ALL__',
            questionCount,
            percentage,
            samples
          });
          if (generated) break;
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          console.warn(`[insights] Tentativa ${attempt} falhou em ${fRow.material_slug} > ${sub.label}: ${msg}`);
        }
      }

      completed += 1;
      if (!generated) {
        console.error(`[insights] [${completed}/${queue.length}] Pulando após falhas: ${fRow.material_slug} > ${sub.label}`);
        continue;
      }
      processed += 1;

      if (dryRun) {
        console.log(`[dry-run] [${completed}/${queue.length}] ${fRow.material_slug} > ${sub.label}:`, generated);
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
        console.log(`[insights] [${completed}/${queue.length}] Salvo: ${fRow.tema} > ${fRow.foco} > ${sub.label}`);
      }
    }
  };

  await Promise.all(Array.from({ length: Math.min(concurrency, Math.max(1, queue.length)) }, () => worker()));
  console.log(`[insights] Concluído. Total processado: ${processed}/${queue.length}`);
}

main().catch((err) => {
  console.error('[insights] FALHA:', err?.message || err);
  process.exit(1);
});
