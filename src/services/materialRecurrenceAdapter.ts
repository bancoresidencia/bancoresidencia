import { getSupabaseAdmin } from '@/lib/supabase/adminClient';
import type {
  BancaPatternDetail,
  FocusExamAnalytics,
  RecurrenceSliceItem,
  SubSubfocoPointItem
} from '@/types/analytics';
import type { RecurrenceModalidade } from '@/types/recurrenceMap';
import {
  getLatestCertifiedSnapshot,
  mapMetricRow,
  mapTaxonomyNodeRow
} from '@/services/recurrenceMapService';

const SLICE_PALETTE = ['#3B82F6', '#10B981', '#EC4899', '#8B5CF6', '#F59E0B', '#06B6D4'];

interface InsightDbRow {
  node_key: string;
  institution_key: string;
  focus_explanation: string;
  how_it_charges: string;
  trap_alert: string | null;
}

interface LegacySliceLike {
  name?: string;
  focusExplanation?: string;
  takeaway?: string;
  bancaPatterns?: Record<string, string | BancaPatternDetail>;
}

function normLabel(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function extractLegacySlices(legacyAnalytics?: Record<string, unknown> | null): LegacySliceLike[] {
  if (!legacyAnalytics) return [];
  const raw = legacyAnalytics.donutSlices;
  if (!Array.isArray(raw)) return [];
  return raw as LegacySliceLike[];
}

export async function getFocusRecurrenceForMaterial(
  materialSlug: string,
  modalidade: RecurrenceModalidade = 'ALL',
  legacyAnalytics?: Record<string, unknown> | null
): Promise<FocusExamAnalytics | null> {
  const snapshot = await getLatestCertifiedSnapshot();
  if (!snapshot || snapshot.totalQuestionsScanned === 0) return null;

  const supabase = getSupabaseAdmin();
  const { data: focusRow } = await supabase
    .from('taxonomy_nodes')
    .select('*')
    .eq('level', 3)
    .eq('material_slug', materialSlug)
    .maybeSingle();

  if (!focusRow) return null;
  const focusNode = mapTaxonomyNodeRow(focusRow as unknown as Parameters<typeof mapTaxonomyNodeRow>[0]);

  const [focusMetricRes, subfocoNodesRes, subfocoMetricsRes, instFocusRes, instSubfocoRes] =
    await Promise.all([
      supabase
        .from('recurrence_metrics')
        .select('*')
        .eq('snapshot_id', snapshot.id)
        .eq('scope_type', 'general')
        .eq('institution_key', '__ALL__')
        .eq('modalidade', modalidade)
        .eq('node_key', focusNode.nodeKey)
        .maybeSingle(),
      supabase
        .from('taxonomy_nodes')
        .select('*')
        .eq('parent_key', focusNode.nodeKey)
        .eq('is_active', true)
        .order('order_index', { ascending: true }),
      supabase
        .from('recurrence_metrics')
        .select('*')
        .eq('snapshot_id', snapshot.id)
        .eq('scope_type', 'general')
        .eq('institution_key', '__ALL__')
        .eq('modalidade', modalidade)
        .eq('parent_key', focusNode.nodeKey),
      supabase
        .from('recurrence_metrics')
        .select('*')
        .eq('snapshot_id', snapshot.id)
        .eq('scope_type', 'institution')
        .eq('modalidade', modalidade)
        .eq('node_key', focusNode.nodeKey),
      supabase
        .from('recurrence_metrics')
        .select('*')
        .eq('snapshot_id', snapshot.id)
        .eq('scope_type', 'institution')
        .eq('modalidade', modalidade)
        .eq('parent_key', focusNode.nodeKey)
    ]);

  const focusMetric = focusMetricRes.data
    ? mapMetricRow(focusMetricRes.data as unknown as Parameters<typeof mapMetricRow>[0])
    : null;
  if (!focusMetric || focusMetric.questionCount === 0) return null;

  const subNodes = ((subfocoNodesRes.data ?? []) as unknown[]).map((r) =>
    mapTaxonomyNodeRow(r as Parameters<typeof mapTaxonomyNodeRow>[0])
  );
  const subLabelByKey = new Map(subNodes.map((n) => [n.nodeKey, n.label]));
  const subfocoKeys = subNodes.map((n) => n.nodeKey);

  // Buscar Nível 5 (Sub-subfocos) e Insights qualitativos em paralelo
  const [l5NodesRes, l5GeneralMetricsRes, l5InstMetricsRes, insightsRes] =
    subfocoKeys.length > 0
      ? await Promise.all([
          supabase
            .from('taxonomy_nodes')
            .select('node_key, parent_key, label, order_index')
            .in('parent_key', subfocoKeys)
            .eq('is_active', true),
          supabase
            .from('recurrence_metrics')
            .select('node_key, parent_key, question_count, pct_within_parent')
            .eq('snapshot_id', snapshot.id)
            .eq('scope_type', 'general')
            .eq('institution_key', '__ALL__')
            .eq('modalidade', modalidade)
            .in('parent_key', subfocoKeys),
          supabase
            .from('recurrence_metrics')
            .select('institution_key, node_key, parent_key, question_count, pct_within_parent')
            .eq('snapshot_id', snapshot.id)
            .eq('scope_type', 'institution')
            .eq('modalidade', modalidade)
            .in('parent_key', subfocoKeys),
          supabase
            .from('focus_recurrence_insights')
            .select('node_key, institution_key, focus_explanation, how_it_charges, trap_alert')
            .in('node_key', subfocoKeys)
            .eq('status', 'certified')
            .then(
              (res) => res,
              () => ({ data: null })
            )
        ])
      : [{ data: [] }, { data: [] }, { data: [] }, { data: [] }];

  const l5LabelByKey = new Map<string, string>();
  for (const row of (l5NodesRes.data ?? []) as Array<{ node_key: string; label: string }>) {
    l5LabelByKey.set(row.node_key, row.label);
  }

  const l5GeneralBySubfoco = new Map<string, SubSubfocoPointItem[]>();
  for (const row of (l5GeneralMetricsRes.data ?? []) as Array<{
    node_key: string;
    parent_key: string | null;
    question_count: number;
    pct_within_parent: number;
  }>) {
    if (!row.parent_key || row.question_count <= 0) continue;
    const list = l5GeneralBySubfoco.get(row.parent_key) ?? [];
    list.push({
      name: l5LabelByKey.get(row.node_key) ?? row.node_key,
      questionCount: row.question_count,
      percentage: Number(row.pct_within_parent)
    });
    l5GeneralBySubfoco.set(row.parent_key, list);
  }
  for (const list of l5GeneralBySubfoco.values()) {
    list.sort((a, b) => b.questionCount - a.questionCount);
  }

  const l5InstByKey = new Map<string, SubSubfocoPointItem[]>();
  for (const row of (l5InstMetricsRes.data ?? []) as Array<{
    institution_key: string;
    node_key: string;
    parent_key: string | null;
    question_count: number;
    pct_within_parent: number;
  }>) {
    if (!row.parent_key || row.question_count <= 0) continue;
    const mapKey = `${row.institution_key}::${row.parent_key}`;
    const list = l5InstByKey.get(mapKey) ?? [];
    list.push({
      name: l5LabelByKey.get(row.node_key) ?? row.node_key,
      questionCount: row.question_count,
      percentage: Number(row.pct_within_parent)
    });
    l5InstByKey.set(mapKey, list);
  }
  for (const list of l5InstByKey.values()) {
    list.sort((a, b) => b.questionCount - a.questionCount);
  }

  const insightsByNode = new Map<string, Map<string, InsightDbRow>>();
  for (const row of ((insightsRes.data ?? []) as unknown[]) as InsightDbRow[]) {
    const byInst = insightsByNode.get(row.node_key) ?? new Map<string, InsightDbRow>();
    byInst.set(row.institution_key, row);
    insightsByNode.set(row.node_key, byInst);
  }

  const legacySlices = extractLegacySlices(legacyAnalytics);
  const findLegacySlice = (label: string): LegacySliceLike | undefined => {
    const target = normLabel(label);
    return legacySlices.find(
      (s) => s.name && (normLabel(s.name) === target || normLabel(s.name).includes(target) || target.includes(normLabel(s.name)))
    );
  };

  // Montar bancaBreakdown por instituição
  const bancaBreakdown: FocusExamAnalytics['bancaBreakdown'] = {};
  const instSubByInst = new Map<string, Array<ReturnType<typeof mapMetricRow>>>();
  for (const rawRow of (instSubfocoRes.data ?? []) as unknown[]) {
    const m = mapMetricRow(rawRow as Parameters<typeof mapMetricRow>[0]);
    const list = instSubByInst.get(m.institutionKey) ?? [];
    list.push(m);
    instSubByInst.set(m.institutionKey, list);
  }

  for (const rawRow of (instFocusRes.data ?? []) as unknown[]) {
    const row = mapMetricRow(rawRow as Parameters<typeof mapMetricRow>[0]);
    if (row.questionCount <= 0) continue;
    const subRows = (instSubByInst.get(row.institutionKey) ?? [])
      .filter((s) => s.questionCount > 0)
      .sort((a, b) => b.questionCount - a.questionCount);
    const diff = row.difficultyBreakdown ?? {};
    const predominantDifficulty: 'Fácil' | 'Médio' | 'Difícil' =
      (diff['Difícil'] ?? 0) > (diff['Médio'] ?? 0) && (diff['Difícil'] ?? 0) >= (diff['Fácil'] ?? 0)
        ? 'Difícil'
        : (diff['Fácil'] ?? 0) > (diff['Médio'] ?? 0)
          ? 'Fácil'
          : 'Médio';
    bancaBreakdown[row.institutionKey] = {
      banca: row.institutionKey,
      totalQuestions: row.questionCount,
      topSubfocos: subRows.map((s) => ({
        subfoco: subLabelByKey.get(s.nodeKey) ?? s.nodeKey,
        questionCount: s.questionCount,
        percentageInBanca: s.pctWithinParent,
        subSubfocos: l5InstByKey.get(`${row.institutionKey}::${s.nodeKey}`) ?? []
      })),
      predominantDifficulty
    };
  }

  // Montar fatias gerais (Todas as bancas)
  const generalMetricsByKey = new Map<string, ReturnType<typeof mapMetricRow>>();
  for (const rawRow of (subfocoMetricsRes.data ?? []) as unknown[]) {
    const m = mapMetricRow(rawRow as Parameters<typeof mapMetricRow>[0]);
    generalMetricsByKey.set(m.nodeKey, m);
  }

  const donutSlices: RecurrenceSliceItem[] = subNodes
    .map((node) => ({ node, metric: generalMetricsByKey.get(node.nodeKey) ?? null }))
    .filter((item) => (item.metric?.questionCount ?? 0) > 0)
    .sort((a, b) => (b.metric?.questionCount ?? 0) - (a.metric?.questionCount ?? 0))
    .map((item, idx) => {
      const m = item.metric!;
      const priority =
        m.priorityTier === 'critica' ? 'Crítica' : m.priorityTier === 'alta' ? 'Alta' : 'Média';
      const trend = m.trend === 'insuficiente' ? 'estavel' : m.trend;
      const legacy = findLegacySlice(item.node.label);
      const nodeInsights = insightsByNode.get(item.node.nodeKey);
      const generalInsight = nodeInsights?.get('__ALL__');

      const bancaPatterns: Record<string, string | BancaPatternDetail> = {
        ...(legacy?.bancaPatterns ?? {})
      };
      if (generalInsight) {
        bancaPatterns['Todas'] = {
          howItCharges: generalInsight.how_it_charges,
          trapAlert: generalInsight.trap_alert ?? undefined
        };
      }
      if (nodeInsights) {
        for (const [instKey, ins] of nodeInsights.entries()) {
          if (instKey === '__ALL__') continue;
          bancaPatterns[instKey] = {
            howItCharges: ins.how_it_charges,
            trapAlert: ins.trap_alert ?? undefined
          };
        }
      }

      return {
        id: idx + 1,
        name: item.node.label,
        shortName: item.node.label.length <= 22 ? item.node.label : `${item.node.label.slice(0, 20)}...`,
        percentage: m.pctWithinParent,
        questionCount: m.questionCount,
        priority,
        color: SLICE_PALETTE[idx % SLICE_PALETTE.length],
        trend,
        takeaway:
          legacy?.takeaway ??
          `Recorrência censitária real (${m.pctWithinParent}% das questões deste foco).`,
        focusExplanation: generalInsight?.focus_explanation ?? legacy?.focusExplanation,
        bancaPatterns: Object.keys(bancaPatterns).length > 0 ? bancaPatterns : undefined,
        subSubfocos: l5GeneralBySubfoco.get(item.node.nodeKey) ?? []
      };
    });

  return {
    id: snapshot.id,
    focusSlug: materialSlug,
    specialty: focusNode.especialidade,
    theme: focusNode.tema ?? '',
    focus: focusNode.foco ?? focusNode.label,
    totalQuestions: focusMetric.questionCount,
    timeframeRange:
      snapshot.yearMin && snapshot.yearMax ? `${snapshot.yearMin}-${snapshot.yearMax}` : '2017-2026',
    version: 1,
    donutSlices,
    bancaBreakdown,
    topTraps: [],
    auditHash: snapshot.auditHash ?? '',
    needsRecalc: false,
    lastRecalculatedAt: snapshot.certifiedAt ?? snapshot.createdAt,
    certifiedAt: snapshot.certifiedAt ?? undefined,
    status: 'certified'
  };
}
