import {
  LEAGUE_MODEL_CONFIG,
  normalizeUsername,
  type LeagueTierId,
} from '@/config/leagueConfig';
import {
  calculateLeaguePercentile,
  evaluateStudentLeague,
  getDaysRemainingInLeagueMonth,
  getLeagueMonthKey,
  formatSaoPauloDayKey,
  type RawLeagueAttempt,
} from './leagueModel';
import { assessStudentIntegrity, type AntiCheatAssessment } from './leagueAntiCheat';
import type {
  IntegrityStatus,
  LeaderboardResponse,
  LeaderboardStudent,
  LeagueComponentsBreakdown,
  RankingModality,
  RankingTab,
  StudentWeeklyDataPoint,
} from '@/types/ranking';
import { calculateQuestionXP, calculateLevel } from './xpModel';

export interface RankingAnswer {
  user_id: string;
  question_id: string;
  is_correct: boolean;
  first_is_correct?: boolean | null;
  first_answered_at?: string | null;
  banca: string | null;
  subfoco?: string | null;
  answered_at: string | null;
  attempts?: Array<{ isCorrect?: boolean; timestamp?: number }> | null;
}

export interface RankingQuestion {
  id: string;
  difficulty: string | null;
  is_anulada: boolean | null;
  correct_answer: string | null;
  modalidade: string | null;
  subfoco?: string | null;
}

export interface RankingProfile {
  id: string;
  name: string | null;
  username?: string | null;
  avatar_url?: string | null;
  college: string | null;
  specialty_target: string | null;
  graduation_year?: number | null;
  state?: string | null;
  ranking_opt_out?: boolean | null;
  public_profile_enabled?: boolean | null;
  deleted_at?: string | null;
}

export interface IntegrityFlagRecord {
  user_id: string;
  status: Exclude<IntegrityStatus, 'normal'>;
  cooldown_until?: string | null;
}

export interface RankingFilterOptions {
  modalidade?: RankingModality;
  banca?: string;
  institutions?: string[];
  tab?: RankingTab;
  tierFilter?: LeagueTierId | '';
  currentUserId?: string;
  limit: number;
  offset: number;
  includePlatformScores?: boolean;
}

export interface ScoredCandidate {
  userId: string;
  displayName: string;
  username: string | null;
  avatarUrl: string | null;
  college: string;
  specialtyTarget: string;
  bancaFoco: string;
  graduationYear: number | null;
  state: string | null;
  totalVolumeAnswered: number;
  monthVolumeAnswered: number;
  totalAnswered: number;
  monthValidAnswers: number;
  totalCorrect: number;
  accuracy: number;
  theta: number;
  standardError: number;
  reliability: number;
  leagueScore: number;
  xp: number;
  level: number;
  components: LeagueComponentsBreakdown;
  isEligibleForLeague: boolean;
  rankingOptOut: boolean;
  publicProfileEnabled: boolean;
  integrityStatus: IntegrityStatus;
  rawLeagueAttempts: RawLeagueAttempt[];
}

export interface AutoFlagEvent {
  userId: string;
  leagueMonth: string;
  assessment: AntiCheatAssessment;
}

export interface LeaderboardSnapshot {
  leagueMonth: string;
  referenceMs: number;
  /** Elegíveis públicos (sem opt-out, sem quarentena/suspensão, >= 150 válidas no mês) */
  leagueEligible: ScoredCandidate[];
  /** Todos os públicos ativos para abas Volume e XP (sem opt-out, sem quarentena/suspensão) */
  publicActive: ScoredCandidate[];
  /** Todos os candidatos por userId (inclusive privados/unranked/quarentenados para visão própria) */
  allByUserId: Map<string, ScoredCandidate>;
  byModality: Map<RankingModality, ScoredCandidate[]>;
  leagueRanks: Map<string, number>;
  leagueScores: number[];
  autoFlags: AutoFlagEvent[];
  generatedAt: string;
}

export function getRankingModality(value: string | null): RankingModality | undefined {
  const label = value?.normalize('NFD').replace(/\p{Diacritic}/gu, '').trim().toLowerCase();
  if (label === 'acesso direto' || label?.startsWith('residencia') || label?.startsWith('r+')) return 'Residência';
  if (label === 'revalida') return 'Revalida';
  if (label?.startsWith('titulo')) return 'Título de Especialista';
  if (label?.startsWith('graduacao') || label === 'internato' || label === 'ciclo basico') return 'Graduação / Internato';
}

function resolveDisplayName(profile: RankingProfile | undefined): { displayName: string; username: string | null } {
  const username = normalizeUsername(profile?.username);
  if (username) return { displayName: `@${username}`, username };
  const fullName = profile?.name?.trim();
  return { displayName: fullName || 'Estudante', username: null };
}

function extractFirstAttempt(answer: RankingAnswer): { timestamp: number; correct: boolean } {
  if (answer.first_answered_at) {
    const ts = Date.parse(answer.first_answered_at);
    if (Number.isFinite(ts) && ts > 0) {
      return { timestamp: ts, correct: answer.first_is_correct ?? answer.is_correct };
    }
  }
  if (Array.isArray(answer.attempts) && answer.attempts.length > 0) {
    const first = answer.attempts[0];
    if (first && typeof first.timestamp === 'number' && first.timestamp > 0) {
      return { timestamp: first.timestamp, correct: Boolean(first.isCorrect) };
    }
  }
  const fallbackTs = answer.answered_at ? Date.parse(answer.answered_at) || 0 : 0;
  return { timestamp: fallbackTs, correct: Boolean(answer.is_correct) };
}

export function buildStudentWeeklyHistory(
  attempts: RawLeagueAttempt[],
  leagueScores: number[],
  referenceMs: number = Date.now(),
): StudentWeeklyDataPoint[] {
  const points: StudentWeeklyDataPoint[] = [];
  const ONE_WEEK_MS = 7 * 86_400_000;

  for (let w = 7; w >= 0; w--) {
    const cutoff = referenceMs - w * ONE_WEEK_MS;
    const weekLabel = `Sem ${8 - w}`;
    const date = new Date(cutoff);
    const dateLabel = `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}`;

    const past = attempts.filter((a) => a.timestamp <= cutoff);
    if (past.length === 0) {
      points.push({ week: weekLabel, dateLabel, percentile: 0, leagueScore: 0, accuracy: 0, totalAnswered: 0, rank: leagueScores.length, xp: 0 });
      continue;
    }

    const evaluation = evaluateStudentLeague(past, cutoff);
    const perc = calculateLeaguePercentile(evaluation.leagueScore, leagueScores);
    const xp = past.reduce((acc, a) => acc + calculateQuestionXP(a.correct), 0);
    const estRank = Math.max(1, Math.round(leagueScores.length * (1 - perc.percentile / 100)));

    points.push({
      week: weekLabel,
      dateLabel,
      percentile: perc.percentile,
      leagueScore: evaluation.leagueScore,
      accuracy: Math.round(evaluation.accuracy * 10) / 10,
      totalAnswered: evaluation.validWindowAnswers,
      rank: estRank,
      xp: Math.round(xp * 10) / 10,
    });
  }
  return points;
}

export function createLeaderboardSnapshot(
  answers: RankingAnswer[],
  questions: RankingQuestion[],
  profiles: RankingProfile[],
  integrityFlags: IntegrityFlagRecord[] = [],
  referenceMs: number = Date.now(),
): LeaderboardSnapshot {
  const leagueMonth = getLeagueMonthKey(referenceMs);
  const questionsById = new Map(questions.map((q) => [q.id, q]));
  const profilesById = new Map(profiles.map((p) => [p.id, p]));
  const modalityById = new Map(questions.map((q) => [q.id, getRankingModality(q.modalidade)]));
  const flagsByUser = new Map(integrityFlags.map((f) => [f.user_id, f]));

  const answersByUser = new Map<string, RankingAnswer[]>();
  for (const answer of answers) {
    const list = answersByUser.get(answer.user_id) ?? [];
    list.push(answer);
    answersByUser.set(answer.user_id, list);
  }

  const allByUserId = new Map<string, ScoredCandidate>();
  const leagueEligible: ScoredCandidate[] = [];
  const publicActive: ScoredCandidate[] = [];
  const byModality = new Map<RankingModality, ScoredCandidate[]>();
  const autoFlags: AutoFlagEvent[] = [];

  for (const [userId, userAnswers] of answersByUser) {
    const profile = profilesById.get(userId);
    const { displayName, username } = resolveDisplayName(profile);
    const isSoftDeleted = Boolean(profile?.deleted_at);
    const rankingOptOut = Boolean(profile?.ranking_opt_out) || isSoftDeleted;
    const publicProfileEnabled = profile?.public_profile_enabled !== false && !rankingOptOut;

    const rawLeagueAttempts: RawLeagueAttempt[] = [];
    const antiCheatInputs: Array<{ timestamp: number; correct: boolean; difficulty?: string | null }> = [];
    const bancaCounts = new Map<string, number>();
    let xp = 0;
    let totalVolumeAnswered = 0;
    let monthVolumeAnswered = 0;

    for (const answer of userAnswers) {
      const qId = answer.question_id?.trim();
      const question = questionsById.get(qId);
      if (!question) continue;
      const isAnulada = Boolean(question.is_anulada || question.correct_answer?.trim().toUpperCase() === 'ANULADA');
      if (isAnulada) continue;

      const { timestamp, correct } = extractFirstAttempt(answer);
      if (timestamp <= 0) continue;

      totalVolumeAnswered++;
      if (formatSaoPauloDayKey(timestamp).slice(0, 7) === leagueMonth) {
        monthVolumeAnswered++;
      }
      xp += calculateQuestionXP(correct);

      const bancaName = answer.banca?.trim();
      if (bancaName && bancaName !== 'Geral' && bancaName !== 'Todas') {
        bancaCounts.set(bancaName, (bancaCounts.get(bancaName) ?? 0) + 1);
      }

      rawLeagueAttempts.push({
        question_id: question.id,
        difficulty: question.difficulty,
        subfoco: answer.subfoco || question.subfoco || 'Geral',
        correct,
        timestamp,
        isAnulada: false,
      });

      antiCheatInputs.push({
        timestamp,
        correct,
        difficulty: question.difficulty,
      });
    }

    // Avaliação antifraude + cruzamento com decisão manual do Admin
    const existingFlag = flagsByUser.get(userId);
    let integrityStatus: IntegrityStatus = existingFlag?.status ?? 'normal';
    const inCooldown =
      existingFlag?.status === 'cleared' &&
      existingFlag.cooldown_until &&
      Date.parse(existingFlag.cooldown_until) > referenceMs;

    if (
      integrityStatus !== 'suspended_month' &&
      integrityStatus !== 'suspended_permanent' &&
      integrityStatus !== 'quarantined' &&
      !inCooldown
    ) {
      const assessment = assessStudentIntegrity(antiCheatInputs, referenceMs);
      if (assessment.shouldQuarantine) {
        integrityStatus = 'quarantined';
        autoFlags.push({ userId, leagueMonth, assessment });
      }
    }

    const evaluation = evaluateStudentLeague(rawLeagueAttempts, referenceMs);
    const topBanca = Array.from(bancaCounts).sort(([a, ca], [b, cb]) => cb - ca || a.localeCompare(b, 'pt-BR'))[0];

    const candidate: ScoredCandidate = {
      userId,
      displayName,
      username,
      avatarUrl: profile?.avatar_url ?? null,
      college: profile?.college?.trim() ?? '',
      specialtyTarget: profile?.specialty_target?.trim() ?? '',
      bancaFoco: topBanca?.[0] ?? 'Todas',
      graduationYear: profile?.graduation_year ?? null,
      state: profile?.state ?? null,
      totalVolumeAnswered,
      monthVolumeAnswered,
      totalAnswered: evaluation.validWindowAnswers,
      monthValidAnswers: evaluation.monthValidAnswers,
      totalCorrect: evaluation.correctCount,
      accuracy: evaluation.accuracy,
      theta: evaluation.thetaEffective,
      standardError: evaluation.standardError,
      reliability: evaluation.reliability,
      leagueScore: evaluation.leagueScore,
      xp,
      level: calculateLevel(xp),
      components: evaluation.components,
      isEligibleForLeague: evaluation.isEligibleForLeague,
      rankingOptOut,
      publicProfileEnabled,
      integrityStatus,
      rawLeagueAttempts,
    };

    allByUserId.set(userId, candidate);

    const isRestricted =
      rankingOptOut ||
      integrityStatus === 'quarantined' ||
      integrityStatus === 'suspended_month' ||
      integrityStatus === 'suspended_permanent';

    if (isRestricted) continue;

    publicActive.push(candidate);
    if (candidate.isEligibleForLeague) {
      leagueEligible.push(candidate);

      // Recorte por modalidade
      const byMod = new Map<RankingModality, RawLeagueAttempt[]>();
      for (const att of rawLeagueAttempts) {
        const mod = modalityById.get(att.question_id);
        if (!mod) continue;
        const list = byMod.get(mod) ?? [];
        list.push(att);
        byMod.set(mod, list);
      }
      for (const [mod, modAttempts] of byMod) {
        const modEval = evaluateStudentLeague(modAttempts, referenceMs);
        if (!modEval.isEligibleForLeague) continue;
        const list = byModality.get(mod) ?? [];
        list.push({
          ...candidate,
          totalAnswered: modEval.validWindowAnswers,
          monthValidAnswers: modEval.monthValidAnswers,
          totalCorrect: modEval.correctCount,
          accuracy: modEval.accuracy,
          theta: modEval.thetaEffective,
          standardError: modEval.standardError,
          reliability: modEval.reliability,
          leagueScore: modEval.leagueScore,
          components: modEval.components,
        });
        byModality.set(mod, list);
      }
    }
  }

  const compareLeague = (a: ScoredCandidate, b: ScoredCandidate) =>
    b.leagueScore - a.leagueScore ||
    b.accuracy - a.accuracy ||
    b.monthValidAnswers - a.monthValidAnswers ||
    a.userId.localeCompare(b.userId);

  leagueEligible.sort(compareLeague);
  for (const cohort of byModality.values()) cohort.sort(compareLeague);

  return {
    leagueMonth,
    referenceMs,
    leagueEligible,
    publicActive,
    allByUserId,
    byModality,
    leagueRanks: new Map(leagueEligible.map((c, idx) => [c.userId, idx + 1])),
    leagueScores: leagueEligible.map((c) => c.leagueScore),
    autoFlags,
    generatedAt: new Date(referenceMs).toISOString(),
  };
}

export function buildLeaderboardResponse(
  snapshot: LeaderboardSnapshot,
  filters: RankingFilterOptions,
  anonymizeId: (id: string) => string,
): LeaderboardResponse {
  const { tab = 'league', offset, limit, currentUserId, tierFilter = '' } = filters;
  const institutions = filters.institutions?.map((i) => i.toLowerCase()) ?? [];
  const banca = filters.banca?.toLowerCase();

  const matchesMeta = (candidate: ScoredCandidate) => {
    if (banca && banca !== 'todas' && candidate.bancaFoco.toLowerCase() !== banca) return false;
    return institutions.length === 0 || institutions.some((inst) => candidate.college.toLowerCase().includes(inst));
  };

  const baseLeaguePool = (
    filters.modalidade ? snapshot.byModality.get(filters.modalidade) ?? [] : snapshot.leagueEligible
  ).filter(matchesMeta);

  const baseVolumePool = snapshot.publicActive.filter(matchesMeta);

  const scoresForPercentile = baseLeaguePool.map((c) => c.leagueScore);

  const leagueRankInPool = new Map(baseLeaguePool.map((c, idx) => [c.userId, idx + 1]));

  const toStudent = (candidate: ScoredCandidate, rank: number): LeaderboardStudent => {
    const isCurrentUser = candidate.userId === currentUserId;
    const poolLeagueRank = leagueRankInPool.get(candidate.userId);
    const perc = candidate.isEligibleForLeague
      ? calculateLeaguePercentile(candidate.leagueScore, scoresForPercentile, poolLeagueRank)
      : { percentile: 0, formattedPercentile: 'Não classificado', leagueTier: 'unranked' as LeagueTierId };

    const anonId = anonymizeId(candidate.userId);
    const publicHandle = candidate.username || anonId;

    return {
      rank,
      userId: isCurrentUser ? candidate.userId : anonId,
      publicHandle,
      displayName: candidate.displayName,
      name: candidate.displayName,
      username: candidate.username,
      avatarUrl: candidate.avatarUrl,
      college: candidate.college,
      specialtyTarget: candidate.specialtyTarget,
      bancaFoco: candidate.bancaFoco,
      level: candidate.level,
      xp: Math.round(candidate.xp * 10) / 10,
      totalVolumeAnswered: candidate.totalVolumeAnswered,
      monthVolumeAnswered: candidate.monthVolumeAnswered,
      totalAnswered: candidate.totalAnswered,
      monthValidAnswers: candidate.monthValidAnswers,
      totalCorrect: candidate.totalCorrect,
      accuracy: Math.round(candidate.accuracy * 10) / 10,
      theta: Math.round(candidate.theta * 1000) / 1000,
      standardError: Math.round(candidate.standardError * 1000) / 1000,
      reliability: Math.round(candidate.reliability * 1000) / 1000,
      leagueScore: candidate.leagueScore,
      adjustedScore: candidate.leagueScore,
      percentile: perc.percentile,
      formattedPercentile: perc.formattedPercentile,
      leagueTier: perc.leagueTier,
      components: isCurrentUser ? candidate.components : undefined,
      rankingStatus: candidate.isEligibleForLeague ? 'official' : 'provisional',
      isOfficial: candidate.isEligibleForLeague,
      isCurrentUser,
    };
  };

  let scoped: ScoredCandidate[];
  if (tab === 'volume') {
    scoped = [...baseVolumePool].sort(
      (a, b) =>
        b.monthVolumeAnswered - a.monthVolumeAnswered ||
        b.totalVolumeAnswered - a.totalVolumeAnswered ||
        a.userId.localeCompare(b.userId),
    );
  } else if (tab === 'xp') {
    scoped = [...baseVolumePool].sort(
      (a, b) => b.xp - a.xp || b.totalVolumeAnswered - a.totalVolumeAnswered || a.userId.localeCompare(b.userId),
    );
  } else {
    scoped = tierFilter
      ? baseLeaguePool.filter((c) => {
          const p = calculateLeaguePercentile(c.leagueScore, scoresForPercentile);
          return p.leagueTier === tierFilter;
        })
      : baseLeaguePool;
  }

  const currentCandidate = currentUserId ? snapshot.allByUserId.get(currentUserId) : undefined;
  const globalLeagueRank = currentUserId ? snapshot.leagueRanks.get(currentUserId) : undefined;
  const scopeIndex = currentUserId ? scoped.findIndex((c) => c.userId === currentUserId) : -1;

  const isCurrentPublicEligible = Boolean(
    currentCandidate &&
      globalLeagueRank &&
      !currentCandidate.rankingOptOut &&
      currentCandidate.integrityStatus !== 'quarantined' &&
      currentCandidate.integrityStatus !== 'suspended_month' &&
      currentCandidate.integrityStatus !== 'suspended_permanent',
  );

  const currentUserStudent =
    isCurrentPublicEligible && currentCandidate && globalLeagueRank
      ? toStudent(currentCandidate, globalLeagueRank)
      : null;

  const monthValid = currentCandidate?.monthValidAnswers ?? 0;
  const minMonth = LEAGUE_MODEL_CONFIG.MIN_MONTH_VALID_ANSWERS;
  const missingForLeague = Math.max(0, minMonth - monthValid);

  const privateEstimated =
    currentCandidate && currentCandidate.totalAnswered > 0 && snapshot.leagueScores.length > 0
      ? calculateLeaguePercentile(currentCandidate.leagueScore, snapshot.leagueScores)
      : null;

  const currentUserHistory = currentCandidate
    ? buildStudentWeeklyHistory(currentCandidate.rawLeagueAttempts, snapshot.leagueScores, snapshot.referenceMs)
    : undefined;

  return {
    success: true,
    leagueMonth: snapshot.leagueMonth,
    daysRemainingInMonth: getDaysRemainingInLeagueMonth(snapshot.referenceMs),
    isProvisionalBoard: true,
    totalCandidates: baseLeaguePool.length,
    globalTotalCandidates: snapshot.leagueEligible.length,
    eligibleCount: baseLeaguePool.length,
    officialCount: baseLeaguePool.length,
    provisionalCount: baseVolumePool.length - baseLeaguePool.length,
    calibrandoCount: Math.max(0, baseVolumePool.length - baseLeaguePool.length),
    volumeCount: baseVolumePool.length,
    scopeTotal: scoped.length,
    currentUser: currentUserStudent,
    currentUserProgress: {
      totalAnswered: currentCandidate?.totalAnswered ?? 0,
      monthValidAnswers: monthValid,
      minMonthAnswers: minMonth,
      missingForLeague,
      rankingStatus: isCurrentPublicEligible ? 'official' : 'unranked',
      leagueTier: currentUserStudent?.leagueTier ?? 'unranked',
      missingForNextTier: missingForLeague,
      nextTierName: 'Liga TRI',
      totalXP: currentCandidate ? Math.round(currentCandidate.xp * 10) / 10 : 0,
      level: currentCandidate?.level ?? 1,
      rankingOptOut: Boolean(currentCandidate?.rankingOptOut),
      integrityStatus: currentCandidate?.integrityStatus ?? 'normal',
      privateLeagueScore: currentCandidate?.leagueScore ?? 0,
      privateEstimatedPercentile: privateEstimated?.percentile ?? null,
      privateComponents: currentCandidate?.components,
    },
    currentScopeRank: scopeIndex < 0 ? null : scopeIndex + 1,
    leaders: scoped.slice(0, 3).map((c, i) => toStudent(c, i + 1)),
    candidates: scoped.slice(offset, offset + limit).map((c, i) => toStudent(c, offset + i + 1)),
    offset,
    limit,
    platformScores:
      filters.includePlatformScores === false ? undefined : snapshot.leagueEligible.map((c) => c.accuracy),
    generatedAt: snapshot.generatedAt,
    tab,
    tierFilter,
    history: currentUserHistory,
  };
}
