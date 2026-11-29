import assert from 'node:assert/strict';
import test from 'node:test';
import { buildLeaderboardResponse, createLeaderboardSnapshot, getRankingModality } from '../src/utils/leaderboard';
import type { RankingAnswer, RankingFilterOptions, RankingProfile, RankingQuestion } from '../src/utils/leaderboard';

const REF_MS = Date.UTC(2026, 10, 28, 15, 0, 0);
const DAY_MS = 86_400_000;

const catalog = Array.from({ length: 240 }, (_, index): RankingQuestion => ({
  id: `q-${index}`,
  difficulty: index % 3 === 0 ? 'Fácil' : index % 3 === 1 ? 'Médio' : 'Difícil',
  is_anulada: false,
  correct_answer: 'A',
  modalidade: index < 200 ? 'Acesso Direto' : 'Revalida',
  subfoco: `sub-${index % 60}`,
}));

function responses(user: string, first: number, count: number, correct: number, banca = 'ENARE'): RankingAnswer[] {
  return catalog.slice(first, first + count).map((question, index) => {
    const dayOffset = index % 15; // <= 16 questões/dia (abaixo do teto de 50/dia)
    const ts = new Date(REF_MS - dayOffset * DAY_MS - index * 60_000).toISOString();
    return {
      user_id: user,
      question_id: question.id,
      is_correct: index < correct,
      first_is_correct: index < correct,
      first_answered_at: ts,
      answered_at: ts,
      banca,
      subfoco: question.subfoco,
    };
  });
}

function view(snapshot: ReturnType<typeof createLeaderboardSnapshot>, filters: Partial<RankingFilterOptions> = {}) {
  return buildLeaderboardResponse(snapshot, { limit: 50, offset: 0, ...filters }, (id) => `anon-${id}`);
}

test('enforces 150 monthly valid answers cutoff and excludes annulled/no-difficulty items', () => {
  const questions = [
    ...catalog,
    { ...catalog[0], id: 'annulled', is_anulada: true },
    { ...catalog[0], id: 'annulled-key', correct_answer: ' ANULADA ' },
    { ...catalog[0], id: 'no-difficulty', difficulty: null },
  ];
  const answers = [
    ...responses('user-149', 0, 149, 120),
    ...responses('user-160', 0, 160, 130),
  ];
  const snapshot = createLeaderboardSnapshot(answers, questions, [], [], REF_MS);

  const r149 = view(snapshot, { currentUserId: 'user-149' });
  assert.equal(r149.currentUser, null);
  assert.equal(r149.currentUserProgress.leagueTier, 'unranked');
  assert.equal(r149.currentUserProgress.missingForLeague, 1);

  const r160 = view(snapshot, { currentUserId: 'user-160' });
  assert.ok(r160.currentUser !== null);
  assert.equal(r160.currentUser.monthValidAnswers, 160);
  assert.equal(r160.currentUser.percentile, 100.0);
  assert.equal(r160.currentUser.leagueTier, 'ametista');
});

test('supports username vs full name, opt-out privacy, and three tabs (league, volume, xp)', () => {
  const profiles: RankingProfile[] = [
    { id: 'nick-user', name: 'Rafael Silva', username: 'dr_rafael', college: 'USP', specialty_target: 'Cardiologia', ranking_opt_out: false },
    { id: 'full-user', name: 'Mariana Costa', username: null, college: 'UNICAMP', specialty_target: 'Pediatria', ranking_opt_out: false },
    { id: 'hidden-user', name: 'Carlos Privado', username: 'privado', college: 'UNIFESP', specialty_target: 'Cirurgia', ranking_opt_out: true },
  ];

  const snapshot = createLeaderboardSnapshot(
    [
      ...responses('nick-user', 0, 180, 150, 'ENARE'),
      ...responses('full-user', 0, 160, 110, 'USP'),
      ...responses('hidden-user', 0, 190, 180, 'ENARE'),
    ],
    catalog,
    profiles,
    [],
    REF_MS,
  );

  const leagueView = view(snapshot, { tab: 'league', currentUserId: 'nick-user' });
  assert.equal(leagueView.eligibleCount, 2);
  assert.equal(leagueView.candidates[0].displayName, '@dr_rafael');
  assert.equal(leagueView.candidates[1].displayName, 'Mariana Costa');

  const hiddenView = view(snapshot, { tab: 'league', currentUserId: 'hidden-user' });
  assert.equal(hiddenView.currentUser, null);
  assert.equal(hiddenView.currentUserProgress.rankingOptOut, true);
  assert.ok(hiddenView.currentUserProgress.privateLeagueScore > 0);

  const volumeView = view(snapshot, { tab: 'volume', currentUserId: 'nick-user' });
  assert.equal(volumeView.scopeTotal, 2);

  const xpView = view(snapshot, { tab: 'xp', currentUserId: 'nick-user' });
  assert.equal(xpView.scopeTotal, 2);

  assert.equal(getRankingModality('Residência Médica'), 'Residência');
  assert.equal(getRankingModality('R+ Clínica Médica'), 'Residência');
});
