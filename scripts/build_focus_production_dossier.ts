#!/usr/bin/env npx tsx
/**
 * build_focus_production_dossier.ts
 * Coleta e consolida o Dossiê Completo de Produção para um Foco:
 *   1. Métricas reais (Subfocos L4 e Sub-subfocos L5) do Mapa de Recorrência
 *   2. Todas as questões ativas das 4 views canônicas (enunciado, alternativas, gabarito, comentário)
 *   3. Diretrizes oficiais vigentes na íntegra (official_guidelines + Storage JSON)
 *   4. Ordenação dos capítulos em Ordem Lógica Didática
 *
 * Uso:
 *   npx tsx scripts/build_focus_production_dossier.ts --focus-slug obstetricia--puerperio-e-lactacao--infeccao-puerperal
 */

import fs from 'node:fs';
import path from 'node:path';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { CANONICAL_QUESTION_TABLES } from '../src/services/canonicalQuestionStore';
import {
  buildOrderedSubfocusChapters,
  type DossierGuidelineAudit,
  type DossierGuidelineSource,
  type DossierQuestionSample,
  type FocusProductionDossier,
  type SubfocoMetricInput
} from '../src/utils/focusDossierBuilder';
import { sanitizePostgrestTerm } from '../src/utils/security';
import { buildFocusKey } from '../src/utils/studyScheduleStorage';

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
    if (!process.env[key]) process.env[key] = val;
  }
}

async function fetchFocusQuestionsFromCanonicalViews(
  supabase: SupabaseClient,
  foco: string
): Promise<DossierQuestionSample[]> {
  const tables = CANONICAL_QUESTION_TABLES;
  const safeFoco = sanitizePostgrestTerm(foco);
  const collected: DossierQuestionSample[] = [];
  const pageSize = 1000;

  for (const table of tables) {
    let lastId: string | null = null;
    while (true) {
      let query = supabase
        .from(table)
        .select(
          'id, subfoco, sub_subfoco, institution, banca, year, modalidade, statement, options, correct_answer, commentary, is_anulada'
        )
        .eq('foco', safeFoco)
        .neq('is_anulada', true)
        .order('id', { ascending: true })
        .limit(pageSize);

      if (lastId) query = query.gt('id', lastId);

      const { data, error } = await query;
      if (error) {
        throw new Error(`Erro ao ler ${table} para foco "${foco}": ${error.message}`);
      }
      if (!data || data.length === 0) break;

      for (const row of data as Array<Record<string, unknown>>) {
        collected.push({
          id: String(row.id ?? ''),
          subfoco: String(row.subfoco ?? ''),
          subSubfoco: String(row.sub_subfoco ?? ''),
          institution: String(row.institution || row.banca || '').trim(),
          year: typeof row.year === 'number' ? row.year : null,
          modalidade: String(row.modalidade ?? 'Acesso Direto'),
          statement: String(row.statement ?? ''),
          options: row.options ?? [],
          correctAnswer: typeof row.correct_answer === 'string' ? row.correct_answer : null,
          commentary: typeof row.commentary === 'string' ? row.commentary : null
        });
      }

      const nextId = String((data[data.length - 1] as Record<string, unknown>).id ?? '');
      if (!nextId || data.length < pageSize) break;
      lastId = nextId;
    }
  }

  return collected;
}

async function fetchFocusGuidelines(
  supabase: SupabaseClient,
  especialidade: string,
  tema: string,
  foco: string
): Promise<DossierGuidelineSource[]> {
  const { data: covRows } = await supabase
    .from('guideline_taxonomy_coverage')
    .select('guideline_id, coverage_role, foco')
    .eq('especialidade', especialidade)
    .eq('tema', tema)
    .or(`foco.eq."${sanitizePostgrestTerm(foco)}",foco.eq.""`);

  const allCovRows = (covRows ?? []) as Array<{
    guideline_id: string;
    coverage_role: 'primary' | 'secondary';
    foco?: string | null;
  }>;

  const focusSpecificRows = allCovRows.filter(
    (c) => typeof c.foco === 'string' && c.foco.trim().length > 0
  );
  const coverageList = focusSpecificRows.length > 0 ? focusSpecificRows : allCovRows;

  const roleById = new Map(coverageList.map((c) => [c.guideline_id, c.coverage_role]));
  let ids = Array.from(roleById.keys());

  // Fallback por palavra-chave em official_guidelines quando guideline_taxonomy_coverage não tiver vínculo explícito
  if (ids.length === 0) {
    const tokens = `${foco} ${tema}`
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length >= 5 && !['sobre', 'agudo', 'aguda', 'cronico', 'cronica', 'geral', 'clinica', 'doenca', 'sindrome'].includes(w));

    const uniqueTokens = Array.from(new Set(tokens)).slice(0, 3);
    if (uniqueTokens.length > 0) {
      const orClause = uniqueTokens.map((t) => `title_ptbr.ilike.%${sanitizePostgrestTerm(t)}%`).join(',');
      const { data: matched } = await supabase
        .from('official_guidelines')
        .select('id')
        .eq('status', 'vigente')
        .or(orClause)
        .limit(3);
      for (const m of matched ?? []) {
        const mid = String((m as { id: string }).id);
        roleById.set(mid, 'secondary');
      }
      ids = Array.from(roleById.keys());
    }
  }

  if (ids.length === 0) return [];

  const { data: guidelines } = await supabase
    .from('official_guidelines')
    .select(
      'id, slug, title_ptbr, organization, edition_year, storage_bucket, storage_ptbr_json_path, storage_original_json_path, images_manifest, status'
    )
    .in('id', ids)
    .eq('status', 'vigente');

  const focoTokens = foco
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(
      (w) =>
        w.length >= 5 &&
        ![
          'sobre',
          'agudo',
          'aguda',
          'cronico',
          'cronica',
          'geral',
          'clinica',
          'doenca',
          'sindrome',
          'sistemica',
          'sistemico',
          'arterial',
          'manejo',
          'tratamento',
          'diagnostico'
        ].includes(w)
    );

  const rawGuidelines = (guidelines ?? []) as Array<Record<string, unknown>>;
  const explicitFocoIds = new Set(focusSpecificRows.map((c) => c.guideline_id));
  const focusMatchedGuidelines =
    focoTokens.length > 0
      ? rawGuidelines.filter((g) => {
          if (explicitFocoIds.has(String(g.id)) && rawGuidelines.length <= 2) {
            return true;
          }
          const hay = `${String(g.title_ptbr ?? '')} ${String(g.slug ?? '')}`
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLowerCase();
          return focoTokens.some((tok) => hay.includes(tok.slice(0, 7)));
        })
      : rawGuidelines;
  const extractLatestYear = (editionYear: unknown): number => {
    const matches = String(editionYear ?? '').match(/\b(19|20)\d{2}\b/g);
    if (!matches || matches.length === 0) return 0;
    return Math.max(...matches.map((y) => Number.parseInt(y, 10)));
  };

  const countFocusHits = (g: Record<string, unknown>): number => {
    const hay = `${String(g.title_ptbr ?? '')} ${String(g.slug ?? '')}`
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
    return focoTokens.reduce((acc, tok) => acc + (hay.includes(tok.slice(0, 7)) ? 1 : 0), 0);
  };

  const selectedGuidelines = [
    ...(focusMatchedGuidelines.length > 0 ? focusMatchedGuidelines : rawGuidelines)
  ].sort((a, b) => {
    const hitDiff = countFocusHits(b) - countFocusHits(a);
    if (hitDiff !== 0) return hitDiff;
    const yearDiff = extractLatestYear(b.edition_year) - extractLatestYear(a.edition_year);
    if (yearDiff !== 0) return yearDiff;
    const roleA = roleById.get(String(a.id)) === 'primary' ? 1 : 0;
    const roleB = roleById.get(String(b.id)) === 'primary' ? 1 : 0;
    return roleB - roleA;
  });

  const results: DossierGuidelineSource[] = [];
  for (let i = 0; i < selectedGuidelines.length; i++) {
    const g = selectedGuidelines[i];
    const id = String(g.id);
    const bucket = String(g.storage_bucket || 'official-guidelines');
    const jsonPath =
      (typeof g.storage_ptbr_json_path === 'string' && g.storage_ptbr_json_path) ||
      (typeof g.storage_original_json_path === 'string' && g.storage_original_json_path) ||
      null;

    let fullTextContent: unknown = null;
    if (jsonPath) {
      const { data: fileBlob } = await supabase.storage.from(bucket).download(jsonPath);
      if (fileBlob) {
        try {
          const text = await fileBlob.text();
          fullTextContent = JSON.parse(text);
        } catch {
          fullTextContent = null;
        }
      }
    }

    results.push({
      id,
      slug: String(g.slug ?? ''),
      titlePtbr: String(g.title_ptbr ?? ''),
      organization: String(g.organization ?? ''),
      editionYear: String(g.edition_year ?? ''),
      coverageRole: i === 0 ? 'primary' : 'secondary',
      storageBucket: bucket,
      jsonPath,
      imagesManifest: g.images_manifest ?? null,
      fullTextContent
    });
  }

  if (results.length === 0) {
    const docsDir = path.resolve(process.cwd(), 'docs');
    if (fs.existsSync(docsDir)) {
      const focoLower = foco.toLowerCase();
      const temaLower = tema.toLowerCase();
      const files = fs.readdirSync(docsDir).filter((f) => f.endsWith('.md'));
      for (const file of files) {
        const fullPath = path.join(docsDir, file);
        const stat = fs.statSync(fullPath);
        if (stat.size > 800 * 1024) continue;
        const raw = fs.readFileSync(fullPath, 'utf8');
        const lower = raw.toLowerCase();
        if (lower.includes(focoLower) || lower.includes(temaLower)) {
          results.push({
            id: `legacy-${file.replace('.md', '')}`,
            slug: file.replace('.md', ''),
            titlePtbr: `Diretriz/Material Legado: ${file.replace('.md', '')}`,
            organization: 'Acervo Legado',
            editionYear: 'Legado',
            coverageRole: 'secondary',
            storageBucket: 'local-docs',
            jsonPath: fullPath,
            imagesManifest: null,
            fullTextContent: raw.slice(0, 28000)
          });
          if (results.length >= 2) break;
        }
      }
    }
  }

  return results.sort((a, b) => (a.coverageRole === 'primary' ? -1 : b.coverageRole === 'primary' ? 1 : 0));
}

async function main(): Promise<void> {
  loadEnvLocalIfNeeded();
  const args = process.argv.slice(2);
  const slugIdx = args.indexOf('--focus-slug');
  const focusSlug = slugIdx >= 0 ? args[slugIdx + 1] : '';
  if (!focusSlug) {
    throw new Error('Uso obrigatório: --focus-slug <material_slug>');
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secretKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !secretKey) {
    throw new Error('NEXT_PUBLIC_SUPABASE_URL e SUPABASE_SECRET_KEY são obrigatórios.');
  }

  const supabase = createClient(supabaseUrl, secretKey, {
    auth: { persistSession: false }
  });

  const { data: focusRow } = await supabase
    .from('taxonomy_nodes')
    .select('node_key, especialidade, tema, foco, material_slug')
    .eq('level', 3)
    .or(`material_slug.eq.${focusSlug},slug.eq.${focusSlug}`)
    .maybeSingle();

  if (!focusRow) {
    throw new Error(`Foco "${focusSlug}" não encontrado em taxonomy_nodes.`);
  }

  const { data: snap } = await supabase
    .from('recurrence_snapshots')
    .select('id')
    .eq('status', 'certified')
    .order('certified_at', { ascending: false, nullsFirst: false })
    .limit(1)
    .maybeSingle();

  if (!snap) throw new Error('Nenhum snapshot certified encontrado.');

  const { data: subNodes } = await supabase
    .from('taxonomy_nodes')
    .select('node_key, label, order_index')
    .eq('parent_key', focusRow.node_key)
    .eq('is_active', true)
    .order('order_index', { ascending: true });

  const subKeys = ((subNodes ?? []) as Array<{ node_key: string }>).map((n) => n.node_key);

  const [l4MetricsRes, l5NodesRes, l5MetricsRes, questions, guidelines] = await Promise.all([
    supabase
      .from('recurrence_metrics')
      .select('node_key, question_count, pct_within_parent, heat_score, priority_tier')
      .eq('snapshot_id', snap.id)
      .eq('scope_type', 'general')
      .eq('institution_key', '__ALL__')
      .eq('modalidade', 'ALL')
      .in('node_key', subKeys),
    supabase
      .from('taxonomy_nodes')
      .select('node_key, parent_key, label')
      .in('parent_key', subKeys)
      .eq('is_active', true),
    supabase
      .from('recurrence_metrics')
      .select('node_key, parent_key, question_count, pct_within_parent, heat_score')
      .eq('snapshot_id', snap.id)
      .eq('scope_type', 'general')
      .eq('institution_key', '__ALL__')
      .eq('modalidade', 'ALL')
      .in('parent_key', subKeys),
    fetchFocusQuestionsFromCanonicalViews(supabase, focusRow.foco),
    fetchFocusGuidelines(supabase, focusRow.especialidade, focusRow.tema, focusRow.foco)
  ]);

  const l4MetricByKey = new Map(
    ((l4MetricsRes.data ?? []) as Array<Record<string, unknown>>).map((m) => [
      String(m.node_key),
      m
    ])
  );
  const l5LabelByKey = new Map(
    ((l5NodesRes.data ?? []) as Array<{ node_key: string; label: string }>).map((n) => [
      n.node_key,
      n.label
    ])
  );
  const l5ByParent = new Map<string, SubfocoMetricInput['subSubfocos']>();
  for (const m of (l5MetricsRes.data ?? []) as Array<Record<string, unknown>>) {
    const pKey = String(m.parent_key ?? '');
    if (!pKey) continue;
    const list = l5ByParent.get(pKey) ?? [];
    const nKey = String(m.node_key);
    list.push({
      nodeKey: nKey,
      label: l5LabelByKey.get(nKey) ?? nKey,
      questionCount: Number(m.question_count ?? 0),
      pctWithinParent: Number(m.pct_within_parent ?? 0),
      heatScore: Number(m.heat_score ?? 0)
    });
    l5ByParent.set(pKey, list);
  }

  const subfocoInputs: SubfocoMetricInput[] = (
    (subNodes ?? []) as Array<{ node_key: string; label: string; order_index: number }>
  ).map((sf) => {
    const m = l4MetricByKey.get(sf.node_key);
    return {
      nodeKey: sf.node_key,
      label: sf.label,
      orderIndex: sf.order_index,
      questionCount: Number(m?.question_count ?? 0),
      pctWithinParent: Number(m?.pct_within_parent ?? 0),
      heatScore: Number(m?.heat_score ?? 0),
      priorityTier: String(m?.priority_tier ?? 'baixa'),
      subSubfocos: l5ByParent.get(sf.node_key) ?? []
    };
  });

  const chapters = buildOrderedSubfocusChapters({
    subfocos: subfocoInputs,
    questions
  });

  const buildGuidelineAudit = (): DossierGuidelineAudit => {
    const primary = guidelines[0] ?? null;
    const targetExpectation = `Diretriz oficial específica e mais recente para "${focusRow.foco}" (${focusRow.tema}), com texto integral (≥ 15.000 chars e ≥ 4 seções).`;

    if (!primary) {
      return {
        status: 'missing',
        targetExpectation,
        foundCount: 0,
        primaryGuideline: null,
        warnings: [`Nenhuma diretriz oficial vinculada ao foco "${focusRow.foco}".`]
      };
    }

    const rawObj = primary.fullTextContent as
      | { character_count?: number; sections?: unknown[] }
      | string
      | null;
    const charCount =
      typeof rawObj === 'string'
        ? rawObj.length
        : typeof rawObj?.character_count === 'number' && rawObj.character_count > 0
          ? rawObj.character_count
          : JSON.stringify(rawObj ?? '').length;
    const sectionCount =
      rawObj && typeof rawObj === 'object' && Array.isArray(rawObj.sections)
        ? rawObj.sections.length
        : 0;

    const norm = (s: string) =>
      s
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();
    const focoTokens = norm(String(focusRow.foco))
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length >= 4);
    const hay = norm(`${primary.titlePtbr} ${primary.slug}`);
    const matchesFocus =
      focoTokens.length === 0 || focoTokens.some((tok) => hay.includes(tok.slice(0, 6)));

    const warnings: string[] = [];
    let status: DossierGuidelineAudit['status'] = 'ok';
    if (charCount < 15000 || sectionCount < 4) {
      status = 'partial_or_stub';
      warnings.push(
        `Diretriz principal incompleta (${charCount} chars, ${sectionCount} seções — mínimo recomendado: 15.000 chars e 4 seções).`
      );
    }
    if (!matchesFocus) {
      if (status === 'ok') status = 'mismatch';
      warnings.push(
        `Título/slug da diretriz principal ("${primary.titlePtbr}") não referencia diretamente o foco "${focusRow.foco}".`
      );
    }

    return {
      status,
      targetExpectation,
      foundCount: guidelines.length,
      primaryGuideline: {
        slug: primary.slug,
        titlePtbr: primary.titlePtbr,
        editionYear: primary.editionYear,
        charCount,
        sectionCount,
        matchesFocus
      },
      warnings
    };
  };

  const guidelineAudit = buildGuidelineAudit();

  const dossier: FocusProductionDossier = {
    generatedAt: new Date().toISOString(),
    focusSlug: String(focusRow.material_slug || focusSlug),
    focusKey: buildFocusKey(focusRow.especialidade, focusRow.tema, focusRow.foco),
    especialidade: String(focusRow.especialidade),
    tema: String(focusRow.tema),
    foco: String(focusRow.foco),
    totalQuestionsInFocus: questions.length,
    guidelines,
    guidelineAudit,
    chapters
  };

  const outPath = path.resolve(
    process.cwd(),
    'data',
    'production_dossiers',
    `${dossier.focusSlug}.json`
  );
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(dossier, null, 2), 'utf8');

  console.log(
    `[dossier] Gerado: ${outPath}\n` +
      `  Questões: ${dossier.totalQuestionsInFocus} | Diretrizes: ${dossier.guidelines.length} | Capítulos (ordem lógica): ${dossier.chapters.length}`
  );
  console.log(
    `[dossier][PROTOCOLO DIRETRIZ] status=${guidelineAudit.status} | base="${guidelineAudit.primaryGuideline?.titlePtbr ?? 'NENHUMA'}" (${guidelineAudit.primaryGuideline?.charCount ?? 0} chars, ${guidelineAudit.primaryGuideline?.sectionCount ?? 0} seções) | aderente_ao_foco=${guidelineAudit.primaryGuideline?.matchesFocus ?? false}`
  );
  if (guidelineAudit.warnings.length > 0) {
    console.warn(`[dossier][ALERTA DIRETRIZ] ${guidelineAudit.warnings.join(' | ')}`);
  }
}

main().catch((err) => {
  console.error('[dossier] FALHA:', err?.message || err);
  process.exit(1);
});
