/**
 * Motor determinístico de detecção de outliers / comportamentos anômalos na Liga TRI.
 * Baseia-se nos timestamps reais do servidor e consistência psicométrica.
 * Nunca expõe regras internas ao estudante — gera evidências estruturadas para revisão Admin.
 */

import { LEAGUE_ANTICHEAT_CONFIG } from '@/config/leagueConfig';
import { normalizeDifficulty } from './irtModel';
import { formatSaoPauloDayKey } from './leagueModel';

export type AntiCheatReasonCode =
  | 'BURST_SPEED'
  | 'IMPOSSIBLE_ACC_SPEED'
  | 'ROBOTIC_CADENCE'
  | 'PSYCHOMETRIC_INVERSION'
  | 'EXTREME_DAILY_FARMING';

export interface AntiCheatReason {
  code: AntiCheatReasonCode;
  label: string;
  severity: 'high' | 'critical';
  weight: number;
  summary: string;
}

export interface AntiCheatEvidence {
  totalAnalyzed: number;
  monthCount: number;
  maxDailyCount: number;
  maxWeeklyCount: number;
  fastestBurstMedianMs: number | null;
  fastestBurstAccuracy: number | null;
  fastestBurstSize: number;
  maxFiveMinCount: number;
  roboticStdDevMs: number | null;
  easyAccuracy: number | null;
  easyTotal: number;
  hardAccuracy: number | null;
  hardTotal: number;
}

export interface AntiCheatAssessment {
  riskScore: number;
  shouldQuarantine: boolean;
  reasons: AntiCheatReason[];
  evidence: AntiCheatEvidence;
}

export interface AntiCheatAnswerInput {
  timestamp: number;
  correct: boolean;
  difficulty?: string | null;
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

function stdDev(values: number[]): number {
  if (values.length < 2) return Infinity;
  const mean = values.reduce((acc, v) => acc + v, 0) / values.length;
  const variance = values.reduce((acc, v) => acc + (v - mean) * (v - mean), 0) / values.length;
  return Math.sqrt(variance);
}

/**
 * Avalia os padrões comportamentais de um aluno nos últimos 30 dias (ou janela fornecida).
 */
export function assessStudentIntegrity(
  answers: AntiCheatAnswerInput[],
  referenceMs: number = Date.now(),
): AntiCheatAssessment {
  const cfg = LEAGUE_ANTICHEAT_CONFIG;
  const thirtyDaysAgo = referenceMs - 30 * 86_400_000;
  const recent = answers
    .filter((a) => a.timestamp >= thirtyDaysAgo && a.timestamp <= referenceMs)
    .sort((a, b) => a.timestamp - b.timestamp);

  const reasons: AntiCheatReason[] = [];
  let riskScore = 0;

  if (recent.length < 15) {
    return {
      riskScore: 0,
      shouldQuarantine: false,
      reasons: [],
      evidence: {
        totalAnalyzed: recent.length,
        monthCount: recent.length,
        maxDailyCount: recent.length,
        maxWeeklyCount: recent.length,
        fastestBurstMedianMs: null,
        fastestBurstAccuracy: null,
        fastestBurstSize: 0,
        maxFiveMinCount: 0,
        roboticStdDevMs: null,
        easyAccuracy: null,
        easyTotal: 0,
        hardAccuracy: null,
        hardTotal: 0,
      },
    };
  }

  // 1. Intervalos consecutivos
  const intervals: number[] = [];
  for (let i = 1; i < recent.length; i++) {
    intervals.push(Math.max(0, recent[i].timestamp - recent[i - 1].timestamp));
  }

  // 2. Janela deslizante de 5 minutos (rajada de volume)
  let maxFiveMinCount = 1;
  let left = 0;
  for (let right = 0; right < recent.length; right++) {
    while (recent[right].timestamp - recent[left].timestamp > 300_000) left++;
    const count = right - left + 1;
    if (count > maxFiveMinCount) maxFiveMinCount = count;
  }

  // 3. Menor mediana em blocos de BURST_MIN_COUNT (15) e bloco de FAST_ACC_MIN_COUNT (20)
  let fastestBurstMedianMs: number | null = null;
  let fastestBurstAccuracy: number | null = null;
  let fastestBurstSize = 0;

  const burstWin = cfg.BURST_MIN_COUNT - 1;
  if (intervals.length >= burstWin) {
    for (let i = 0; i <= intervals.length - burstWin; i++) {
      const slice = intervals.slice(i, i + burstWin);
      const med = median(slice);
      if (fastestBurstMedianMs === null || med < fastestBurstMedianMs) {
        fastestBurstMedianMs = med;
        const block = recent.slice(i, i + cfg.BURST_MIN_COUNT);
        fastestBurstAccuracy = block.filter((b) => b.correct).length / block.length;
        fastestBurstSize = block.length;
      }
    }
  }

  if (
    (fastestBurstMedianMs !== null && fastestBurstMedianMs < cfg.BURST_MEDIAN_INTERVAL_MS) ||
    maxFiveMinCount >= cfg.BURST_FIVE_MIN_COUNT
  ) {
    riskScore += cfg.BURST_RISK_WEIGHT;
    reasons.push({
      code: 'BURST_SPEED',
      label: 'Velocidade sobre-humana em rajada',
      severity: 'critical',
      weight: cfg.BURST_RISK_WEIGHT,
      summary:
        fastestBurstMedianMs !== null && fastestBurstMedianMs < cfg.BURST_MEDIAN_INTERVAL_MS
          ? `Bloco de ${fastestBurstSize} questões com intervalo mediano de ${(fastestBurstMedianMs / 1000).toFixed(1)}s.`
          : `${maxFiveMinCount} submissões registradas em menos de 5 minutos.`,
    });
  }

  // 4. Acerto incompatível com velocidade de leitura (blocos de 20 questões rápidas com >= 85% acerto)
  let foundImpossibleFastAcc = false;
  let bestFastAccRate = 0;
  let bestFastAccMedian = 0;
  const fastWin = cfg.FAST_ACC_MIN_COUNT - 1;
  if (intervals.length >= fastWin) {
    for (let i = 0; i <= intervals.length - fastWin; i++) {
      const slice = intervals.slice(i, i + fastWin);
      const med = median(slice);
      if (med <= cfg.FAST_ACC_MAX_INTERVAL_MS) {
        const block = recent.slice(i, i + cfg.FAST_ACC_MIN_COUNT);
        const acc = block.filter((b) => b.correct).length / block.length;
        if (acc >= cfg.FAST_ACC_MIN_RATE && acc > bestFastAccRate) {
          foundImpossibleFastAcc = true;
          bestFastAccRate = acc;
          bestFastAccMedian = med;
        }
      }
    }
  }

  if (foundImpossibleFastAcc) {
    riskScore += cfg.FAST_ACC_RISK_WEIGHT;
    reasons.push({
      code: 'IMPOSSIBLE_ACC_SPEED',
      label: 'Acerto incompatível com tempo de leitura',
      severity: 'critical',
      weight: cfg.FAST_ACC_RISK_WEIGHT,
      summary: `Bloco de ${cfg.FAST_ACC_MIN_COUNT} questões com ${(bestFastAccRate * 100).toFixed(1)}% de acerto e intervalo mediano de ${(bestFastAccMedian / 1000).toFixed(1)}s.`,
    });
  }

  // 5. Cadência robótica (desvio padrão quase zero em >= 25 respostas seguidas)
  let roboticStdDevMs: number | null = null;
  const roboWin = cfg.ROBOTIC_MIN_COUNT - 1;
  if (intervals.length >= roboWin) {
    for (let i = 0; i <= intervals.length - roboWin; i++) {
      const slice = intervals.slice(i, i + roboWin);
      if (slice.every((v) => v > 0 && v <= cfg.ROBOTIC_MAX_INTERVAL_MS)) {
        const sd = stdDev(slice);
        if (roboticStdDevMs === null || sd < roboticStdDevMs) {
          roboticStdDevMs = sd;
        }
      }
    }
  }

  if (roboticStdDevMs !== null && roboticStdDevMs <= cfg.ROBOTIC_MAX_STDDEV_MS) {
    riskScore += cfg.ROBOTIC_RISK_WEIGHT;
    reasons.push({
      code: 'ROBOTIC_CADENCE',
      label: 'Cadência mecânica / automatizada',
      severity: 'high',
      weight: cfg.ROBOTIC_RISK_WEIGHT,
      summary: `Bloco de ${cfg.ROBOTIC_MIN_COUNT} submissões consecutivas com variação de apenas ${(roboticStdDevMs / 1000).toFixed(2)}s.`,
    });
  }

  // 6. Inversão psicométrica severa (acerta Difíceis > 90% e erra Fáceis < 45%)
  let easyTotal = 0;
  let easyCorrect = 0;
  let hardTotal = 0;
  let hardCorrect = 0;
  for (const a of recent) {
    const diff = normalizeDifficulty(a.difficulty);
    if (diff === 'Fácil') {
      easyTotal++;
      if (a.correct) easyCorrect++;
    } else if (diff === 'Difícil') {
      hardTotal++;
      if (a.correct) hardCorrect++;
    }
  }

  const easyAccuracy = easyTotal > 0 ? easyCorrect / easyTotal : null;
  const hardAccuracy = hardTotal > 0 ? hardCorrect / hardTotal : null;
  if (
    recent.length >= cfg.INVERSION_MIN_QUESTIONS &&
    easyTotal >= cfg.INVERSION_MIN_PER_BUCKET &&
    hardTotal >= cfg.INVERSION_MIN_PER_BUCKET &&
    hardAccuracy !== null &&
    easyAccuracy !== null &&
    hardAccuracy >= cfg.INVERSION_MIN_HARD_ACC &&
    easyAccuracy <= cfg.INVERSION_MAX_EASY_ACC
  ) {
    riskScore += cfg.INVERSION_RISK_WEIGHT;
    reasons.push({
      code: 'PSYCHOMETRIC_INVERSION',
      label: 'Inversão psicométrica severa',
      severity: 'high',
      weight: cfg.INVERSION_RISK_WEIGHT,
      summary: `Acerto de ${(hardAccuracy * 100).toFixed(1)}% em Difíceis (${hardTotal}q) vs ${(easyAccuracy * 100).toFixed(1)}% em Fáceis (${easyTotal}q).`,
    });
  }

  // 7. Farming extremo diário / semanal
  const byDay = new Map<string, number>();
  for (const a of recent) {
    const key = formatSaoPauloDayKey(a.timestamp);
    byDay.set(key, (byDay.get(key) ?? 0) + 1);
  }
  const maxDailyCount = Math.max(0, ...byDay.values());

  let maxWeeklyCount = 0;
  let wLeft = 0;
  for (let wRight = 0; wRight < recent.length; wRight++) {
    while (recent[wRight].timestamp - recent[wLeft].timestamp > 7 * 86_400_000) wLeft++;
    const count = wRight - wLeft + 1;
    if (count > maxWeeklyCount) maxWeeklyCount = count;
  }

  if (maxDailyCount >= cfg.EXTREME_DAILY_COUNT || maxWeeklyCount >= cfg.EXTREME_WEEKLY_COUNT) {
    riskScore += cfg.EXTREME_VOLUME_RISK_WEIGHT;
    reasons.push({
      code: 'EXTREME_DAILY_FARMING',
      label: 'Volume extremo anômalo',
      severity: 'high',
      weight: cfg.EXTREME_VOLUME_RISK_WEIGHT,
      summary: `Pico de ${maxDailyCount} questões em um único dia e ${maxWeeklyCount} questões em 7 dias.`,
    });
  }

  const finalRisk = Math.min(100, riskScore);
  return {
    riskScore: finalRisk,
    shouldQuarantine: finalRisk >= cfg.QUARANTINE_RISK_THRESHOLD,
    reasons,
    evidence: {
      totalAnalyzed: recent.length,
      monthCount: recent.length,
      maxDailyCount,
      maxWeeklyCount,
      fastestBurstMedianMs: fastestBurstMedianMs !== null ? Math.round(fastestBurstMedianMs) : null,
      fastestBurstAccuracy: fastestBurstAccuracy !== null ? Math.round(fastestBurstAccuracy * 1000) / 10 : null,
      fastestBurstSize,
      maxFiveMinCount,
      roboticStdDevMs: roboticStdDevMs !== null ? Math.round(roboticStdDevMs) : null,
      easyAccuracy: easyAccuracy !== null ? Math.round(easyAccuracy * 1000) / 10 : null,
      easyTotal,
      hardAccuracy: hardAccuracy !== null ? Math.round(hardAccuracy * 1000) / 10 : null,
      hardTotal,
    },
  };
}
