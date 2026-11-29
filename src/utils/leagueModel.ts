/**
 * Motor Psicométrico da Liga TRI v4.1 (Op2 Equilibrada).
 * Implementa:
 * - Janela de momento (70 dias) com decaimento exponencial (meia-vida 14d)
 * - Correção de tendência (7d vs 28d) com shrinkage pela confiabilidade curta
 * - Saturação inversamente proporcional por subfoco com piso (g_min = 0.30, K0 = 15)
 * - 1ª tentativa por questão e teto diário de 50 questões válidas (America/Sao_Paulo)
 * - Elegibilidade de 150 respostas válidas dentro do mês da liga
 * - Percentil contínuo 0,0..100,0 (1 casa decimal) 100% alinhado à ordem do Score
 */

import {
  LEAGUE_MODEL_CONFIG,
  LEAGUE_TIMEZONE,
  getLeagueTierForPercentile,
  type LeagueTierId,
} from '@/config/leagueConfig';
import {
  CENTRAL_DIFFICULTY_PARAMS,
  normalizeDifficulty,
  sigmoid,
  type StandardDifficulty,
} from './irtModel';
import type { LeagueComponentsBreakdown } from '@/types/ranking';

const MS_PER_DAY = 86_400_000;

export interface RawLeagueAttempt {
  question_id: string;
  difficulty?: string | null;
  subfoco?: string | null;
  correct: boolean;
  /** Timestamp (ms) da 1ª tentativa (preferencial) ou da resposta */
  timestamp: number;
  isAnulada?: boolean;
}

export interface LeagueValidAttempt {
  question_id: string;
  difficulty: StandardDifficulty;
  subfoco: string;
  correct: boolean;
  timestamp: number;
  dayKey: string; // 'YYYY-MM-DD' em America/Sao_Paulo
  monthKey: string; // 'YYYY-MM' em America/Sao_Paulo
}

export interface LeagueEvaluationResult {
  leagueMonth: string;
  validWindowAnswers: number;
  monthValidAnswers: number;
  isEligibleForLeague: boolean;
  thetaBase: number;
  thetaEffective: number;
  standardError: number;
  reliability: number;
  componentP: number; // 0..1
  componentB: number; // 0..1
  componentC: number; // 0..1
  effectiveSubfocos: number;
  leagueScore: number; // 0..100
  accuracy: number; // 0..100 (na janela válida)
  correctCount: number;
  components: LeagueComponentsBreakdown;
}

const saoPauloDateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: LEAGUE_TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export function formatSaoPauloDayKey(timestampMs: number): string {
  return saoPauloDateFormatter.format(new Date(timestampMs));
}

export function getLeagueMonthKey(referenceMs: number = Date.now()): string {
  return formatSaoPauloDayKey(referenceMs).slice(0, 7);
}

export function getDaysRemainingInLeagueMonth(referenceMs: number = Date.now()): number {
  const dayKey = formatSaoPauloDayKey(referenceMs); // YYYY-MM-DD
  const [yearStr, monthStr, dayStr] = dayKey.split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return Math.max(0, lastDay - day);
}

function dayKeyToUtcDayIndex(dayKey: string): number {
  const [y, m, d] = dayKey.split('-').map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / MS_PER_DAY);
}

/**
 * Seleciona apenas a 1ª tentativa válida por questão, descarta anuladas/sem dificuldade,
 * filtra os últimos 70 dias e aplica o teto de 50 questões válidas por dia calendário.
 */
export function selectLeagueAttempts(
  rawAttempts: RawLeagueAttempt[],
  referenceMs: number = Date.now(),
): {
  kept: LeagueValidAttempt[];
  dailyCounts: Map<string, number>;
  monthValidAnswers: number;
  leagueMonth: string;
} {
  const leagueMonth = getLeagueMonthKey(referenceMs);
  const lookbackStartMs = referenceMs - LEAGUE_MODEL_CONFIG.LOOKBACK_DAYS * MS_PER_DAY;

  // Ordena em ordem cronológica crescente para manter a 1ª tentativa por questão
  const chronological = [...rawAttempts]
    .filter((item) => item.question_id && !item.isAnulada && item.timestamp > 0 && item.timestamp <= referenceMs)
    .sort((a, b) => a.timestamp - b.timestamp);

  const firstByQuestion = new Map<string, LeagueValidAttempt>();
  for (const item of chronological) {
    if (firstByQuestion.has(item.question_id)) continue;
    const difficulty = normalizeDifficulty(item.difficulty);
    if (!difficulty) continue;
    const dayKey = formatSaoPauloDayKey(item.timestamp);
    firstByQuestion.set(item.question_id, {
      question_id: item.question_id,
      difficulty,
      subfoco: item.subfoco?.trim() || 'Geral',
      correct: Boolean(item.correct),
      timestamp: item.timestamp,
      dayKey,
      monthKey: dayKey.slice(0, 7),
    });
  }

  // Filtra a janela de momento (70 dias) e aplica teto diário de 50 questões
  const inWindow = Array.from(firstByQuestion.values())
    .filter((item) => item.timestamp >= lookbackStartMs)
    .sort((a, b) => a.timestamp - b.timestamp);

  const dailyCounts = new Map<string, number>();
  const kept: LeagueValidAttempt[] = [];
  let monthValidAnswers = 0;

  for (const attempt of inWindow) {
    const countToday = dailyCounts.get(attempt.dayKey) ?? 0;
    if (countToday >= LEAGUE_MODEL_CONFIG.DAILY_CAP) continue;
    dailyCounts.set(attempt.dayKey, countToday + 1);
    kept.push(attempt);
    if (attempt.monthKey === leagueMonth) {
      monthValidAnswers++;
    }
  }

  return { kept, dailyCounts, monthValidAnswers, leagueMonth };
}

interface WeightedItem {
  weight: number;
  b: number;
  a: number;
  u: number;
}

function solveWeightedMapTheta(items: WeightedItem[]): { theta: number; se: number; info: number } {
  if (items.length === 0) return { theta: 0, se: 1, info: 1 };

  let theta = 0;
  for (let iter = 0; iter < 30; iter++) {
    let f = -theta;
    let fp = -1.0;
    for (let i = 0; i < items.length; i++) {
      const { weight, a, b, u } = items[i];
      const pr = sigmoid(a * (theta - b));
      f += weight * a * (u - pr);
      fp -= weight * a * a * pr * (1 - pr);
    }
    const step = f / fp;
    theta = Math.max(-4.0, Math.min(4.0, theta - step));
    if (Math.abs(step) < 1e-6) break;
  }

  let info = 1.0;
  for (let i = 0; i < items.length; i++) {
    const { weight, a, b } = items[i];
    const pr = sigmoid(a * (theta - b));
    info += weight * a * a * pr * (1 - pr);
  }
  return { theta, se: 1 / Math.sqrt(info), info };
}

/**
 * Calcula o Score da Liga TRI v4.1 (Op2 Equilibrada) e seus 3 pilares (P, B, C).
 */
export function evaluateStudentLeague(
  rawAttempts: RawLeagueAttempt[],
  referenceMs: number = Date.now(),
): LeagueEvaluationResult {
  const { kept, dailyCounts, monthValidAnswers, leagueMonth } = selectLeagueAttempts(rawAttempts, referenceMs);
  const cfg = LEAGUE_MODEL_CONFIG;

  if (kept.length === 0) {
    return {
      leagueMonth,
      validWindowAnswers: 0,
      monthValidAnswers: 0,
      isEligibleForLeague: false,
      thetaBase: 0,
      thetaEffective: 0,
      standardError: 1,
      reliability: 0,
      componentP: 0,
      componentB: 0,
      componentC: 0,
      effectiveSubfocos: 0,
      leagueScore: 0,
      accuracy: 0,
      correctCount: 0,
      components: {
        performance: 0,
        variety: 0,
        consistency: 0,
        effectiveSubfocos: 0,
        weakestPillar: 'consistency',
      },
    };
  }

  const baseItems: WeightedItem[] = [];
  const shortItems: WeightedItem[] = [];
  const longItems: WeightedItem[] = [];
  const subfocoDecayedSum = new Map<string, number>();
  const lastBySubfoco = new Map<string, { decayedRep: number; ageDays: number }>();

  let correctCount = 0;
  let totalDecayed = 0;

  // `kept` já está em ordem cronológica crescente
  for (let i = 0; i < kept.length; i++) {
    const attempt = kept[i];
    if (attempt.correct) correctCount++;

    const ageDays = Math.max(0, (referenceMs - attempt.timestamp) / MS_PER_DAY);
    const dBase = Math.pow(0.5, ageDays / cfg.HALF_LIFE_DAYS);
    const dShort = Math.pow(0.5, ageDays / cfg.HALF_LIFE_SHORT_DAYS);
    const dLong = Math.pow(0.5, ageDays / cfg.HALF_LIFE_LONG_DAYS);

    const prev = lastBySubfoco.get(attempt.subfoco);
    const r = prev ? prev.decayedRep * Math.pow(0.5, Math.max(0, prev.ageDays - ageDays) / cfg.HALF_LIFE_DAYS) : 0;
    const g = cfg.SUBFOCO_G_MIN + (1 - cfg.SUBFOCO_G_MIN) / (1 + r / cfg.SUBFOCO_K0);
    lastBySubfoco.set(attempt.subfoco, { decayedRep: r + 1, ageDays });

    const { difficulty_b: b, discrimination_a: a } = CENTRAL_DIFFICULTY_PARAMS[attempt.difficulty];
    const u = attempt.correct ? 1 : 0;

    baseItems.push({ weight: dBase * g, a, b, u });
    shortItems.push({ weight: dShort * g, a, b, u });
    longItems.push({ weight: dLong * g, a, b, u });

    subfocoDecayedSum.set(attempt.subfoco, (subfocoDecayedSum.get(attempt.subfoco) ?? 0) + dBase);
    totalDecayed += dBase;
  }

  // P: Rendimento 2PL ponderado + correção de tendência (7d vs 28d) com shrinkage
  const baseSol = solveWeightedMapTheta(baseItems);
  const shortSol = solveWeightedMapTheta(shortItems);
  const longSol = solveWeightedMapTheta(longItems);

  const shortRel = Math.max(0, 1 - shortSol.se * shortSol.se);
  const trendDelta = Math.max(-cfg.TREND_CLAMP, Math.min(cfg.TREND_CLAMP, shortSol.theta - longSol.theta));
  const thetaEffective = baseSol.theta + cfg.TREND_LAMBDA * shortRel * trendDelta;
  const lowerBound = thetaEffective - cfg.SE_PENALTY_Z * baseSol.se;
  const componentP = sigmoid(cfg.P_SCALE * lowerBound);

  // B: Variedade por subfoco (entropia de Shannon exponenciada)
  let entropy = 0;
  if (totalDecayed > 0) {
    for (const val of subfocoDecayedSum.values()) {
      const p = val / totalDecayed;
      if (p > 0) entropy -= p * Math.log(p);
    }
  }
  const effectiveSubfocos = Math.exp(entropy);
  const componentB = Math.min(1, effectiveSubfocos / cfg.VARIETY_TARGET_NSUB);

  // C: Constância diária mista (50% regularidade + 50% dose), a partir da 1ª atividade na janela
  const todayIdx = dayKeyToUtcDayIndex(formatSaoPauloDayKey(referenceMs));
  let oldestIdx = todayIdx;
  const countsByIdx = new Map<number, number>();
  for (const [dayKey, count] of dailyCounts) {
    const idx = dayKeyToUtcDayIndex(dayKey);
    countsByIdx.set(idx, count);
    if (idx < oldestIdx) oldestIdx = idx;
  }

  let numReg = 0;
  let numDose = 0;
  let denDays = 0;
  for (let idx = oldestIdx; idx <= todayIdx; idx++) {
    const ageDay = todayIdx - idx;
    const dl = Math.pow(0.5, ageDay / cfg.HALF_LIFE_DAYS);
    const q = countsByIdx.get(idx) ?? 0;
    denDays += dl;
    if (q > 0) numReg += dl;
    numDose += dl * Math.min(1, q / cfg.DAILY_TARGET_T);
  }
  const cReg = denDays > 0 ? numReg / denDays : 0;
  const cDose = denDays > 0 ? numDose / denDays : 0;
  const componentC = cfg.CONSISTENCY_REG_WEIGHT * cReg + (1 - cfg.CONSISTENCY_REG_WEIGHT) * cDose;

  // Score multiplicativo (0..100)
  const rawScore =
    100 *
    Math.pow(componentP, cfg.EXP_P) *
    Math.pow(cfg.FLOOR_B + (1 - cfg.FLOOR_B) * componentB, cfg.EXP_B) *
    Math.pow(cfg.FLOOR_C + (1 - cfg.FLOOR_C) * componentC, cfg.EXP_C);
  const leagueScore = Math.max(0, Math.min(100, Math.round(rawScore * 100) / 100));

  const perfPct = Math.round(componentP * 100);
  const varPct = Math.round(componentB * 100);
  const consPct = Math.round(componentC * 100);
  const weakestPillar: LeagueComponentsBreakdown['weakestPillar'] =
    perfPct <= varPct && perfPct <= consPct
      ? 'performance'
      : varPct <= consPct
      ? 'variety'
      : 'consistency';

  return {
    leagueMonth,
    validWindowAnswers: kept.length,
    monthValidAnswers,
    isEligibleForLeague: monthValidAnswers >= cfg.MIN_MONTH_VALID_ANSWERS,
    thetaBase: baseSol.theta,
    thetaEffective,
    standardError: baseSol.se,
    reliability: Math.max(0, Math.min(0.999, 1 - baseSol.se * baseSol.se)),
    componentP,
    componentB,
    componentC,
    effectiveSubfocos: Math.round(effectiveSubfocos * 10) / 10,
    leagueScore,
    accuracy: (correctCount / kept.length) * 100,
    correctCount,
    components: {
      performance: perfPct,
      variety: varPct,
      consistency: consPct,
      effectiveSubfocos: Math.round(effectiveSubfocos * 10) / 10,
      weakestPillar,
    },
  };
}

/**
 * Percentil contínuo na escala 0,0..100,0 com 1 casa decimal,
 * estritamente alinhado à ordem do Score da Liga entre os elegíveis.
 */
export function calculateLeaguePercentile(
  targetScore: number,
  eligibleScores: number[],
  leagueRank?: number,
): {
  percentile: number;
  formattedPercentile: string;
  leagueTier: LeagueTierId;
} {
  const n = eligibleScores.length;
  if (n === 0) {
    return { percentile: 50.0, formattedPercentile: '50,0', leagueTier: 'prata' };
  }

  let strictlyBelow = 0;
  let equalTo = 0;
  for (let i = 0; i < n; i++) {
    const diff = eligibleScores[i] - targetScore;
    if (diff < -1e-6) strictlyBelow++;
    else if (Math.abs(diff) <= 1e-6) equalTo++;
  }

  // Mapeamento linear de 0,0 a 100,0 (se n === 1, 100,0; caso contrário, ponto médio escalado)
  const raw =
    n === 1
      ? 100.0
      : ((strictlyBelow + 0.5 * Math.max(0, equalTo - 1)) / (n - 1)) * 100.0;
  const clamped = Math.max(0.0, Math.min(100.0, Math.round(raw * 10) / 10));
  const tier = getLeagueTierForPercentile(clamped, LEAGUE_MODEL_CONFIG.MIN_MONTH_VALID_ANSWERS, leagueRank);

  return {
    percentile: clamped,
    formattedPercentile: clamped.toFixed(1).replace('.', ','),
    leagueTier: tier.id,
  };
}
