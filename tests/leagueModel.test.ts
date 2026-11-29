import assert from 'node:assert/strict';
import {
  calculateLeaguePercentile,
  evaluateStudentLeague,
  selectLeagueAttempts,
  type RawLeagueAttempt,
} from '../src/utils/leagueModel';
import { assessStudentIntegrity } from '../src/utils/leagueAntiCheat';
import { buildLeaderboardResponse, createLeaderboardSnapshot } from '../src/utils/leaderboard';
import { getLeagueTierForPercentile } from '../src/config/leagueConfig';

const NOW = Date.UTC(2026, 10, 28, 15, 0, 0); // 2026-11-28 12:00 BRT
const DAY = 86_400_000;

// 1. Teto diário (50/dia) e 1ª tentativa apenas
{
  const attempts: RawLeagueAttempt[] = [];
  for (let i = 0; i < 80; i++) {
    attempts.push({
      question_id: `q-${i}`,
      difficulty: 'Médio',
      subfoco: `sub-${i % 10}`,
      correct: true,
      timestamp: NOW - 1000 * (80 - i),
    });
  }
  // Repetição da q-0 (deve ser ignorada, vale a 1ª)
  attempts.push({
    question_id: 'q-0',
    difficulty: 'Médio',
    subfoco: 'sub-0',
    correct: false,
    timestamp: NOW - 100,
  });

  const sel = selectLeagueAttempts(attempts, NOW);
  assert.equal(sel.kept.length, 50, 'Teto diário de 50 questões válidas deve ser respeitado');
  assert.equal(sel.kept[0].correct, true, 'Deve prevalecer a 1ª tentativa por questão');
}

// 2. Faixas das 8 ligas (0,0..100,0) e Não classificado (<150 no mês)
{
  assert.equal(getLeagueTierForPercentile(99.5, 149).id, 'unranked');
  assert.equal(getLeagueTierForPercentile(0.0, 150).id, 'ferro');
  assert.equal(getLeagueTierForPercentile(24.9, 150).id, 'ferro');
  assert.equal(getLeagueTierForPercentile(25.0, 150).id, 'bronze');
  assert.equal(getLeagueTierForPercentile(39.9, 150).id, 'bronze');
  assert.equal(getLeagueTierForPercentile(40.0, 150).id, 'prata');
  assert.equal(getLeagueTierForPercentile(59.9, 150).id, 'prata');
  assert.equal(getLeagueTierForPercentile(60.0, 150).id, 'ouro');
  assert.equal(getLeagueTierForPercentile(69.9, 150).id, 'ouro');
  assert.equal(getLeagueTierForPercentile(70.0, 150).id, 'esmeralda');
  assert.equal(getLeagueTierForPercentile(79.9, 150).id, 'esmeralda');
  assert.equal(getLeagueTierForPercentile(80.0, 150).id, 'diamante');
  assert.equal(getLeagueTierForPercentile(89.9, 150).id, 'diamante');
  assert.equal(getLeagueTierForPercentile(90.0, 150).id, 'rubi');
  assert.equal(getLeagueTierForPercentile(98.9, 150).id, 'rubi');
  assert.equal(getLeagueTierForPercentile(99.0, 150).id, 'ametista');
  assert.equal(getLeagueTierForPercentile(100.0, 150).id, 'ametista');
}

// 3. Monotonicidade estrita do percentil (0,0..100,0 com 1 casa decimal)
{
  const scores = [40, 55, 62, 70, 78, 85, 92];
  let prev = -1;
  for (const s of scores) {
    const p = calculateLeaguePercentile(s, scores);
    assert.ok(p.percentile >= prev, 'Percentil deve ser monotônico com o Score');
    prev = p.percentile;
  }
  assert.equal(calculateLeaguePercentile(92, scores).percentile, 100.0);
  assert.equal(calculateLeaguePercentile(40, scores).percentile, 0.0);
}

// 4. Motor v4.1: mais variedade e maior acerto vencem
{
  const makeAttempts = (accRate: number, nSubs: number): RawLeagueAttempt[] => {
    const list: RawLeagueAttempt[] = [];
    for (let i = 0; i < 200; i++) {
      const day = i % 20;
      list.push({
        question_id: `q-${accRate}-${nSubs}-${i}`,
        difficulty: i % 3 === 0 ? 'Fácil' : i % 3 === 1 ? 'Médio' : 'Difícil',
        subfoco: `sub-${i % nSubs}`,
        correct: (i % 100) < accRate,
        timestamp: NOW - day * DAY - (i % 10) * 60_000,
      });
    }
    return list;
  };

  const strongVaried = evaluateStudentLeague(makeAttempts(80, 100), NOW);
  const strongNarrow = evaluateStudentLeague(makeAttempts(80, 5), NOW);
  const weakVaried = evaluateStudentLeague(makeAttempts(55, 100), NOW);

  assert.equal(strongVaried.isEligibleForLeague, true);
  assert.ok(strongVaried.leagueScore > strongNarrow.leagueScore, 'Variedade maior deve pontuar mais');
  assert.ok(strongVaried.leagueScore > weakVaried.leagueScore, 'Maior acerto deve pontuar mais');
}

// 5. Antifraude: detecta bot rápido com acerto impossível e não gera falso positivo em aluno normal
{
  const botAnswers = Array.from({ length: 30 }, (_, i) => ({
    timestamp: NOW - (30 - i) * 2_000, // 2 segundos por questão
    correct: i < 28, // 93% de acerto
    difficulty: 'Difícil',
  }));
  const botResult = assessStudentIntegrity(botAnswers, NOW);
  assert.equal(botResult.shouldQuarantine, true, 'Bot de 2s/questão com 93% acerto deve ir para quarentena');
  assert.ok(botResult.riskScore >= 70);

  const humanAnswers = Array.from({ length: 40 }, (_, i) => ({
    timestamp: NOW - (40 - i) * (45_000 + (i % 7) * 9_000), // 45s..99s variável
    correct: i % 4 !== 0, // 75% de acerto
    difficulty: i % 3 === 0 ? 'Fácil' : i % 3 === 1 ? 'Médio' : 'Difícil',
  }));
  const humanResult = assessStudentIntegrity(humanAnswers, NOW);
  assert.equal(humanResult.shouldQuarantine, false, 'Estudante normal não deve gerar falso positivo');
  assert.equal(humanResult.riskScore, 0);
}

// 6. Opt-out, Quarentena e Username vs Nome Completo no Leaderboard
{
  const questions = Array.from({ length: 180 }, (_, i) => ({
    id: `q-${i}`,
    difficulty: i % 3 === 0 ? 'Fácil' : i % 3 === 1 ? 'Médio' : 'Difícil',
    is_anulada: false,
    correct_answer: 'A',
    modalidade: 'Residência Médica',
    subfoco: `sub-${i % 60}`,
  }));

  const makeUserAnswers = (userId: string, stepMs: number, accMod: number) =>
    questions.map((q, i) => ({
      user_id: userId,
      question_id: q.id,
      is_correct: i % 10 < accMod,
      first_is_correct: i % 10 < accMod,
      first_answered_at: new Date(NOW - (i % 15) * DAY - i * stepMs).toISOString(),
      answered_at: new Date(NOW - (i % 15) * DAY - i * stepMs).toISOString(),
      banca: 'ENARE',
      subfoco: q.subfoco,
    }));

  const profiles = [
    { id: 'u-public-nick', name: 'Rafael Silva', username: 'dr_rafael', college: 'USP', specialty_target: 'Cardiologia', ranking_opt_out: false },
    { id: 'u-public-full', name: 'Mariana Costa', username: null, college: 'UNICAMP', specialty_target: 'Pediatria', ranking_opt_out: false },
    { id: 'u-private', name: 'Carlos Oculto', username: 'carlos_priv', college: 'UNIFESP', specialty_target: 'Cirurgia', ranking_opt_out: true },
  ];

  const answers = [
    ...makeUserAnswers('u-public-nick', 60_000, 8),
    ...makeUserAnswers('u-public-full', 60_000, 7),
    ...makeUserAnswers('u-private', 60_000, 9),
  ];

  const snapshot = createLeaderboardSnapshot(answers, questions, profiles, [], NOW);
  assert.equal(snapshot.leagueEligible.length, 2, 'Aluno com opt-out não deve entrar na contagem da liga');

  const respForPrivate = buildLeaderboardResponse(
    snapshot,
    { tab: 'league', limit: 25, offset: 0, currentUserId: 'u-private' },
    (id) => `anon_${id}`,
  );
  assert.equal(respForPrivate.currentUser, null, 'Aluno com opt-out não aparece no ranking público');
  assert.equal(respForPrivate.currentUserProgress.rankingOptOut, true);
  assert.ok(respForPrivate.currentUserProgress.privateLeagueScore > 0, 'Aluno com opt-out continua vendo seu score próprio');

  const names = respForPrivate.candidates.map((c) => c.displayName);
  assert.ok(names.includes('@dr_rafael'), 'Deve exibir @username quando definido');
  assert.ok(names.includes('Mariana Costa'), 'Deve exibir nome completo quando não há username');
  assert.ok(!names.includes('@carlos_priv'), 'Aluno com opt-out não deve aparecer na tabela');
}

console.log('✅ Todos os testes da Liga TRI v4.1, Antifraude, Privacidade e Username passaram!');
