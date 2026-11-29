import type { LeagueTierId } from '@/config/leagueConfig';

export const RANKING_TABS = ['league', 'volume', 'xp'] as const;
export type RankingTab = (typeof RANKING_TABS)[number];

export const RANKING_MODALITIES = [
  'Residência', 'Revalida', 'Título de Especialista', 'Graduação / Internato',
] as const;
export type RankingModality = (typeof RANKING_MODALITIES)[number];

export type RankingStatus = 'unranked' | 'calibrando' | 'provisional' | 'official';

export type IntegrityStatus =
  | 'normal'
  | 'quarantined'
  | 'cleared'
  | 'suspended_month'
  | 'suspended_permanent';

export interface LeagueComponentsBreakdown {
  /** Desempenho ajustado (0..100) */
  performance: number;
  /** Variedade por subfoco (0..100) */
  variety: number;
  /** Constância diária (0..100) */
  consistency: number;
  /** Número efetivo de subfocos (Shannon) */
  effectiveSubfocos: number;
  /** Pilar mais fraco para dica automática */
  weakestPillar: 'performance' | 'variety' | 'consistency';
}

export interface LeagueMedalRecord {
  leagueMonth: string; // 'YYYY-MM'
  leagueTier: Exclude<LeagueTierId, 'unranked'>;
  percentile: number;
  leagueScore: number;
  rankPosition: number;
  totalEligible: number;
  validMonthAnswers: number;
  closedAt: string;
}

export interface LeaderboardStudent {
  rank: number;
  /** Identificador público seguro (hash anonimizado para terceiros ou UUID para o próprio aluno) */
  userId: string;
  /** Slug/handle para abrir o perfil público (username ou token público) */
  publicHandle: string;
  /** Nome exibido: username (se definido) ou nome completo */
  displayName: string;
  /** Mantido por compatibilidade com componentes legados */
  name: string;
  username?: string | null;
  avatarUrl?: string | null;
  college: string;
  specialtyTarget: string;
  bancaFoco: string;
  level: number;
  xp: number;
  /** Total de questões resolvidas (sem teto, usado no Ranking de Volume) */
  totalVolumeAnswered: number;
  /** Questões resolvidas no mês da liga (sem teto) */
  monthVolumeAnswered: number;
  /** Respostas válidas na janela de momento (com teto de 50/dia e 1ª tentativa) */
  totalAnswered: number;
  /** Respostas válidas dentro do mês da liga (corte de elegibilidade = 150) */
  monthValidAnswers: number;
  totalCorrect: number;
  accuracy: number;
  theta: number;
  standardError: number;
  reliability: number;
  /** Score da Liga TRI v4.1 (0,00 a 100,00) */
  leagueScore: number;
  /** Alias para compatibilidade com código legado */
  adjustedScore: number;
  /** Percentil contínuo 0,0 a 100,0 com 1 casa decimal */
  percentile: number;
  /** Ex.: "87,4" ou "Não classificado" */
  formattedPercentile: string;
  leagueTier: LeagueTierId;
  components?: LeagueComponentsBreakdown;
  rankingStatus: Exclude<RankingStatus, 'unranked'>;
  isOfficial: boolean;
  isCurrentUser: boolean;
}

export interface StudentWeeklyDataPoint {
  week: string;
  dateLabel: string;
  percentile: number;
  leagueScore?: number;
  accuracy: number;
  totalAnswered: number;
  rank: number;
  xp: number;
}

export interface LeaderboardResponse {
  success: true;
  leagueMonth: string; // 'YYYY-MM'
  daysRemainingInMonth: number;
  isProvisionalBoard: boolean;
  totalCandidates: number;
  globalTotalCandidates: number;
  eligibleCount: number;
  /** Aliases de compatibilidade */
  officialCount: number;
  provisionalCount: number;
  calibrandoCount: number;
  volumeCount: number;
  scopeTotal: number;
  currentUser: LeaderboardStudent | null;
  currentUserProgress: {
    totalAnswered: number;
    monthValidAnswers: number;
    minMonthAnswers: number;
    missingForLeague: number;
    rankingStatus: RankingStatus;
    leagueTier: LeagueTierId;
    missingForNextTier: number;
    nextTierName: string;
    totalXP: number;
    level: number;
    rankingOptOut: boolean;
    integrityStatus: IntegrityStatus;
    /** Rendimento privado do próprio usuário mesmo se opt-out ou em avaliação */
    privateLeagueScore: number;
    privateEstimatedPercentile: number | null;
    privateComponents?: LeagueComponentsBreakdown;
  };
  currentScopeRank: number | null;
  leaders: LeaderboardStudent[];
  candidates: LeaderboardStudent[];
  offset: number;
  limit: number;
  platformScores?: number[];
  generatedAt: string;
  tab: RankingTab;
  tierFilter?: LeagueTierId | '';
  history?: StudentWeeklyDataPoint[];
}

export interface PublicStudentProfileResponse {
  success: true;
  profile: {
    publicHandle: string;
    displayName: string;
    username: string | null;
    avatarUrl: string | null;
    college: string;
    specialtyTarget: string;
    bancaFoco: string;
    graduationYear: number | null;
    state: string | null;
    leagueMonth: string;
    leagueTier: LeagueTierId;
    percentile: number | null;
    formattedPercentile: string;
    leagueScore: number;
    rank: number | null;
    totalEligible: number;
    monthValidAnswers: number;
    totalVolumeAnswered: number;
    accuracy: number;
    level: number;
    xp: number;
    components?: LeagueComponentsBreakdown;
    medals: LeagueMedalRecord[];
  };
}
