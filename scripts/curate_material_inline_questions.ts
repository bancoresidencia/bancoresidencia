import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { INITIAL_STUDY_MATERIALS } from '../src/data/studyMaterialsData';
import { parseMaterialMarkdown } from '../src/utils/materialMarkdownParser';
import {
  selectQuestionsForMaterialSections,
  type CuratorCandidateQuestion,
  type CuratorDonutSlice
} from '../src/utils/materialQuestionCurator';
import { getCanonicalTaxonomyIndex, resolveCanonicalFocusNode } from '../src/utils/materialsTaxonomy';

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), '.env.local');
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIdx = line.indexOf('=');
    if (eqIdx === -1) continue;
    const key = line.slice(0, eqIdx).trim();
    const val = line.slice(eqIdx + 1).trim().replace(/^['"]|['"]$/g, '');
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

async function main() {
  loadEnvLocal();

  const args = process.argv.slice(2);
  const applyMode = args.includes('--apply');
  const slugIdx = args.indexOf('--slug');
  const targetSlug =
    slugIdx >= 0 && args[slugIdx + 1]
      ? args[slugIdx + 1]
      : 'obstetricia--puerperio-e-lactacao--infeccao-puerperal';

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceKey) {
    console.error('❌ NEXT_PUBLIC_SUPABASE_URL ou SUPABASE_SECRET_KEY ausentes em .env.local');
    process.exit(1);
  }

  const supabase = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });

  const index = getCanonicalTaxonomyIndex();
  const node = index.bySlug.get(targetSlug);
  if (!node) {
    console.error(`❌ Slug não encontrado na Taxonomia Canônica v3: ${targetSlug}`);
    process.exit(1);
  }

  console.log(`\n📚 Curadoria Inline: ${node.especialidade} > ${node.tema} > ${node.foco}`);
  console.log(`   Slug: ${node.slug} | focus_key: ${node.focusKey} | order: ${node.orderIndex}`);

  // 1. Carrega material (Supabase SSOT ou fallback legado)
  const { data: remoteMat } = await supabase
    .from('study_materials')
    .select('*')
    .or(`slug.eq.${node.slug},focus_key.eq.${node.focusKey},focus.eq."${node.foco}"`)
    .limit(1)
    .maybeSingle();

  const legacyMat = INITIAL_STUDY_MATERIALS.find((m) => {
    const resolved = resolveCanonicalFocusNode({
      specialty: m.specialty,
      theme: m.theme,
      focus: m.focus
    });
    return resolved?.focusKey === node.focusKey;
  });

  const summaryMarkdown =
    (remoteMat?.summary_markdown as string | null) ??
    (remoteMat?.markdown_content as string | null) ??
    legacyMat?.markdownContent ??
    '';

  if (!summaryMarkdown.trim()) {
    console.error('❌ Este foco ainda não possui summary_markdown/markdown_content.');
    process.exit(1);
  }

  const parsed = parseMaterialMarkdown(summaryMarkdown);

  // Extrai donutSlices de exam-stats ou focus_exam_analytics
  let donutSlices: CuratorDonutSlice[] = [];
  const examStatsWidget = parsed.sections
    .flatMap((s) => s.blocks)
    .find((b) => b.type === 'widget' && b.lang === 'exam-stats');

  if (examStatsWidget && examStatsWidget.type === 'widget') {
    try {
      const parsedStats = JSON.parse(examStatsWidget.content) as {
        donutSlices?: CuratorDonutSlice[];
        slices?: CuratorDonutSlice[];
      };
      donutSlices = parsedStats.donutSlices ?? parsedStats.slices ?? [];
    } catch {
      donutSlices = [];
    }
  }

  // 2. Busca questões candidatas no banco para o foco (e subfocos relacionados)
  const { data: candidateRows, error: qErr } = await supabase
    .from('questions')
    .select(
      'id, year, banca, especialidade, tema, foco, subfoco, sub_subfoco, statement, commentary, is_anulada, correct_answer'
    )
    .ilike('foco', `%${node.foco}%`)
    .eq('is_anulada', false)
    .limit(600);

  if (qErr) {
    console.error('❌ Erro ao buscar questões candidatas:', qErr.message);
    process.exit(1);
  }

  const candidates = (candidateRows ?? []) as CuratorCandidateQuestion[];
  console.log(`🔎 Questões candidatas válidas no banco para "${node.foco}": ${candidates.length}`);

  if (candidates.length < 5) {
    console.error('⚠️ Menos de 5 questões candidatas encontradas — abortando para revisão.');
    process.exit(2);
  }

  // 3. Executa curadoria em 3 camadas (proporcional à incidência + prioridade >= 2020)
  const curated = selectQuestionsForMaterialSections(parsed.sections, donutSlices, candidates, {
    minYearPriority: 2020,
    minCongruenceScore: 22
  });

  console.log('\n📊 Distribuição por Seção H2:');
  const inlineBlocks = [];
  const allLinkedIds: string[] = [];
  const candidateMap = new Map(candidates.map((c) => [c.id, c]));

  for (const item of curated) {
    const tier = item.classification.tier ?? 'estrutural';
    const pctStr =
      typeof item.classification.incidencePct === 'number'
        ? ` (${item.classification.incidencePct.toFixed(1)}%)`
        : '';
    const years = item.selectedQuestions.map((q) => q.year ?? '?').join(', ');
    const fallbackCount = item.selectedQuestions.filter(
      (q) => q.temporalTier === 'fallback_pre_2020'
    ).length;

    console.log(
      `   • [${tier}${pctStr}] ${item.sectionTitle}\n` +
        `     Alvo: ${item.classification.targetCount} | Selecionadas: ${item.selectedQuestions.length} | Anos: [${years}]` +
        (fallbackCount > 0 ? ` (${fallbackCount} fallback <2020)` : '')
    );

    for (const sel of item.selectedQuestions) {
      const q = candidateMap.get(sel.id);
      console.log(
        `       - [${sel.year ?? '?'} | ${sel.banca ?? 'N/A'} | score=${sel.score}] (${q?.subfoco ?? '-'}) ${(q?.statement ?? '').replace(/\s+/g, ' ').slice(0, 95)}...`
      );
    }

    if (item.block) {
      inlineBlocks.push(item.block);
      allLinkedIds.push(...(item.block.questionIds ?? []));
    }
  }

  console.log(
    `\n✅ Total de blocos inline: ${inlineBlocks.length} | Total de questões únicas: ${allLinkedIds.length}`
  );

  if (!applyMode) {
    console.log('\nℹ️ Modo dry-run. Execute com --apply para persistir em public.study_materials.');
    return;
  }

  const materialId = (remoteMat?.id as string | undefined) ?? legacyMat?.id ?? node.focusKey;
  const payload = {
    id: materialId,
    focus_id: (remoteMat?.focus_id as string | undefined) ?? legacyMat?.focusId ?? node.focusKey,
    slug: node.slug,
    focus_key: node.focusKey,
    order_index: node.orderIndex,
    title: (remoteMat?.title as string | undefined) ?? legacyMat?.title ?? node.foco,
    specialty: node.especialidade,
    theme: node.tema,
    focus: node.foco,
    read_time_minutes:
      (remoteMat?.read_time_minutes as number | undefined) ?? legacyMat?.readTimeMinutes ?? 8,
    last_updated_year:
      (remoteMat?.last_updated_year as number | undefined) ?? legacyMat?.lastUpdatedYear ?? 2026,
    guideline_badge:
      (remoteMat?.guideline_badge as string | undefined) ??
      legacyMat?.guidelineBadge ??
      'Consenso Oficial & Evidência Padrão-Ouro',
    summary_snippet:
      (remoteMat?.summary_snippet as string | undefined) ?? legacyMat?.summarySnippet ?? null,
    markdown_content: (remoteMat?.markdown_content as string | undefined) ?? summaryMarkdown,
    summary_markdown: summaryMarkdown,
    key_points: (remoteMat?.key_points as unknown) ?? legacyMat?.keyPoints ?? [],
    inline_blocks: inlineBlocks,
    linked_question_ids: allLinkedIds,
    status: 'published'
  };

  const { error: upsertErr } = await supabase
    .from('study_materials')
    .upsert(payload, { onConflict: 'id' });

  if (upsertErr) {
    console.error('❌ Erro ao persistir em study_materials:', upsertErr.message);
    process.exit(1);
  }

  console.log(`🚀 Persistido em public.study_materials (id=${materialId}, slug=${node.slug})!`);
}

main().catch((err) => {
  console.error('❌ Falha inesperada:', err);
  process.exit(1);
});
