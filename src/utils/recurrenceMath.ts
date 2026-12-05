import type {
  RecurrencePriorityTier,
  RecurrenceTrendStatus,
  YearlyQuestionCounts
} from '@/types/recurrenceMap';

export const MIN_RELIABLE_SAMPLE_SIZE = 6;

export interface HareNiemeyerInput {
  key: string;
  count: number;
  weightedScore?: number;
}

/**
 * Curva temporal progressiva anual (2020–2026+):
 * W(ano) = 1.0 + 0.35 * max(0, ano - 2020)
 * Fallback para ano ausente/inválido: 1.0.
 */
export function calculateTemporalWeight(year: number | null | undefined): number {
  if (typeof year !== 'number' || !Number.isFinite(year) || year <= 0) {
    return 1.0;
  }
  const delta = Math.max(0, Math.floor(year) - 2020);
  return Number((1.0 + 0.35 * delta).toFixed(4));
}

/**
 * Distribuição percentual com fechamento estrito em 100.00% pelo método de
 * Hare-Niemeyer (Maior Resto), usando centésimos de ponto percentual (10000 bp).
 * Desempate determinístico: maior remainder -> maior weightedScore -> maior count -> ordem alfabética.
 */
export function allocateHareNiemeyerPercentages(
  items: HareNiemeyerInput[]
): Map<string, number> {
  const result = new Map<string, number>();
  if (items.length === 0) return result;

  const totalCount = items.reduce((acc, item) => acc + Math.max(0, item.count), 0);
  if (totalCount <= 0) {
    for (const item of items) {
      result.set(item.key, 0);
    }
    return result;
  }

  const TARGET_BASIS_POINTS = 10000; // 100.00%
  const entries = items.map((item) => {
    const safeCount = Math.max(0, item.count);
    const exactBp = (safeCount / totalCount) * TARGET_BASIS_POINTS;
    const floorBp = Math.floor(exactBp);
    return {
      key: item.key,
      count: safeCount,
      weightedScore: item.weightedScore ?? safeCount,
      floorBp,
      remainder: exactBp - floorBp
    };
  });

  const allocatedBp = entries.reduce((acc, e) => acc + e.floorBp, 0);
  let remainingBp = TARGET_BASIS_POINTS - allocatedBp;

  const rankedForRemainder = [...entries].sort((a, b) => {
    if (Math.abs(b.remainder - a.remainder) > 1e-12) {
      return b.remainder - a.remainder;
    }
    if (Math.abs(b.weightedScore - a.weightedScore) > 1e-9) {
      return b.weightedScore - a.weightedScore;
    }
    if (b.count !== a.count) {
      return b.count - a.count;
    }
    return a.key.localeCompare(b.key, 'pt-BR');
  });

  let idx = 0;
  while (remainingBp > 0 && rankedForRemainder.length > 0) {
    const target = rankedForRemainder[idx % rankedForRemainder.length];
    if (target.count > 0 || allocatedBp === 0) {
      target.floorBp += 1;
      remainingBp -= 1;
    }
    idx += 1;
    if (idx > rankedForRemainder.length * 2 && remainingBp > 0) {
      rankedForRemainder[0].floorBp += remainingBp;
      remainingBp = 0;
    }
  }

  for (const entry of entries) {
    result.set(entry.key, Number((entry.floorBp / 100).toFixed(2)));
  }

  return result;
}

/**
 * Classifica tendência temporal comparando a fração de questões recentes (>= recentCutoffYear)
 * com o restante do histórico. Exige amostra mínima N_min = 6.
 */
export function classifyRecurrenceTrend(
  byYear: YearlyQuestionCounts,
  totalCount: number,
  recentCutoffYear = 2024
): RecurrenceTrendStatus {
  if (totalCount < MIN_RELIABLE_SAMPLE_SIZE) {
    return 'insuficiente';
  }

  let recentCount = 0;
  let datedCount = 0;
  for (const [yearStr, count] of Object.entries(byYear)) {
    const yr = Number.parseInt(yearStr, 10);
    if (!Number.isFinite(yr) || count <= 0) continue;
    datedCount += count;
    if (yr >= recentCutoffYear) {
      recentCount += count;
    }
  }

  if (datedCount < MIN_RELIABLE_SAMPLE_SIZE) {
    return 'insuficiente';
  }

  const recentRatio = recentCount / datedCount;
  if (recentRatio >= 0.30) return 'alta';
  if (recentRatio <= 0.10) return 'queda';
  return 'estavel';
}

/**
 * Normaliza um conjunto de weightedScores dentro do mesmo nível/escopo para
 * uma escala de 0.00 a 100.00 (heat_score), preservando proporcionalidade relativa ao líder.
 */
export function computeHeatScores(
  items: Array<{ key: string; weightedScore: number; count: number }>
): Map<string, number> {
  const result = new Map<string, number>();
  if (items.length === 0) return result;

  const maxWeight = items.reduce(
    (maxVal, item) => (item.count > 0 && item.weightedScore > maxVal ? item.weightedScore : maxVal),
    0
  );

  for (const item of items) {
    if (item.count <= 0 || maxWeight <= 0) {
      result.set(item.key, 0);
      continue;
    }
    const score = (item.weightedScore / maxWeight) * 100;
    result.set(item.key, Number(Math.min(100, Math.max(0, score)).toFixed(2)));
  }

  return result;
}

/**
 * Define a faixa de prioridade editorial/estudo a partir do heatScore (0..100).
 */
export function classifyPriorityTier(
  heatScore: number,
  questionCount: number
): RecurrencePriorityTier {
  if (questionCount <= 0 || heatScore < 20) return 'baixa';
  if (heatScore >= 75) return 'critica';
  if (heatScore >= 45) return 'alta';
  return 'media';
}

export function isReliableSample(
  denominatorCount: number,
  minSample = MIN_RELIABLE_SAMPLE_SIZE
): boolean {
  return denominatorCount >= minSample;
}
