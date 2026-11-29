/**
 * Configuração centralizada (SSOT) do Modelo da Liga TRI v4.1 (Op2 Equilibrada).
 * Todas as constantes do modelo psicométrico, faixas das 8 ligas (Ferro -> Ametista)
 * e limiares determinísticos do motor anti-exploração ficam neste arquivo único
 * para calibração futura com dados reais sem alterar a lógica de cálculo.
 */

export type LeagueTierId =
  | 'unranked'
  | 'ferro'
  | 'bronze'
  | 'prata'
  | 'ouro'
  | 'esmeralda'
  | 'diamante'
  | 'rubi'
  | 'ametista';

export interface LeagueTierConfig {
  id: LeagueTierId;
  name: string;
  /** Ordem de prestígio (maior = mais alto, usado para ordenar medalhas) */
  order: number;
  /** Limite inferior inclusivo na escala de percentil 0,0..100,0 (null para unranked) */
  minPercentile: number | null;
  /** Limite superior exclusivo (exceto Ametista que inclui 100,0) */
  maxPercentile: number | null;
  rangeLabel: string;
  color: string;
  ribbonColor: string;
  bgRgba: string;
  borderRgba: string;
  textLight: string;
  textDark: string;
  badgeClass: string;
  cardSurfaceClass: string;
  avatarSurfaceClass: string;
}

export const LEAGUE_TIMEZONE = 'America/Sao_Paulo';

export const LEAGUE_MODEL_CONFIG = {
  /** Meia-vida base (dias) do decaimento exponencial */
  HALF_LIFE_DAYS: 14,
  /** Meia-vida curta (dias) para estimativa de tendência */
  HALF_LIFE_SHORT_DAYS: 7,
  /** Meia-vida longa (dias) para estimativa de tendência */
  HALF_LIFE_LONG_DAYS: 28,
  /** Peso da correção de tendência com shrinkage pela confiabilidade curta */
  TREND_LAMBDA: 1.0,
  /** Limite máximo absoluto (em logits) da correção de tendência */
  TREND_CLAMP: 0.8,
  /** Janela histórica máxima (dias) considerada no score de momento (5 meias-vidas) */
  LOOKBACK_DAYS: 70,
  /** Teto diário de questões válidas contabilizadas para a Liga TRI */
  DAILY_CAP: 50,
  /** Escala de saturação por repetição recente no mesmo subfoco */
  SUBFOCO_K0: 15,
  /** Piso mínimo do peso marginal por repetição de subfoco */
  SUBFOCO_G_MIN: 0.30,
  /** Meta de subfocos efetivos (entropia de Shannon exponenciada) para B = 1 */
  VARIETY_TARGET_NSUB: 80,
  /** Meta de dose diária para o componente de constância */
  DAILY_TARGET_T: 35,
  /** Peso da regularidade (dias ativos) vs dose diária na constância mista */
  CONSISTENCY_REG_WEIGHT: 0.50,
  /** Penalidade conservadora de erro padrão (L = theta_eff - Z * SE) */
  SE_PENALTY_Z: 1.0,
  /** Escala logística para mapear L -> P em (0, 1) */
  P_SCALE: 1.5,
  /** Expoentes multiplicativos do Score da Liga (somam 1,0) */
  EXP_P: 0.60,
  EXP_B: 0.20,
  EXP_C: 0.20,
  /** Pisos mínimos para impedir que B ou C zerem o score */
  FLOOR_B: 0.60,
  FLOOR_C: 0.45,
  /** Corte mínimo de respostas válidas DENTRO DO MÊS da liga para elegibilidade */
  MIN_MONTH_VALID_ANSWERS: 150,
  /** Casas decimais exibidas no percentil (0,0 a 100,0) */
  PERCENTILE_DECIMALS: 1,
} as const;

export const LEAGUE_TIERS: readonly LeagueTierConfig[] = [
  {
    id: 'unranked',
    name: 'Não classificado',
    order: 0,
    minPercentile: null,
    maxPercentile: null,
    rangeLabel: '< 150 questões no mês',
    color: '#71717A',
    ribbonColor: '#A1A1AA',
    bgRgba: 'rgba(113, 113, 122, 0.14)',
    borderRgba: 'rgba(113, 113, 122, 0.35)',
    textLight: '#52525B',
    textDark: '#A1A1AA',
    badgeClass: 'border-zinc-300/90 bg-zinc-100 text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800/80 dark:text-zinc-300',
    cardSurfaceClass: 'border-zinc-200/90 bg-white dark:border-zinc-800 dark:bg-[#121215]',
    avatarSurfaceClass: 'border-zinc-300 bg-zinc-100 text-zinc-700 ring-2 ring-zinc-300/60 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:ring-zinc-700/60',
  },
  {
    id: 'ferro',
    name: 'Ferro',
    order: 1,
    minPercentile: 0,
    maxPercentile: 25,
    rangeLabel: '0 – 24',
    color: '#52525B',
    ribbonColor: '#3F3F46',
    bgRgba: 'rgba(82, 82, 91, 0.18)',
    borderRgba: 'rgba(82, 82, 91, 0.50)',
    textLight: '#27272A',
    textDark: '#E4E4E7',
    badgeClass: 'border-zinc-500/60 bg-zinc-500/15 text-zinc-800 dark:border-zinc-500/70 dark:bg-zinc-600/30 dark:text-zinc-100',
    cardSurfaceClass: 'border-zinc-400/65 bg-gradient-to-br from-zinc-200/80 via-zinc-50/40 to-white dark:border-zinc-500/60 dark:from-zinc-700/45 dark:via-[#16161a] dark:to-[#121215]',
    avatarSurfaceClass: 'border-zinc-500 bg-zinc-600 text-white ring-2 ring-zinc-400/50 dark:border-zinc-400 dark:bg-zinc-600 dark:text-white dark:ring-zinc-500/50',
  },
  {
    id: 'bronze',
    name: 'Bronze',
    order: 2,
    minPercentile: 25,
    maxPercentile: 40,
    rangeLabel: '25 – 39',
    color: '#C2672D',
    ribbonColor: '#9A3412',
    bgRgba: 'rgba(194, 103, 45, 0.20)',
    borderRgba: 'rgba(194, 103, 45, 0.60)',
    textLight: '#9A3412',
    textDark: '#FDBA74',
    badgeClass: 'border-orange-600/55 bg-orange-500/15 text-orange-900 dark:border-orange-500/60 dark:bg-orange-600/25 dark:text-orange-200',
    cardSurfaceClass: 'border-orange-500/55 bg-gradient-to-br from-orange-100/85 via-orange-50/35 to-white dark:border-orange-500/50 dark:from-orange-900/45 dark:via-[#1a1412] dark:to-[#121215]',
    avatarSurfaceClass: 'border-orange-600 bg-gradient-to-br from-orange-500 to-amber-700 text-white ring-2 ring-orange-400/55',
  },
  {
    id: 'prata',
    name: 'Prata',
    order: 3,
    minPercentile: 40,
    maxPercentile: 60,
    rangeLabel: '40 – 59',
    color: '#94A3B8',
    ribbonColor: '#64748B',
    bgRgba: 'rgba(148, 163, 184, 0.24)',
    borderRgba: 'rgba(148, 163, 184, 0.70)',
    textLight: '#334155',
    textDark: '#F1F5F9',
    badgeClass: 'border-zinc-400/70 bg-zinc-300/35 text-zinc-900 dark:border-zinc-400/60 dark:bg-zinc-500/30 dark:text-zinc-50',
    cardSurfaceClass: 'border-zinc-400/75 bg-gradient-to-br from-zinc-200/85 via-zinc-100/40 to-white dark:border-zinc-400/55 dark:from-zinc-600/40 dark:via-[#18191d] dark:to-[#121215]',
    avatarSurfaceClass: 'border-zinc-400 bg-gradient-to-br from-zinc-400 to-zinc-600 text-white ring-2 ring-zinc-300/70',
  },
  {
    id: 'ouro',
    name: 'Ouro',
    order: 4,
    minPercentile: 60,
    maxPercentile: 70,
    rangeLabel: '60 – 69',
    color: '#F59E0B',
    ribbonColor: '#D97706',
    bgRgba: 'rgba(245, 158, 11, 0.22)',
    borderRgba: 'rgba(245, 158, 11, 0.70)',
    textLight: '#92400E',
    textDark: '#FDE047',
    badgeClass: 'border-amber-500/65 bg-amber-400/20 text-amber-950 dark:border-amber-400/65 dark:bg-amber-500/25 dark:text-amber-200',
    cardSurfaceClass: 'border-amber-400/75 bg-gradient-to-br from-amber-100/90 via-amber-50/45 to-white dark:border-amber-400/60 dark:from-amber-800/45 dark:via-[#1c1810] dark:to-[#121215]',
    avatarSurfaceClass: 'border-amber-400 bg-gradient-to-br from-amber-400 to-amber-600 text-zinc-950 ring-2 ring-amber-400/60',
  },
  {
    id: 'esmeralda',
    name: 'Esmeralda',
    order: 5,
    minPercentile: 70,
    maxPercentile: 80,
    rangeLabel: '70 – 79',
    color: '#10B981',
    ribbonColor: '#059669',
    bgRgba: 'rgba(16, 185, 129, 0.22)',
    borderRgba: 'rgba(16, 185, 129, 0.70)',
    textLight: '#065F46',
    textDark: '#6EE7B7',
    badgeClass: 'border-emerald-500/65 bg-emerald-500/18 text-emerald-950 dark:border-emerald-400/65 dark:bg-emerald-500/25 dark:text-emerald-200',
    cardSurfaceClass: 'border-emerald-500/65 bg-gradient-to-br from-emerald-100/90 via-emerald-50/40 to-white dark:border-emerald-500/60 dark:from-emerald-900/50 dark:via-[#101c17] dark:to-[#121215]',
    avatarSurfaceClass: 'border-emerald-400 bg-gradient-to-br from-emerald-500 to-teal-600 text-white ring-2 ring-emerald-400/60',
  },
  {
    id: 'diamante',
    name: 'Diamante',
    order: 6,
    minPercentile: 80,
    maxPercentile: 90,
    rangeLabel: '80 – 89',
    color: '#06B6D4',
    ribbonColor: '#0284C7',
    bgRgba: 'rgba(6, 182, 212, 0.22)',
    borderRgba: 'rgba(6, 182, 212, 0.72)',
    textLight: '#155E75',
    textDark: '#67E8F9',
    badgeClass: 'border-cyan-500/65 bg-cyan-500/18 text-cyan-950 dark:border-cyan-400/65 dark:bg-cyan-500/25 dark:text-cyan-200',
    cardSurfaceClass: 'border-cyan-500/65 bg-gradient-to-br from-cyan-100/90 via-cyan-50/45 to-white dark:border-cyan-400/60 dark:from-cyan-900/50 dark:via-[#101a1e] dark:to-[#121215]',
    avatarSurfaceClass: 'border-cyan-400 bg-gradient-to-br from-cyan-400 to-sky-600 text-white ring-2 ring-cyan-400/60',
  },
  {
    id: 'rubi',
    name: 'Rubi',
    order: 7,
    minPercentile: 90,
    maxPercentile: 99,
    rangeLabel: '90 – 98',
    color: '#F43F5E',
    ribbonColor: '#BE123C',
    bgRgba: 'rgba(244, 63, 94, 0.22)',
    borderRgba: 'rgba(244, 63, 94, 0.75)',
    textLight: '#9F1239',
    textDark: '#FDA4AF',
    badgeClass: 'border-rose-500/70 bg-rose-500/18 text-rose-950 dark:border-rose-400/70 dark:bg-rose-500/25 dark:text-rose-200',
    cardSurfaceClass: 'border-rose-500/65 bg-gradient-to-br from-rose-100/90 via-rose-50/45 to-white dark:border-rose-500/60 dark:from-rose-900/55 dark:via-[#1e1116] dark:to-[#121215]',
    avatarSurfaceClass: 'border-rose-400 bg-gradient-to-br from-rose-500 to-red-700 text-white ring-2 ring-rose-400/60',
  },
  {
    id: 'ametista',
    name: 'Ametista',
    order: 8,
    minPercentile: 99,
    maxPercentile: 100.1,
    rangeLabel: '99 – 100',
    color: '#8B5CF6',
    ribbonColor: '#6D28D9',
    bgRgba: 'rgba(139, 92, 246, 0.24)',
    borderRgba: 'rgba(139, 92, 246, 0.78)',
    textLight: '#5B21B6',
    textDark: '#DDD6FE',
    badgeClass: 'border-violet-500/75 bg-violet-500/20 text-violet-950 dark:border-violet-400/75 dark:bg-violet-500/30 dark:text-violet-100',
    cardSurfaceClass: 'border-violet-500/70 bg-gradient-to-br from-violet-200/80 via-violet-50/50 to-white dark:border-violet-400/65 dark:from-violet-900/60 dark:via-[#191229] dark:to-[#121215]',
    avatarSurfaceClass: 'border-violet-400 bg-gradient-to-br from-violet-500 to-purple-700 text-white ring-2 ring-violet-400/65',
  },
] as const;

export const RANKED_LEAGUE_TIERS: readonly LeagueTierConfig[] = LEAGUE_TIERS.filter(
  (tier) => tier.id !== 'unranked',
);

export function getLeagueTierById(id: LeagueTierId): LeagueTierConfig {
  return LEAGUE_TIERS.find((tier) => tier.id === id) ?? LEAGUE_TIERS[0];
}

export function getLeagueTierForPercentile(
  percentile: number | null | undefined,
  monthValidAnswers: number,
  leagueRank?: number,
): LeagueTierConfig {
  if (
    percentile === null ||
    percentile === undefined ||
    !Number.isFinite(percentile) ||
    monthValidAnswers < LEAGUE_MODEL_CONFIG.MIN_MONTH_VALID_ANSWERS
  ) {
    return LEAGUE_TIERS[0]; // Não classificado
  }

  // Os 3 primeiros da liderança da Liga são sempre da liga Ametista
  if (leagueRank !== undefined && leagueRank >= 1 && leagueRank <= 3) {
    return RANKED_LEAGUE_TIERS[RANKED_LEAGUE_TIERS.length - 1];
  }

  const clamped = Math.max(0, Math.min(100, Math.round(percentile * 10) / 10));
  for (const tier of RANKED_LEAGUE_TIERS) {
    if (tier.minPercentile !== null && tier.maxPercentile !== null) {
      if (clamped >= tier.minPercentile && clamped < tier.maxPercentile) {
        return tier;
      }
    }
  }
  return RANKED_LEAGUE_TIERS[RANKED_LEAGUE_TIERS.length - 1]; // Ametista
}

/** Frase-guia oficial exibida ao aluno (sem expor pormenores da fórmula) */
export const LEAGUE_IMPROVEMENT_GUIDANCE =
  'Para subir seu percentil, mantenha uma rotina diária de questões, varie os assuntos estudados e busque evoluir sua taxa de acertos, inclusive em questões mais desafiadoras.';

/** Limiares determinísticos do motor anti-exploração / detecção de outliers */
export const LEAGUE_ANTICHEAT_CONFIG = {
  /** Pontuação de risco mínima para quarentena automática temporária */
  QUARANTINE_RISK_THRESHOLD: 70,
  /** Rajada sobre-humana: bloco de N respostas com intervalo mediano < X ms */
  BURST_MIN_COUNT: 15,
  BURST_MEDIAN_INTERVAL_MS: 4_000,
  BURST_FIVE_MIN_COUNT: 40,
  BURST_RISK_WEIGHT: 45,
  /** Acerto incompatível com velocidade de leitura */
  FAST_ACC_MIN_COUNT: 20,
  FAST_ACC_MAX_INTERVAL_MS: 6_000,
  FAST_ACC_MIN_RATE: 0.85,
  FAST_ACC_RISK_WEIGHT: 55,
  /** Cadência robótica (intervalos quase idênticos) */
  ROBOTIC_MIN_COUNT: 25,
  ROBOTIC_MAX_STDDEV_MS: 600,
  ROBOTIC_MAX_INTERVAL_MS: 120_000,
  ROBOTIC_RISK_WEIGHT: 40,
  /** Inversão psicométrica severa (acerta difíceis e erra fáceis) */
  INVERSION_MIN_QUESTIONS: 60,
  INVERSION_MIN_HARD_ACC: 0.90,
  INVERSION_MAX_EASY_ACC: 0.45,
  INVERSION_MIN_PER_BUCKET: 12,
  INVERSION_RISK_WEIGHT: 35,
  /** Farming extremo diário ou semanal */
  EXTREME_DAILY_COUNT: 400,
  EXTREME_WEEKLY_COUNT: 2_500,
  EXTREME_VOLUME_RISK_WEIGHT: 40,
  /** Cooldown em dias após absolvição pelo Admin */
  CLEARED_COOLDOWN_DAYS: 7,
} as const;

export const USERNAME_REGEX = /^[a-zA-Z0-9._-]{3,24}$/;

export function normalizeUsername(value: string | null | undefined): string | null {
  if (!value) return null;
  const cleaned = value.trim().replace(/^@+/, '');
  if (!cleaned) return null;
  return cleaned;
}

export function isValidUsername(value: string): boolean {
  return USERNAME_REGEX.test(value);
}
