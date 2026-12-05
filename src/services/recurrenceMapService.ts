import { getSupabaseAdmin } from '@/lib/supabase/adminClient';
import { sanitizePostgrestTerm } from '@/utils/security';
import {
  allocateHareNiemeyerPercentages,
  calculateTemporalWeight,
  classifyPriorityTier,
  classifyRecurrenceTrend,
  computeHeatScores,
  isReliableSample
} from '@/utils/recurrenceMath';
import type {
  DifficultyBreakdown,
  InstitutionRecurrenceProfileRecord,
  InstitutionSimilarityPayload,
  InstitutionSimilarityRecord,
  InstitutionTopNodeSummary,
  RecurrenceChildrenPayload,
  RecurrenceMetricRecord,
  RecurrenceModalidade,
  RecurrenceNodeWithMetric,
  RecurrencePriorityTier,
  RecurrenceScopeType,
  RecurrenceSnapshotRecord,
  RecurrenceTrendStatus,
  SimilarityComparisonLevel,
  SimilarityNodeHighlight,
  TaxonomyLevel,
  TaxonomyLevelName,
  TaxonomyNodeRecord,
  YearlyQuestionCounts
} from '@/types/recurrenceMap';

interface SnapshotDbRow {
  id: string;
  run_key: string;
  taxonomy_version: string;
  year_min: number | null;
  year_max: number | null;
  total_questions_scanned: number;
  institutions_count: number;
  status: 'draft' | 'certified' | 'archived';
  audit_hash: string | null;
  notes: string | null;
  created_at: string;
  certified_at: string | null;
}

interface NodeDbRow {
  node_key: string;
  level: TaxonomyLevel;
  level_name: TaxonomyLevelName;
  parent_key: string | null;
  especialidade: string;
  tema: string | null;
  foco: string | null;
  subfoco: string | null;
  sub_subfoco: string | null;
  label: string;
  slug: string;
  material_slug: string | null;
  order_index: number;
  taxonomy_version: string;
  is_active: boolean;
}

interface MetricDbRow {
  snapshot_id: string;
  scope_type: RecurrenceScopeType;
  institution_key: string;
  modalidade: RecurrenceModalidade;
  node_key: string;
  level: TaxonomyLevel;
  parent_key: string | null;
  question_count: number;
  parent_total_questions: number;
  scope_total_questions: number;
  pct_within_parent: number;
  pct_of_scope: number;
  weighted_score: number;
  heat_score: number;
  priority_tier: RecurrencePriorityTier;
  trend: RecurrenceTrendStatus;
  is_reliable_sample: boolean;
  by_year: YearlyQuestionCounts | null;
  difficulty_breakdown: DifficultyBreakdown | null;
}

interface ProfileDbRow {
  snapshot_id: string;
  institution_key: string;
  modalidade: RecurrenceModalidade;
  institution_name: string;
  uf: string | null;
  macrorregiao: string | null;
  banca_organizadora: string | null;
  total_questions: number;
  year_min: number | null;
  year_max: number | null;
  by_year: YearlyQuestionCounts | null;
  top_especialidades: InstitutionTopNodeSummary[] | null;
  top_temas: InstitutionTopNodeSummary[] | null;
  top_focos: InstitutionTopNodeSummary[] | null;
  is_reliable_sample: boolean;
}

interface SimilarityDbRow {
  snapshot_id: string;
  modalidade: RecurrenceModalidade;
  comparison_level: SimilarityComparisonLevel;
  institution_a: string;
  institution_b: string;
  cosine_similarity: number;
  js_similarity: number;
  overlap_score: number;
  composite_similarity: number;
  shared_top_nodes: SimilarityNodeHighlight[] | null;
  divergent_nodes: SimilarityNodeHighlight[] | null;
  sample_size_a: number;
  sample_size_b: number;
}

export function mapSnapshotRow(row: SnapshotDbRow): RecurrenceSnapshotRecord {
  return {
    id: row.id,
    runKey: row.run_key,
    taxonomyVersion: row.taxonomy_version,
    yearMin: row.year_min,
    yearMax: row.year_max,
    totalQuestionsScanned: row.total_questions_scanned,
    institutionsCount: row.institutions_count,
    status: row.status,
    auditHash: row.audit_hash,
    notes: row.notes,
    createdAt: row.created_at,
    certifiedAt: row.certified_at
  };
}

export function mapTaxonomyNodeRow(row: NodeDbRow): TaxonomyNodeRecord {
  return {
    nodeKey: row.node_key,
    level: row.level,
    levelName: row.level_name,
    parentKey: row.parent_key,
    especialidade: row.especialidade,
    tema: row.tema,
    foco: row.foco,
    subfoco: row.subfoco,
    subSubfoco: row.sub_subfoco,
    label: row.label,
    slug: row.slug,
    materialSlug: row.material_slug,
    orderIndex: row.order_index,
    taxonomyVersion: row.taxonomy_version,
    isActive: row.is_active
  };
}

export function mapMetricRow(row: MetricDbRow): RecurrenceMetricRecord {
  return {
    snapshotId: row.snapshot_id,
    scopeType: row.scope_type,
    institutionKey: row.institution_key,
    modalidade: row.modalidade,
    nodeKey: row.node_key,
    level: row.level,
    parentKey: row.parent_key,
    questionCount: row.question_count,
    parentTotalQuestions: row.parent_total_questions,
    scopeTotalQuestions: row.scope_total_questions,
    pctWithinParent: Number(row.pct_within_parent),
    pctOfScope: Number(row.pct_of_scope),
    weightedScore: Number(row.weighted_score),
    heatScore: Number(row.heat_score),
    priorityTier: row.priority_tier,
    trend: row.trend,
    isReliableSample: row.is_reliable_sample,
    byYear: row.by_year ?? {},
    difficultyBreakdown: row.difficulty_breakdown ?? {}
  };
}

export function mapProfileRow(row: ProfileDbRow): InstitutionRecurrenceProfileRecord {
  return {
    snapshotId: row.snapshot_id,
    institutionKey: row.institution_key,
    modalidade: row.modalidade,
    institutionName: row.institution_name,
    uf: row.uf,
    macrorregiao: row.macrorregiao,
    bancaOrganizadora: row.banca_organizadora,
    totalQuestions: row.total_questions,
    yearMin: row.year_min,
    yearMax: row.year_max,
    byYear: row.by_year ?? {},
    topEspecialidades: row.top_especialidades ?? [],
    topTemas: row.top_temas ?? [],
    topFocos: row.top_focos ?? [],
    isReliableSample: row.is_reliable_sample
  };
}

export function mapSimilarityRow(row: SimilarityDbRow): InstitutionSimilarityRecord {
  return {
    snapshotId: row.snapshot_id,
    modalidade: row.modalidade,
    comparisonLevel: row.comparison_level,
    institutionA: row.institution_a,
    institutionB: row.institution_b,
    cosineSimilarity: Number(row.cosine_similarity),
    jsSimilarity: Number(row.js_similarity),
    overlapScore: Number(row.overlap_score),
    compositeSimilarity: Number(row.composite_similarity),
    sharedTopNodes: row.shared_top_nodes ?? [],
    divergentNodes: row.divergent_nodes ?? [],
    sampleSizeA: row.sample_size_a,
    sampleSizeB: row.sample_size_b
  };
}

export async function getLatestCertifiedSnapshot(): Promise<RecurrenceSnapshotRecord | null> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('recurrence_snapshots')
    .select('*')
    .eq('status', 'certified')
    .order('certified_at', { ascending: false, nullsFirst: false })
    .limit(1)
    .maybeSingle();

  if (error || !data) return null;
  return mapSnapshotRow(data as unknown as SnapshotDbRow);
}

function mergeNodesWithMetrics(
  nodes: TaxonomyNodeRecord[],
  metrics: MetricDbRow[]
): RecurrenceNodeWithMetric[] {
  const byKey = new Map<string, RecurrenceMetricRecord>();
  for (const row of metrics) {
    byKey.set(row.node_key, mapMetricRow(row));
  }

  return nodes
    .map((node) => ({
      node,
      metric: byKey.get(node.nodeKey) ?? null
    }))
    .sort((a, b) => {
      const countDiff = (b.metric?.questionCount ?? 0) - (a.metric?.questionCount ?? 0);
      if (countDiff !== 0) return countDiff;
      return a.node.orderIndex - b.node.orderIndex;
    });
}

export function filterYearlyCounts(
  byYear: YearlyQuestionCounts,
  yearFrom?: number | null,
  yearTo?: number | null
): { filtered: YearlyQuestionCounts; total: number; weighted: number } {
  const filtered: YearlyQuestionCounts = {};
  let total = 0;
  let weighted = 0;
  for (const [yrStr, count] of Object.entries(byYear)) {
    const yr = Number.parseInt(yrStr, 10);
    if (!Number.isFinite(yr) || count <= 0) continue;
    if (yearFrom != null && yr < yearFrom) continue;
    if (yearTo != null && yr > yearTo) continue;
    filtered[yrStr] = count;
    total += count;
    weighted += count * calculateTemporalWeight(yr);
  }
  return { filtered, total, weighted: Number(weighted.toFixed(3)) };
}

export function applyYearRangeToItems(
  items: RecurrenceNodeWithMetric[],
  yearFrom?: number | null,
  yearTo?: number | null,
  scopeByYear?: YearlyQuestionCounts | null
): RecurrenceNodeWithMetric[] {
  if (yearFrom == null && yearTo == null) return items;

  const scopeInPeriod = scopeByYear
    ? filterYearlyCounts(scopeByYear, yearFrom, yearTo).total
    : null;

  const recomputed = items.map((item) => {
    if (!item.metric) return item;
    const { filtered, total, weighted } = filterYearlyCounts(
      item.metric.byYear,
      yearFrom,
      yearTo
    );
    return {
      node: item.node,
      metric: {
        ...item.metric,
        questionCount: total,
        weightedScore: weighted,
        byYear: filtered,
        scopeTotalQuestions: scopeInPeriod ?? item.metric.scopeTotalQuestions
      }
    };
  });

  // Recalcular pctWithinParent (Hare-Niemeyer por parentKey) e heatScore (por level)
  const byParent = new Map<string, RecurrenceNodeWithMetric[]>();
  const byLevel = new Map<number, RecurrenceNodeWithMetric[]>();
  for (const item of recomputed) {
    if (!item.metric) continue;
    const pKey = item.metric.parentKey ?? '__ROOT__';
    const pList = byParent.get(pKey) ?? [];
    pList.push(item);
    byParent.set(pKey, pList);

    const lList = byLevel.get(item.node.level) ?? [];
    lList.push(item);
    byLevel.set(item.node.level, lList);
  }

  for (const siblings of byParent.values()) {
    const parentSum = siblings.reduce((acc, s) => acc + (s.metric?.questionCount ?? 0), 0);
    const pctMap = allocateHareNiemeyerPercentages(
      siblings.map((s) => ({
        key: s.node.nodeKey,
        count: s.metric?.questionCount ?? 0,
        weightedScore: s.metric?.weightedScore ?? 0
      }))
    );
    for (const s of siblings) {
      if (!s.metric) continue;
      s.metric.parentTotalQuestions = parentSum;
      s.metric.pctWithinParent = pctMap.get(s.node.nodeKey) ?? 0;
    }
  }

  for (const levelItems of byLevel.values()) {
    const heatMap = computeHeatScores(
      levelItems.map((s) => ({
        key: s.node.nodeKey,
        weightedScore: s.metric?.weightedScore ?? 0,
        count: s.metric?.questionCount ?? 0
      }))
    );
    for (const s of levelItems) {
      if (!s.metric) continue;
      const heat = heatMap.get(s.node.nodeKey) ?? 0;
      s.metric.heatScore = heat;
      s.metric.priorityTier = classifyPriorityTier(heat, s.metric.questionCount);
      s.metric.trend = classifyRecurrenceTrend(s.metric.byYear, s.metric.questionCount);
      s.metric.isReliableSample = isReliableSample(s.metric.questionCount);
      s.metric.pctOfScope =
        s.metric.scopeTotalQuestions > 0
          ? Number(((s.metric.questionCount / s.metric.scopeTotalQuestions) * 100).toFixed(3))
          : 0;
    }
  }

  return recomputed.sort((a, b) => {
    const countDiff = (b.metric?.questionCount ?? 0) - (a.metric?.questionCount ?? 0);
    if (countDiff !== 0) return countDiff;
    return a.node.orderIndex - b.node.orderIndex;
  });
}

export async function getRecurrenceOverview(params: {
  scopeType?: RecurrenceScopeType;
  institutionKey?: string;
  modalidade?: RecurrenceModalidade;
  yearFrom?: number | null;
  yearTo?: number | null;
}) {
  const scopeType: RecurrenceScopeType =
    params.scopeType === 'institution' && params.institutionKey ? 'institution' : 'general';
  const institutionKey =
    scopeType === 'institution' ? params.institutionKey!.trim().toUpperCase() : '__ALL__';
  const modalidade: RecurrenceModalidade = params.modalidade ?? 'ALL';

  const supabase = getSupabaseAdmin();
  const snapshot = await getLatestCertifiedSnapshot();

  const { data: espRows } = await supabase
    .from('taxonomy_nodes')
    .select('*')
    .eq('level', 1)
    .eq('is_active', true)
    .order('order_index', { ascending: true });

  const espNodes = ((espRows ?? []) as unknown as NodeDbRow[]).map(mapTaxonomyNodeRow);

  if (!snapshot) {
    return {
      snapshot: null,
      scopeType,
      institutionKey,
      modalidade,
      profile: null,
      availableInstitutions: [],
      especialidades: mergeNodesWithMetrics(espNodes, [])
    };
  }

  const [metricsRes, profilesRes] = await Promise.all([
    supabase
      .from('recurrence_metrics')
      .select('*')
      .eq('snapshot_id', snapshot.id)
      .eq('scope_type', scopeType)
      .eq('institution_key', institutionKey)
      .eq('modalidade', modalidade)
      .eq('level', 1),
    supabase
      .from('institution_recurrence_profiles')
      .select('*')
      .eq('snapshot_id', snapshot.id)
      .eq('modalidade', modalidade)
      .order('total_questions', { ascending: false })
  ]);

  const availableInstitutions = (
    (profilesRes.data ?? []) as unknown as ProfileDbRow[]
  ).map(mapProfileRow);
  const rawProfile =
    scopeType === 'institution'
      ? availableInstitutions.find((p) => p.institutionKey === institutionKey) ?? null
      : null;

  const profile =
    rawProfile && (params.yearFrom != null || params.yearTo != null)
      ? (() => {
          const { filtered, total } = filterYearlyCounts(
            rawProfile.byYear,
            params.yearFrom,
            params.yearTo
          );
          return {
            ...rawProfile,
            totalQuestions: total,
            byYear: filtered,
            isReliableSample: isReliableSample(total)
          };
        })()
      : rawProfile;

  const baseEspecialidades = mergeNodesWithMetrics(
    espNodes,
    (metricsRes.data ?? []) as unknown as MetricDbRow[]
  );

  return {
    snapshot,
    scopeType,
    institutionKey,
    modalidade,
    profile,
    availableInstitutions,
    especialidades: applyYearRangeToItems(
      baseEspecialidades,
      params.yearFrom,
      params.yearTo,
      rawProfile?.byYear ?? null
    )
  };
}

export async function getTaxonomyChildrenMetrics(params: {
  parentKey?: string | null;
  level?: TaxonomyLevel;
  search?: string;
  scopeType?: RecurrenceScopeType;
  institutionKey?: string;
  modalidade?: RecurrenceModalidade;
  yearFrom?: number | null;
  yearTo?: number | null;
  limit?: number;
}): Promise<RecurrenceChildrenPayload> {
  const scopeType: RecurrenceScopeType =
    params.scopeType === 'institution' && params.institutionKey ? 'institution' : 'general';
  const institutionKey =
    scopeType === 'institution' ? params.institutionKey!.trim().toUpperCase() : '__ALL__';
  const modalidade: RecurrenceModalidade = params.modalidade ?? 'ALL';
  const limit = Math.min(250, Math.max(1, params.limit ?? 120));

  const supabase = getSupabaseAdmin();
  const snapshot = await getLatestCertifiedSnapshot();

  let nodeQuery = supabase
    .from('taxonomy_nodes')
    .select('*')
    .eq('is_active', true)
    .order('order_index', { ascending: true })
    .limit(limit);

  if (params.search && params.search.trim().length >= 2) {
    const clean = sanitizePostgrestTerm(params.search.trim());
    if (clean) {
      nodeQuery = nodeQuery.ilike('label', `%${clean}%`);
    }
    if (params.level) {
      nodeQuery = nodeQuery.eq('level', params.level);
    }
  } else if (params.parentKey) {
    nodeQuery = nodeQuery.eq('parent_key', params.parentKey);
  } else {
    nodeQuery = nodeQuery.eq('level', params.level ?? 1);
  }

  const { data: nodeRows } = await nodeQuery;
  const nodes = ((nodeRows ?? []) as unknown as NodeDbRow[]).map(mapTaxonomyNodeRow);

  let parent: TaxonomyNodeRecord | null = null;
  const breadcrumbs: TaxonomyNodeRecord[] = [];
  if (params.parentKey) {
    let currentKey: string | null = params.parentKey;
    while (currentKey) {
      const { data: pRow } = await supabase
        .from('taxonomy_nodes')
        .select('*')
        .eq('node_key', currentKey)
        .maybeSingle();
      if (!pRow) break;
      const mapped = mapTaxonomyNodeRow(pRow as unknown as NodeDbRow);
      if (!parent) parent = mapped;
      breadcrumbs.unshift(mapped);
      currentKey = mapped.parentKey;
    }
  }

  if (!snapshot || nodes.length === 0) {
    return {
      snapshot,
      parent,
      breadcrumbs,
      items: mergeNodesWithMetrics(nodes, [])
    };
  }

  const nodeKeys = nodes.map((n) => n.nodeKey);
  const hasYearFilter = params.yearFrom != null || params.yearTo != null;

  const [metricsRes, profileRes] = await Promise.all([
    supabase
      .from('recurrence_metrics')
      .select('*')
      .eq('snapshot_id', snapshot.id)
      .eq('scope_type', scopeType)
      .eq('institution_key', institutionKey)
      .eq('modalidade', modalidade)
      .in('node_key', nodeKeys),
    hasYearFilter && scopeType === 'institution'
      ? supabase
          .from('institution_recurrence_profiles')
          .select('by_year')
          .eq('snapshot_id', snapshot.id)
          .eq('institution_key', institutionKey)
          .eq('modalidade', modalidade)
          .maybeSingle()
      : Promise.resolve({ data: null })
  ]);

  const baseItems = mergeNodesWithMetrics(
    nodes,
    (metricsRes.data ?? []) as unknown as MetricDbRow[]
  );
  const scopeByYear = (profileRes.data as { by_year?: YearlyQuestionCounts } | null)?.by_year ?? null;

  return {
    snapshot,
    parent,
    breadcrumbs,
    items: applyYearRangeToItems(baseItems, params.yearFrom, params.yearTo, scopeByYear)
  };
}

export async function getInstitutionSimilarityMap(params: {
  institutionKey: string;
  compareWith?: string;
  modalidade?: RecurrenceModalidade;
  comparisonLevel?: SimilarityComparisonLevel;
}): Promise<InstitutionSimilarityPayload> {
  const institutionKey = params.institutionKey.trim().toUpperCase();
  const modalidade: RecurrenceModalidade = params.modalidade ?? 'ALL';
  const comparisonLevel: SimilarityComparisonLevel = params.comparisonLevel === 3 ? 3 : 2;
  const snapshot = await getLatestCertifiedSnapshot();

  if (!snapshot || !institutionKey) {
    return {
      snapshot,
      institutionKey,
      modalidade,
      comparisonLevel,
      similarInstitutions: []
    };
  }

  const supabase = getSupabaseAdmin();
  let query = supabase
    .from('institution_recurrence_similarity')
    .select('*')
    .eq('snapshot_id', snapshot.id)
    .eq('modalidade', modalidade)
    .eq('comparison_level', comparisonLevel);

  if (params.compareWith) {
    const other = params.compareWith.trim().toUpperCase();
    const [a, b] = institutionKey < other ? [institutionKey, other] : [other, institutionKey];
    query = query.eq('institution_a', a).eq('institution_b', b);
  } else {
    query = query
      .or(`institution_a.eq.${sanitizePostgrestTerm(institutionKey)},institution_b.eq.${sanitizePostgrestTerm(institutionKey)}`)
      .order('composite_similarity', { ascending: false })
      .limit(30);
  }

  const { data } = await query;
  const similarInstitutions = ((data ?? []) as unknown as SimilarityDbRow[]).map(mapSimilarityRow);

  return {
    snapshot,
    institutionKey,
    modalidade,
    comparisonLevel,
    similarInstitutions
  };
}

export { getFocusRecurrenceForMaterial } from '@/services/materialRecurrenceAdapter';
