import type {
  InstitutionSimilarityRecord,
  RecurrenceModalidade,
  SimilarityComparisonLevel,
  SimilarityNodeHighlight
} from '@/types/recurrenceMap';

export const MIN_SIMILARITY_INSTITUTION_QUESTIONS = 30;

export interface InstitutionVectorInput {
  institutionKey: string;
  totalQuestions: number;
  /** Mapa nodeKey -> valor não-negativo (ex: questionCount ou weightedScore) */
  weightsByNode: Record<string, number>;
}

function round4(value: number): number {
  return Number(Math.min(1, Math.max(0, value)).toFixed(4));
}

function round2(value: number): number {
  return Number(value.toFixed(2));
}

function normalizeDistribution(
  weights: Record<string, number>,
  keys: string[]
): Map<string, number> {
  const dist = new Map<string, number>();
  let sum = 0;
  for (const k of keys) {
    const v = Math.max(0, weights[k] ?? 0);
    sum += v;
  }
  if (sum <= 0) {
    for (const k of keys) dist.set(k, 0);
    return dist;
  }
  for (const k of keys) {
    dist.set(k, Math.max(0, weights[k] ?? 0) / sum);
  }
  return dist;
}

export function computeCosineSimilarity(
  distA: Map<string, number>,
  distB: Map<string, number>,
  keys: string[]
): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;

  for (const k of keys) {
    const a = distA.get(k) ?? 0;
    const b = distB.get(k) ?? 0;
    dot += a * b;
    normA += a * a;
    normB += b * b;
  }

  if (normA <= 0 || normB <= 0) return 0;
  return round4(dot / (Math.sqrt(normA) * Math.sqrt(normB)));
}

/**
 * Similaridade baseada na divergência de Jensen-Shannon (base 2):
 * JSD(P, Q) ∈ [0, 1] -> JS_sim = 1 - sqrt(JSD(P, Q)) ∈ [0, 1].
 */
export function computeJensenShannonSimilarity(
  distA: Map<string, number>,
  distB: Map<string, number>,
  keys: string[]
): number {
  let jsd = 0;
  for (const k of keys) {
    const p = distA.get(k) ?? 0;
    const q = distB.get(k) ?? 0;
    const m = 0.5 * (p + q);
    if (m <= 0) continue;
    if (p > 0) jsd += 0.5 * p * Math.log2(p / m);
    if (q > 0) jsd += 0.5 * q * Math.log2(q / m);
  }
  const clampedJsd = Math.min(1, Math.max(0, jsd));
  return round4(1 - Math.sqrt(clampedJsd));
}

export function computeOverlapScore(
  distA: Map<string, number>,
  distB: Map<string, number>,
  keys: string[]
): number {
  let overlap = 0;
  for (const k of keys) {
    overlap += Math.min(distA.get(k) ?? 0, distB.get(k) ?? 0);
  }
  return round4(overlap);
}

export function computeInstitutionPairSimilarity(params: {
  snapshotId: string;
  modalidade: RecurrenceModalidade;
  comparisonLevel: SimilarityComparisonLevel;
  first: InstitutionVectorInput;
  second: InstitutionVectorInput;
  labelsByNodeKey: Map<string, string>;
  topHighlightLimit?: number;
}): InstitutionSimilarityRecord {
  const {
    snapshotId,
    modalidade,
    comparisonLevel,
    first,
    second,
    labelsByNodeKey,
    topHighlightLimit = 5
  } = params;

  const isOrdered = first.institutionKey.localeCompare(second.institutionKey) < 0;
  const instA = isOrdered ? first : second;
  const instB = isOrdered ? second : first;

  const allKeys = Array.from(
    new Set([
      ...Object.keys(instA.weightsByNode),
      ...Object.keys(instB.weightsByNode)
    ])
  ).sort();

  const distA = normalizeDistribution(instA.weightsByNode, allKeys);
  const distB = normalizeDistribution(instB.weightsByNode, allKeys);

  const cosineSimilarity = computeCosineSimilarity(distA, distB, allKeys);
  const jsSimilarity = computeJensenShannonSimilarity(distA, distB, allKeys);
  const overlapScore = computeOverlapScore(distA, distB, allKeys);
  const compositeSimilarity = round4(
    0.45 * cosineSimilarity + 0.35 * jsSimilarity + 0.2 * overlapScore
  );

  const highlights: Array<SimilarityNodeHighlight & { sharedMin: number; absDiff: number }> =
    allKeys.map((nodeKey) => {
      const pctA = round2((distA.get(nodeKey) ?? 0) * 100);
      const pctB = round2((distB.get(nodeKey) ?? 0) * 100);
      return {
        nodeKey,
        label: labelsByNodeKey.get(nodeKey) ?? nodeKey,
        pctA,
        pctB,
        diffPct: round2(pctA - pctB),
        sharedMin: Math.min(pctA, pctB),
        absDiff: Math.abs(pctA - pctB)
      };
    });

  const sharedTopNodes: SimilarityNodeHighlight[] = [...highlights]
    .filter((h) => h.sharedMin > 0)
    .sort((a, b) => b.sharedMin - a.sharedMin || a.nodeKey.localeCompare(b.nodeKey))
    .slice(0, topHighlightLimit)
    .map(({ nodeKey, label, pctA, pctB, diffPct }) => ({
      nodeKey,
      label,
      pctA,
      pctB,
      diffPct
    }));

  const divergentNodes: SimilarityNodeHighlight[] = [...highlights]
    .filter((h) => h.absDiff > 0)
    .sort((a, b) => b.absDiff - a.absDiff || a.nodeKey.localeCompare(b.nodeKey))
    .slice(0, topHighlightLimit)
    .map(({ nodeKey, label, pctA, pctB, diffPct }) => ({
      nodeKey,
      label,
      pctA,
      pctB,
      diffPct
    }));

  return {
    snapshotId,
    modalidade,
    comparisonLevel,
    institutionA: instA.institutionKey,
    institutionB: instB.institutionKey,
    cosineSimilarity,
    jsSimilarity,
    overlapScore,
    compositeSimilarity,
    sharedTopNodes,
    divergentNodes,
    sampleSizeA: instA.totalQuestions,
    sampleSizeB: instB.totalQuestions
  };
}

/**
 * Gera a matriz triangular superior de similaridade entre todas as instituições elegíveis
 * (com totalQuestions >= minSample).
 */
export function buildInstitutionSimilarityMatrix(params: {
  snapshotId: string;
  modalidade: RecurrenceModalidade;
  comparisonLevel: SimilarityComparisonLevel;
  institutions: InstitutionVectorInput[];
  labelsByNodeKey: Map<string, string>;
  minSample?: number;
}): InstitutionSimilarityRecord[] {
  const minSample = params.minSample ?? MIN_SIMILARITY_INSTITUTION_QUESTIONS;
  const eligible = params.institutions
    .filter((inst) => inst.totalQuestions >= minSample)
    .sort((a, b) => a.institutionKey.localeCompare(b.institutionKey));

  const records: InstitutionSimilarityRecord[] = [];
  for (let i = 0; i < eligible.length; i += 1) {
    for (let j = i + 1; j < eligible.length; j += 1) {
      records.push(
        computeInstitutionPairSimilarity({
          snapshotId: params.snapshotId,
          modalidade: params.modalidade,
          comparisonLevel: params.comparisonLevel,
          first: eligible[i],
          second: eligible[j],
          labelsByNodeKey: params.labelsByNodeKey
        })
      );
    }
  }

  return records;
}
