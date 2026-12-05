import crypto from 'node:crypto';
import { CANONICAL_BANCAS_DIRECTORY } from '@/data/canonicalBancasDirectory';
import type {
  DifficultyBreakdown,
  InstitutionRecurrenceProfileRecord,
  InstitutionSimilarityRecord,
  InstitutionTopNodeSummary,
  RecurrenceMetricRecord,
  RecurrenceModalidade,
  RecurrenceScopeType,
  TaxonomyLevel,
  TaxonomyNodeRecord,
  YearlyQuestionCounts
} from '@/types/recurrenceMap';
import {
  buildInstitutionSimilarityMatrix,
  type InstitutionVectorInput
} from '@/utils/institutionSimilarityMath';
import { resolveInstitution } from '@/utils/institutionResolver';
import { normalizeTaxonomyLabel } from '@/utils/materialsTaxonomy';
import {
  allocateHareNiemeyerPercentages,
  calculateTemporalWeight,
  classifyPriorityTier,
  classifyRecurrenceTrend,
  computeHeatScores,
  isReliableSample
} from '@/utils/recurrenceMath';
import {
  buildCanonicalTaxonomyNodes,
  buildTaxonomyNodeKey
} from '@/utils/recurrenceTaxonomyBuilder';

export interface RawCensusQuestion {
  id?: string | null;
  especialidade?: string | null;
  tema?: string | null;
  foco?: string | null;
  subfoco?: string | null;
  sub_subfoco?: string | null;
  institution?: string | null;
  banca?: string | null;
  year?: number | null;
  modalidade?: string | null;
  difficulty?: string | null;
  is_anulada?: boolean | null;
}

export interface CensusAggregationResult {
  totalQuestionsScanned: number;
  matchedLevel1Count: number;
  unmatchedCount: number;
  yearMin: number | null;
  yearMax: number | null;
  institutionsCount: number;
  metrics: RecurrenceMetricRecord[];
  profiles: InstitutionRecurrenceProfileRecord[];
  similarities: InstitutionSimilarityRecord[];
  auditHash: string;
}

interface NodeAccumulator {
  count: number;
  weightedScore: number;
  byYear: YearlyQuestionCounts;
  difficulty: DifficultyBreakdown;
}

interface ScopeAccumulator {
  scopeType: RecurrenceScopeType;
  institutionKey: string;
  modalidade: RecurrenceModalidade;
  totalQuestions: number;
  yearMin: number | null;
  yearMax: number | null;
  byYear: YearlyQuestionCounts;
  nodes: Map<string, NodeAccumulator>;
}

const DIRECTORY_BY_SIGLA = new Map(
  CANONICAL_BANCAS_DIRECTORY.map((b) => [b.sigla.toUpperCase(), b])
);

function normalizeModalidadeValue(raw: string | null | undefined): RecurrenceModalidade {
  const m = String(raw || '').trim();
  if (m === 'R+' || m.startsWith('R+')) return 'R+';
  if (m.toLowerCase().includes('revalida')) return 'Revalida';
  if (m === 'Título de Especialista' || m.startsWith('Título') || m.startsWith('Titulo')) {
    return 'Título de Especialista';
  }
  return 'Acesso Direto';
}

function normalizeInstitutionKey(q: RawCensusQuestion): string | null {
  const raw = (q.institution || q.banca || '').trim();
  if (!raw || /^outr[ao]s?$/i.test(raw)) return null;
  const upperRaw = raw.toUpperCase();
  if (DIRECTORY_BY_SIGLA.has(upperRaw)) return upperRaw;

  const resolved = resolveInstitution(raw);
  if (resolved?.shortName) {
    const upperShort = resolved.shortName.toUpperCase();
    if (DIRECTORY_BY_SIGLA.has(upperShort)) return upperShort;
    return upperShort;
  }
  return upperRaw;
}

function normalizeDifficultyKey(raw: string | null | undefined): keyof DifficultyBreakdown {
  const norm = normalizeTaxonomyLabel(String(raw || ''));
  if (norm === 'facil') return 'Fácil';
  if (norm === 'dificil') return 'Difícil';
  return 'Médio';
}

function createScopeAcc(
  scopeType: RecurrenceScopeType,
  institutionKey: string,
  modalidade: RecurrenceModalidade
): ScopeAccumulator {
  return {
    scopeType,
    institutionKey,
    modalidade,
    totalQuestions: 0,
    yearMin: null,
    yearMax: null,
    byYear: {},
    nodes: new Map()
  };
}

function addQuestionToScope(
  scope: ScopeAccumulator,
  matchedNodeKeys: string[],
  year: number | null | undefined,
  difficulty: keyof DifficultyBreakdown
): void {
  scope.totalQuestions += 1;
  const weight = calculateTemporalWeight(year);
  if (typeof year === 'number' && Number.isFinite(year) && year > 1900 && year < 2100) {
    const yr = Math.floor(year);
    const yrKey = String(yr);
    scope.byYear[yrKey] = (scope.byYear[yrKey] ?? 0) + 1;
    scope.yearMin = scope.yearMin === null ? yr : Math.min(scope.yearMin, yr);
    scope.yearMax = scope.yearMax === null ? yr : Math.max(scope.yearMax, yr);
  }

  for (const nodeKey of matchedNodeKeys) {
    let acc = scope.nodes.get(nodeKey);
    if (!acc) {
      acc = { count: 0, weightedScore: 0, byYear: {}, difficulty: {} };
      scope.nodes.set(nodeKey, acc);
    }
    acc.count += 1;
    acc.weightedScore += weight;
    acc.difficulty[difficulty] = (acc.difficulty[difficulty] ?? 0) + 1;
    if (typeof year === 'number' && Number.isFinite(year) && year > 1900 && year < 2100) {
      const yrKey = String(Math.floor(year));
      acc.byYear[yrKey] = (acc.byYear[yrKey] ?? 0) + 1;
    }
  }
}

export function aggregateRecurrenceCensus(
  questions: RawCensusQuestion[],
  snapshotId: string
): CensusAggregationResult {
  const { nodes: taxonomyNodes } = buildCanonicalTaxonomyNodes();
  const nodeByKey = new Map<string, TaxonomyNodeRecord>(
    taxonomyNodes.map((n) => [n.nodeKey, n])
  );
  const labelsByNodeKey = new Map<string, string>(
    taxonomyNodes.map((n) => [n.nodeKey, n.label])
  );

  // Índices de compatibilidade para especialidade legada "Ginecologia e Obstetrícia"
  const temaToGoSpecialty = new Map<string, string>();
  for (const n of taxonomyNodes) {
    if (n.level === 2 && (n.especialidade === 'Ginecologia' || n.especialidade === 'Obstetrícia')) {
      temaToGoSpecialty.set(normalizeTaxonomyLabel(n.label), n.especialidade);
    }
  }

  const scopes = new Map<string, ScopeAccumulator>();
  const getOrCreateScope = (
    scopeType: RecurrenceScopeType,
    institutionKey: string,
    modalidade: RecurrenceModalidade
  ): ScopeAccumulator => {
    const k = `${scopeType}::${institutionKey}::${modalidade}`;
    let existing = scopes.get(k);
    if (!existing) {
      existing = createScopeAcc(scopeType, institutionKey, modalidade);
      scopes.set(k, existing);
    }
    return existing;
  };

  let totalQuestionsScanned = 0;
  let matchedLevel1Count = 0;
  let unmatchedCount = 0;
  let globalYearMin: number | null = null;
  let globalYearMax: number | null = null;
  const seenInstitutions = new Set<string>();

  for (const q of questions) {
    if (q.is_anulada === true) continue;
    totalQuestionsScanned += 1;

    let esp = (q.especialidade || '').trim();
    const tema = (q.tema || '').trim();
    const foco = (q.foco || '').trim();
    const subfoco = (q.subfoco || '').trim();
    const subSubfoco = (q.sub_subfoco || '').trim();

    if (normalizeTaxonomyLabel(esp) === 'ginecologia e obstetricia' && tema) {
      esp = temaToGoSpecialty.get(normalizeTaxonomyLabel(tema)) ?? esp;
    }

    const matchedKeys: string[] = [];
    if (esp) {
      const k1 = buildTaxonomyNodeKey(1, [esp]);
      if (nodeByKey.has(k1)) {
        matchedKeys.push(k1);
        if (tema) {
          const k2 = buildTaxonomyNodeKey(2, [esp, tema]);
          if (nodeByKey.has(k2)) {
            matchedKeys.push(k2);
            if (foco) {
              const k3 = buildTaxonomyNodeKey(3, [esp, tema, foco]);
              if (nodeByKey.has(k3)) {
                matchedKeys.push(k3);
                if (subfoco) {
                  const k4 = buildTaxonomyNodeKey(4, [esp, tema, foco, subfoco]);
                  if (nodeByKey.has(k4)) {
                    matchedKeys.push(k4);
                    if (subSubfoco) {
                      const k5 = buildTaxonomyNodeKey(5, [esp, tema, foco, subfoco, subSubfoco]);
                      if (nodeByKey.has(k5)) matchedKeys.push(k5);
                    }
                  }
                }
              }
            }
          }
        }
      }
    }

    if (matchedKeys.length > 0) matchedLevel1Count += 1;
    else unmatchedCount += 1;

    if (typeof q.year === 'number' && Number.isFinite(q.year) && q.year > 1900 && q.year < 2100) {
      const yr = Math.floor(q.year);
      globalYearMin = globalYearMin === null ? yr : Math.min(globalYearMin, yr);
      globalYearMax = globalYearMax === null ? yr : Math.max(globalYearMax, yr);
    }

    const mod = normalizeModalidadeValue(q.modalidade);
    const diff = normalizeDifficultyKey(q.difficulty);
    const instKey = normalizeInstitutionKey(q);

    addQuestionToScope(getOrCreateScope('general', '__ALL__', 'ALL'), matchedKeys, q.year, diff);
    addQuestionToScope(getOrCreateScope('general', '__ALL__', mod), matchedKeys, q.year, diff);

    if (instKey) {
      seenInstitutions.add(instKey);
      addQuestionToScope(getOrCreateScope('institution', instKey, 'ALL'), matchedKeys, q.year, diff);
      addQuestionToScope(getOrCreateScope('institution', instKey, mod), matchedKeys, q.year, diff);
    }
  }

  const metrics: RecurrenceMetricRecord[] = [];
  const profiles: InstitutionRecurrenceProfileRecord[] = [];
  const similarityBuckets = new Map<string, InstitutionVectorInput[]>();

  for (const scope of scopes.values()) {
    const scopeMetrics: RecurrenceMetricRecord[] = [];

    for (const level of [1, 2, 3, 4, 5] as TaxonomyLevel[]) {
      const levelEntries = Array.from(scope.nodes.entries()).filter(
        ([nodeKey]) => nodeByKey.get(nodeKey)?.level === level
      );
      if (levelEntries.length === 0) continue;

      const heatScores = computeHeatScores(
        levelEntries.map(([key, acc]) => ({
          key,
          weightedScore: acc.weightedScore,
          count: acc.count
        }))
      );

      // Agrupar irmãos por parentKey para fechamento Hare-Niemeyer em 100.00%
      const byParent = new Map<string, Array<[string, NodeAccumulator]>>();
      for (const entry of levelEntries) {
        const pKey = nodeByKey.get(entry[0])?.parentKey ?? '__ROOT__';
        const list = byParent.get(pKey) ?? [];
        list.push(entry);
        byParent.set(pKey, list);
      }

      for (const [parentGroupKey, siblings] of byParent.entries()) {
        const parentTotal =
          parentGroupKey === '__ROOT__'
            ? scope.totalQuestions
            : scope.nodes.get(parentGroupKey)?.count ?? 0;

        const pctMap = allocateHareNiemeyerPercentages(
          siblings.map(([key, acc]) => ({
            key,
            count: acc.count,
            weightedScore: acc.weightedScore
          }))
        );

        const reliableDenominator = isReliableSample(
          parentTotal > 0 ? parentTotal : scope.totalQuestions
        );

        for (const [nodeKey, acc] of siblings) {
          const node = nodeByKey.get(nodeKey)!;
          const heatScore = heatScores.get(nodeKey) ?? 0;
          const pctOfScope =
            scope.totalQuestions > 0
              ? Number(((acc.count / scope.totalQuestions) * 100).toFixed(3))
              : 0;

          const metric: RecurrenceMetricRecord = {
            snapshotId,
            scopeType: scope.scopeType,
            institutionKey: scope.institutionKey,
            modalidade: scope.modalidade,
            nodeKey,
            level,
            parentKey: node.parentKey,
            questionCount: acc.count,
            parentTotalQuestions: parentTotal,
            scopeTotalQuestions: scope.totalQuestions,
            pctWithinParent: pctMap.get(nodeKey) ?? 0,
            pctOfScope,
            weightedScore: Number(acc.weightedScore.toFixed(3)),
            heatScore,
            priorityTier: classifyPriorityTier(heatScore, acc.count),
            trend: classifyRecurrenceTrend(acc.byYear, acc.count),
            isReliableSample: reliableDenominator && isReliableSample(acc.count),
            byYear: acc.byYear,
            difficultyBreakdown: acc.difficulty
          };
          scopeMetrics.push(metric);
          metrics.push(metric);
        }
      }
    }

    if (scope.scopeType === 'institution') {
      const topByLevel = (lvl: TaxonomyLevel): InstitutionTopNodeSummary[] =>
        scopeMetrics
          .filter((m) => m.level === lvl)
          .sort((a, b) => b.questionCount - a.questionCount || b.heatScore - a.heatScore)
          .slice(0, 5)
          .map((m) => ({
            nodeKey: m.nodeKey,
            label: labelsByNodeKey.get(m.nodeKey) ?? m.nodeKey,
            questionCount: m.questionCount,
            pctOfScope: m.pctOfScope,
            heatScore: m.heatScore
          }));

      const dir = DIRECTORY_BY_SIGLA.get(scope.institutionKey);
      const resolved = resolveInstitution(scope.institutionKey);

      profiles.push({
        snapshotId,
        institutionKey: scope.institutionKey,
        modalidade: scope.modalidade,
        institutionName: dir?.nome ?? resolved?.name ?? scope.institutionKey,
        uf: dir?.uf ?? resolved?.state ?? null,
        macrorregiao: dir?.macrorregiao ?? null,
        bancaOrganizadora: dir?.bancaOrganizadora ?? null,
        totalQuestions: scope.totalQuestions,
        yearMin: scope.yearMin,
        yearMax: scope.yearMax,
        byYear: scope.byYear,
        topEspecialidades: topByLevel(1),
        topTemas: topByLevel(2),
        topFocos: topByLevel(3),
        isReliableSample: isReliableSample(scope.totalQuestions)
      });

      for (const compLevel of [2, 3] as const) {
        const weightsByNode: Record<string, number> = {};
        for (const m of scopeMetrics) {
          if (m.level === compLevel && m.questionCount > 0) {
            weightsByNode[m.nodeKey] = m.weightedScore;
          }
        }
        const bucketKey = `${scope.modalidade}::${compLevel}`;
        const bucket = similarityBuckets.get(bucketKey) ?? [];
        bucket.push({
          institutionKey: scope.institutionKey,
          totalQuestions: scope.totalQuestions,
          weightsByNode
        });
        similarityBuckets.set(bucketKey, bucket);
      }
    }
  }

  const similarities: InstitutionSimilarityRecord[] = [];
  for (const [bucketKey, institutions] of similarityBuckets.entries()) {
    const [modStr, levelStr] = bucketKey.split('::');
    const mod = modStr as RecurrenceModalidade;
    const compLevel = Number(levelStr) as 2 | 3;
    similarities.push(
      ...buildInstitutionSimilarityMatrix({
        snapshotId,
        modalidade: mod,
        comparisonLevel: compLevel,
        institutions,
        labelsByNodeKey
      })
    );
  }

  const auditPayload = JSON.stringify({
    totalQuestionsScanned,
    matchedLevel1Count,
    metricsCount: metrics.length,
    profilesCount: profiles.length,
    similaritiesCount: similarities.length
  });
  const auditHash = crypto.createHash('sha256').update(auditPayload).digest('hex');

  return {
    totalQuestionsScanned,
    matchedLevel1Count,
    unmatchedCount,
    yearMin: globalYearMin,
    yearMax: globalYearMax,
    institutionsCount: seenInstitutions.size,
    metrics,
    profiles,
    similarities,
    auditHash
  };
}
