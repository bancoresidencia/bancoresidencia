import crypto from 'node:crypto';
import { getSupabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabase/adminClient';
import { CANONICAL_QUESTION_TABLES, isUuidIdentifier } from '@/services/canonicalQuestionStore';
import {
  buildLeaderboardResponse,
  createLeaderboardSnapshot,
  type IntegrityFlagRecord,
  type LeaderboardSnapshot,
  type RankingAnswer,
  type RankingFilterOptions,
  type RankingProfile,
  type RankingQuestion,
} from '@/utils/leaderboard';
import { calculateLeaguePercentile, getLeagueMonthKey } from '@/utils/leagueModel';
import { normalizeUsername } from '@/config/leagueConfig';
import type { LeagueMedalRecord, PublicStudentProfileResponse } from '@/types/ranking';

const CACHE_TTL_MS = 120_000;
const QUESTION_CACHE_TTL_MS = 30 * 60_000;
const ANSWER_PAGE_SIZE = 1000;
const LOOKUP_BATCH_SIZE = 250;
const LOOKUP_CONCURRENCY = 8;
const QUESTION_COLUMNS = 'id, difficulty, is_anulada, correct_answer, modalidade, subfoco';

type Database = ReturnType<typeof getSupabaseAdmin>;

let cached: { snapshot: LeaderboardSnapshot; expiresAt: number } | undefined;
let pendingSnapshot: Promise<LeaderboardSnapshot> | undefined;
const questionMetadataCache = new Map<string, { question: RankingQuestion; expiresAt: number }>();

export function invalidateRankingSnapshotCache(): void {
  cached = undefined;
}

export function createPublicHandleHash(userId: string): string {
  return `anon_${crypto.createHash('sha256').update(userId).digest('hex').slice(0, 10)}`;
}

async function loadAnswers(database: Database): Promise<RankingAnswer[]> {
  const answers: RankingAnswer[] = [];
  let afterId: string | undefined;
  let useExtendedColumns = true;

  while (true) {
    const columns = useExtendedColumns
      ? 'id, user_id, question_id, is_correct, first_is_correct, first_answered_at, banca, subfoco, answered_at, attempts'
      : 'id, user_id, question_id, is_correct, banca, subfoco, answered_at, attempts';

    let query = database
      .from('user_answers')
      .select(columns)
      .is('written_answer', null)
      .order('id')
      .limit(ANSWER_PAGE_SIZE);
    if (afterId) query = query.gt('id', afterId);

    const { data, error } = await query;
    if (error) {
      if (useExtendedColumns && /first_answered_at|first_is_correct/i.test(error.message)) {
        useExtendedColumns = false;
        continue;
      }
      throw new Error('Falha ao consultar as respostas do ranking.');
    }
    if (!data || data.length === 0) return answers;

    for (const row of data as unknown as Array<RankingAnswer & { id: string }>) {
      answers.push(row);
    }
    afterId = (data[data.length - 1] as unknown as { id: string }).id;
  }
}

async function loadInBatches<T>(keys: string[], load: (batch: string[]) => Promise<T[]>): Promise<T[]> {
  const result: T[] = [];
  const windowSize = LOOKUP_BATCH_SIZE * LOOKUP_CONCURRENCY;
  for (let start = 0; start < keys.length; start += windowSize) {
    const requests: Promise<T[]>[] = [];
    for (let offset = start; offset < Math.min(keys.length, start + windowSize); offset += LOOKUP_BATCH_SIZE) {
      requests.push(load(keys.slice(offset, offset + LOOKUP_BATCH_SIZE)));
    }
    for (const page of await Promise.all(requests)) result.push(...page);
  }
  return result;
}

async function loadQuestions(database: Database, ids: string[]): Promise<RankingQuestion[]> {
  const now = Date.now();
  const found = new Map<string, RankingQuestion>();
  const missingIds: string[] = [];

  for (const id of ids) {
    const entry = questionMetadataCache.get(id);
    if (entry && entry.expiresAt > now) {
      found.set(id, entry.question);
    } else {
      missingIds.push(id);
    }
  }

  if (missingIds.length === 0) {
    return Array.from(found.values());
  }

  const query = async (table: string, batchIds: string[]): Promise<RankingQuestion[]> => {
    const { data, error } = await database.from(table).select(QUESTION_COLUMNS).in('id', batchIds);
    if (error || !data) throw new Error(`Falha ao consultar o acervo do ranking: ${table}.`);
    return data as unknown as RankingQuestion[];
  };

  const expiresAt = now + QUESTION_CACHE_TTL_MS;
  const canonical = await Promise.all(CANONICAL_QUESTION_TABLES.map((table) => query(table, missingIds)));
  for (const questions of canonical) {
    for (const question of questions) {
      if (!found.has(question.id)) {
        found.set(question.id, question);
        questionMetadataCache.set(question.id, { question, expiresAt });
      }
    }
  }

  const legacyIds = missingIds.filter((id) => !found.has(id) && isUuidIdentifier(id));
  if (legacyIds.length > 0) {
    for (const question of await query('questions', legacyIds)) {
      found.set(question.id, question);
      questionMetadataCache.set(question.id, { question, expiresAt });
    }
  }
  return Array.from(found.values());
}

async function loadProfilesBatch(database: Database, ids: string[]): Promise<RankingProfile[]> {
  const extended = await database
    .from('profiles')
    .select('id, name, username, avatar_url, college, specialty_target, graduation_year, state, ranking_opt_out, public_profile_enabled, deleted_at')
    .in('id', ids);

  if (!extended.error && extended.data) {
    return extended.data as unknown as RankingProfile[];
  }

  // Fallback permitido estritamente se alguma coluna nova ainda não existir (42703);
  // em qualquer outro erro transitório, falha fechado (fail-closed) para nunca expor perfis privados/opted-out.
  if (extended.error?.code === '42703') {
    const fallback = await database
      .from('profiles')
      .select('id, name, username, avatar_url, college, specialty_target, graduation_year, state, ranking_opt_out, public_profile_enabled')
      .in('id', ids);
    if (!fallback.error && fallback.data) {
      return fallback.data as unknown as RankingProfile[];
    }
  }

  throw new Error('Falha ao consultar os perfis do ranking.');
}

async function loadIntegrityFlags(database: Database, leagueMonth: string): Promise<IntegrityFlagRecord[]> {
  const { data, error } = await database
    .from('league_integrity_flags')
    .select('user_id, status, cooldown_until, league_month')
    .or(`league_month.eq.${leagueMonth},status.eq.suspended_permanent`);

  if (error || !data) {
    // Se a tabela ainda não foi migrada no remoto, segue sem bloquear o ranking
    return [];
  }

  const byUser = new Map<string, IntegrityFlagRecord>();
  for (const row of data as unknown as Array<IntegrityFlagRecord & { league_month: string }>) {
    const existing = byUser.get(row.user_id);
    // Suspensão permanente prevalece sobre qualquer status mensal
    if (!existing || row.status === 'suspended_permanent') {
      byUser.set(row.user_id, {
        user_id: row.user_id,
        status: row.status,
        cooldown_until: row.cooldown_until,
      });
    }
  }
  return Array.from(byUser.values());
}

async function persistAutoQuarantineFlags(database: Database, snapshot: LeaderboardSnapshot): Promise<void> {
  if (snapshot.autoFlags.length === 0) return;

  const rows = snapshot.autoFlags.map((flag) => ({
    user_id: flag.userId,
    league_month: flag.leagueMonth,
    status: 'quarantined',
    risk_score: flag.assessment.riskScore,
    reasons: flag.assessment.reasons,
    evidence: flag.assessment.evidence,
    auto_quarantined: true,
    detected_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  }));

  await database
    .from('league_integrity_flags')
    .upsert(rows, { onConflict: 'user_id,league_month', ignoreDuplicates: false })
    .then(() => undefined, () => undefined);
}

async function loadSnapshot(): Promise<LeaderboardSnapshot> {
  if (!isSupabaseAdminConfigured()) throw new Error('Consulta consolidada ao ranking indisponível.');
  const database = getSupabaseAdmin();
  const referenceMs = Date.now();
  const leagueMonth = getLeagueMonthKey(referenceMs);

  const answers = await loadAnswers(database);
  const questionIds = [...new Set(answers.map((a) => a.question_id?.trim()).filter(Boolean))];
  const userIds = [...new Set(answers.map((a) => a.user_id))];

  const [questions, profiles, integrityFlags] = await Promise.all([
    loadInBatches(questionIds, (ids) => loadQuestions(database, ids)),
    loadInBatches(userIds, (ids) => loadProfilesBatch(database, ids)),
    loadIntegrityFlags(database, leagueMonth),
  ]);

  const snapshot = createLeaderboardSnapshot(answers, questions, profiles, integrityFlags, referenceMs);
  void persistAutoQuarantineFlags(database, snapshot);
  return snapshot;
}

export async function getRankingSnapshot(forceRefresh = false): Promise<LeaderboardSnapshot> {
  if (!forceRefresh && cached) {
    if (Date.now() < cached.expiresAt) return cached.snapshot;
    // Stale-while-revalidate: serve cached snapshot immediately while refreshing in background
    if (!pendingSnapshot) {
      pendingSnapshot = loadSnapshot()
        .then((snapshot) => {
          cached = { snapshot, expiresAt: Date.now() + CACHE_TTL_MS };
          return snapshot;
        })
        .catch(() => cached!.snapshot)
        .finally(() => {
          pendingSnapshot = undefined;
        });
    }
    return cached.snapshot;
  }

  pendingSnapshot ??= loadSnapshot()
    .then((snapshot) => {
      cached = { snapshot, expiresAt: Date.now() + CACHE_TTL_MS };
      return snapshot;
    })
    .finally(() => {
      pendingSnapshot = undefined;
    });
  return pendingSnapshot;
}

export async function computePlatformLeaderboard(filters: RankingFilterOptions, forceRefresh = false) {
  const snapshot = await getRankingSnapshot(forceRefresh);
  return buildLeaderboardResponse(snapshot, filters, createPublicHandleHash);
}

export async function getStudentLeagueMedals(userId: string): Promise<LeagueMedalRecord[]> {
  if (!isSupabaseAdminConfigured()) return [];
  const database = getSupabaseAdmin();
  const { data, error } = await database
    .from('league_monthly_snapshots')
    .select('league_month, league_tier, percentile, league_score, rank_position, total_eligible, valid_month_answers, closed_at')
    .eq('user_id', userId)
    .order('league_month', { ascending: false })
    .limit(24);

  if (error || !data) return [];
  return (data as unknown as Array<Record<string, unknown>>).map((row) => ({
    leagueMonth: String(row.league_month),
    leagueTier: String(row.league_tier) as LeagueMedalRecord['leagueTier'],
    percentile: Number(row.percentile),
    leagueScore: Number(row.league_score),
    rankPosition: Number(row.rank_position),
    totalEligible: Number(row.total_eligible),
    validMonthAnswers: Number(row.valid_month_answers),
    closedAt: String(row.closed_at),
  }));
}

export async function getPublicStudentProfile(
  handleOrId: string,
  requesterUserId: string,
): Promise<PublicStudentProfileResponse['profile'] | null> {
  const snapshot = await getRankingSnapshot(false);
  const cleaned = handleOrId.trim().replace(/^@+/, '');
  const cleanedLower = cleaned.toLowerCase();

  let target = snapshot.allByUserId.get(cleaned);
  if (!target) {
    for (const candidate of snapshot.allByUserId.values()) {
      const normUser = normalizeUsername(candidate.username)?.toLowerCase();
      if (normUser && normUser === cleanedLower) {
        target = candidate;
        break;
      }
      if (createPublicHandleHash(candidate.userId) === cleaned) {
        target = candidate;
        break;
      }
    }
  }

  if (!target) return null;

  const isOwner = target.userId === requesterUserId;
  const isRestricted =
    target.rankingOptOut ||
    !target.publicProfileEnabled ||
    target.integrityStatus === 'quarantined' ||
    target.integrityStatus === 'suspended_month' ||
    target.integrityStatus === 'suspended_permanent';

  if (!isOwner && isRestricted) {
    return null;
  }

  const rank = !isRestricted ? snapshot.leagueRanks.get(target.userId) ?? null : null;
  const perc =
    !isRestricted && target.isEligibleForLeague
      ? calculateLeaguePercentile(target.leagueScore, snapshot.leagueScores, rank ?? undefined)
      : null;

  const medals = await getStudentLeagueMedals(target.userId);

  return {
    publicHandle: target.username || createPublicHandleHash(target.userId),
    displayName: target.displayName,
    username: target.username,
    avatarUrl: target.avatarUrl,
    college: target.college,
    specialtyTarget: target.specialtyTarget,
    bancaFoco: target.bancaFoco,
    graduationYear: target.graduationYear,
    state: target.state,
    leagueMonth: snapshot.leagueMonth,
    leagueTier: perc?.leagueTier ?? 'unranked',
    percentile: perc?.percentile ?? null,
    formattedPercentile: perc?.formattedPercentile ?? 'Não classificado',
    leagueScore: target.leagueScore,
    rank,
    totalEligible: snapshot.leagueEligible.length,
    monthValidAnswers: target.monthValidAnswers,
    totalVolumeAnswered: target.totalVolumeAnswered,
    accuracy: Math.round(target.accuracy * 10) / 10,
    level: target.level,
    xp: Math.round(target.xp * 10) / 10,
    components: target.components,
    medals,
  };
}

export async function closeMonthlyLeagueSnapshot(targetMonth?: string): Promise<{
  leagueMonth: string;
  insertedCount: number;
}> {
  if (!isSupabaseAdminConfigured()) throw new Error('Supabase admin não configurado.');
  const database = getSupabaseAdmin();
  const snapshot = await getRankingSnapshot(true);
  const leagueMonth = targetMonth || snapshot.leagueMonth;
  const totalEligible = snapshot.leagueEligible.length;

  if (totalEligible === 0) {
    return { leagueMonth, insertedCount: 0 };
  }

  const closedAt = new Date().toISOString();
  const rows = snapshot.leagueEligible.map((candidate, index) => {
    const perc = calculateLeaguePercentile(candidate.leagueScore, snapshot.leagueScores, index + 1);
    return {
      league_month: leagueMonth,
      user_id: candidate.userId,
      league_score: candidate.leagueScore,
      percentile: perc.percentile,
      league_tier: perc.leagueTier === 'unranked' ? 'ferro' : perc.leagueTier,
      rank_position: index + 1,
      total_eligible: totalEligible,
      valid_month_answers: candidate.monthValidAnswers,
      component_p: Math.round((candidate.components.performance / 100) * 10000) / 10000,
      component_b: Math.round((candidate.components.variety / 100) * 10000) / 10000,
      component_c: Math.round((candidate.components.consistency / 100) * 10000) / 10000,
      closed_at: closedAt,
    };
  });

  const { error } = await database
    .from('league_monthly_snapshots')
    .upsert(rows, { onConflict: 'league_month,user_id', ignoreDuplicates: false });

  if (error) {
    throw new Error(`Falha ao gravar snapshot mensal da liga: ${error.message}`);
  }

  return { leagueMonth, insertedCount: rows.length };
}
