import { StudentProfile, PercentileResult, PerformanceFilterState, UserAttempt } from '@/types';
import { mockStudentsCohort } from '@/data/mockStudents';
import {
  calculateIRTAbility,
  calculateStandardError,
  calculateReliability,
  calculateAdjustedScore as calculateIRTAdjustedScore,
  getRankingStatus,
  getEligibleQuestions,
  calculateEmpiricalPercentile,
  computeStudentIRTEvaluation,
  auditQuestionsQuality,
  calibrateItemEmpirically,
  ValidatedAttempt,
  CALIBRATING_THRESHOLD,
  UNRANKED_THRESHOLD,
  OFFICIAL_THRESHOLD
} from './irtModel';

export {
  calculateIRTAbility,
  calculateStandardError,
  calculateReliability,
  getRankingStatus,
  getEligibleQuestions,
  calculateEmpiricalPercentile,
  computeStudentIRTEvaluation,
  auditQuestionsQuality,
  calibrateItemEmpirically,
  CALIBRATING_THRESHOLD,
  UNRANKED_THRESHOLD,
  OFFICIAL_THRESHOLD
};

export interface PercentileTier {
  min: number;
  max: number;
  color: string;
  name: string;
  rangeLabel: string;
  bgRgba: string;
  borderRgba: string;
  textContrast: string;
  textLight: string;
  textDark: string;
  glowRgba: string;
  cardBgDark: string;
  cardBgLight: string;
  cardBorderDark: string;
  cardBorderLight: string;
}

/**
 * Cores e Ligas Oficiais de Percentil (escala 0,0 a 100,0 com 1 casa decimal):
 * - 0 a 24,9: Ferro
 * - 25 a 39,9: Bronze
 * - 40 a 59,9: Prata
 * - 60 a 69,9: Ouro
 * - 70 a 79,9: Esmeralda
 * - 80 a 89,9: Diamante
 * - 90 a 98,9: Rubi
 * - 99 a 100,0: Ametista
 */
export const PERCENTILE_TIERS: PercentileTier[] = [
  {
    min: 0,
    max: 25,
    color: '#64748B',
    name: 'Ferro',
    rangeLabel: '0 - 24',
    bgRgba: 'rgba(100, 116, 139, 0.14)',
    borderRgba: 'rgba(100, 116, 139, 0.45)',
    textContrast: '#3F3F46',
    textLight: '#3F3F46',
    textDark: '#D4D4D8',
    glowRgba: 'rgba(100, 116, 139, 0.25)',
    cardBgDark: 'linear-gradient(135deg, rgba(100, 116, 139, 0.18) 0%, rgba(18, 18, 21, 0.96) 75%)',
    cardBgLight: 'linear-gradient(135deg, rgba(100, 116, 139, 0.10) 0%, #ffffff 80%)',
    cardBorderDark: 'rgba(100, 116, 139, 0.40)',
    cardBorderLight: 'rgba(100, 116, 139, 0.30)'
  },
  {
    min: 25,
    max: 40,
    color: '#B86835',
    name: 'Bronze',
    rangeLabel: '25 - 39',
    bgRgba: 'rgba(184, 104, 53, 0.16)',
    borderRgba: 'rgba(184, 104, 53, 0.50)',
    textContrast: '#8C3F16',
    textLight: '#8C3F16',
    textDark: '#F5AC82',
    glowRgba: 'rgba(184, 104, 53, 0.35)',
    cardBgDark: 'linear-gradient(135deg, rgba(184, 104, 53, 0.22) 0%, rgba(18, 18, 21, 0.95) 75%)',
    cardBgLight: 'linear-gradient(135deg, rgba(184, 104, 53, 0.14) 0%, #ffffff 80%)',
    cardBorderDark: 'rgba(184, 104, 53, 0.45)',
    cardBorderLight: 'rgba(184, 104, 53, 0.35)'
  },
  {
    min: 40,
    max: 60,
    color: '#94A3B8',
    name: 'Prata',
    rangeLabel: '40 - 59',
    bgRgba: 'rgba(148, 163, 184, 0.18)',
    borderRgba: 'rgba(148, 163, 184, 0.60)',
    textContrast: '#334155',
    textLight: '#334155',
    textDark: '#E2E8F0',
    glowRgba: 'rgba(148, 163, 184, 0.30)',
    cardBgDark: 'linear-gradient(135deg, rgba(148, 163, 184, 0.24) 0%, rgba(18, 18, 21, 0.95) 75%)',
    cardBgLight: 'linear-gradient(135deg, rgba(148, 163, 184, 0.16) 0%, #ffffff 80%)',
    cardBorderDark: 'rgba(148, 163, 184, 0.50)',
    cardBorderLight: 'rgba(148, 163, 184, 0.35)'
  },
  {
    min: 60,
    max: 70,
    color: '#EAB308',
    name: 'Ouro',
    rangeLabel: '60 - 69',
    bgRgba: 'rgba(234, 179, 8, 0.18)',
    borderRgba: 'rgba(234, 179, 8, 0.60)',
    textContrast: '#854D0E',
    textLight: '#854D0E',
    textDark: '#FEF08A',
    glowRgba: 'rgba(234, 179, 8, 0.35)',
    cardBgDark: 'linear-gradient(135deg, rgba(234, 179, 8, 0.22) 0%, rgba(18, 18, 21, 0.95) 75%)',
    cardBgLight: 'linear-gradient(135deg, rgba(234, 179, 8, 0.15) 0%, #ffffff 80%)',
    cardBorderDark: 'rgba(234, 179, 8, 0.50)',
    cardBorderLight: 'rgba(234, 179, 8, 0.40)'
  },
  {
    min: 70,
    max: 80,
    color: '#10B981',
    name: 'Esmeralda',
    rangeLabel: '70 - 79',
    bgRgba: 'rgba(16, 185, 129, 0.16)',
    borderRgba: 'rgba(16, 185, 129, 0.60)',
    textContrast: '#065F46',
    textLight: '#065F46',
    textDark: '#6EE7B7',
    glowRgba: 'rgba(16, 185, 129, 0.35)',
    cardBgDark: 'linear-gradient(135deg, rgba(16, 185, 129, 0.22) 0%, rgba(18, 18, 21, 0.95) 75%)',
    cardBgLight: 'linear-gradient(135deg, rgba(16, 185, 129, 0.14) 0%, #ffffff 80%)',
    cardBorderDark: 'rgba(16, 185, 129, 0.50)',
    cardBorderLight: 'rgba(16, 185, 129, 0.35)'
  },
  {
    min: 80,
    max: 90,
    color: '#06B6D4',
    name: 'Diamante',
    rangeLabel: '80 - 89',
    bgRgba: 'rgba(6, 182, 212, 0.18)',
    borderRgba: 'rgba(6, 182, 212, 0.65)',
    textContrast: '#0E7490',
    textLight: '#0E7490',
    textDark: '#67E8F9',
    glowRgba: 'rgba(6, 182, 212, 0.45)',
    cardBgDark: 'linear-gradient(135deg, rgba(6, 182, 212, 0.22) 0%, rgba(18, 18, 21, 0.95) 75%)',
    cardBgLight: 'linear-gradient(135deg, rgba(6, 182, 212, 0.14) 0%, #ffffff 80%)',
    cardBorderDark: 'rgba(6, 182, 212, 0.55)',
    cardBorderLight: 'rgba(6, 182, 212, 0.40)'
  },
  {
    min: 90,
    max: 99,
    color: '#E11D48',
    name: 'Rubi',
    rangeLabel: '90 - 98',
    bgRgba: 'rgba(225, 29, 72, 0.18)',
    borderRgba: 'rgba(225, 29, 72, 0.70)',
    textContrast: '#9F1239',
    textLight: '#9F1239',
    textDark: '#FDA4AF',
    glowRgba: 'rgba(225, 29, 72, 0.45)',
    cardBgDark: 'linear-gradient(135deg, rgba(225, 29, 72, 0.24) 0%, rgba(18, 18, 21, 0.95) 75%)',
    cardBgLight: 'linear-gradient(135deg, rgba(225, 29, 72, 0.15) 0%, #ffffff 80%)',
    cardBorderDark: 'rgba(225, 29, 72, 0.55)',
    cardBorderLight: 'rgba(225, 29, 72, 0.42)'
  },
  {
    min: 99,
    max: 100.1,
    color: '#7C3AED',
    name: 'Ametista',
    rangeLabel: '99 - 100',
    bgRgba: 'rgba(124, 58, 237, 0.20)',
    borderRgba: 'rgba(124, 58, 237, 0.75)',
    textContrast: '#5B21B6',
    textLight: '#5B21B6',
    textDark: '#C4B5FD',
    glowRgba: 'rgba(124, 58, 237, 0.55)',
    cardBgDark: 'linear-gradient(135deg, rgba(124, 58, 237, 0.26) 0%, rgba(18, 18, 21, 0.95) 75%)',
    cardBgLight: 'linear-gradient(135deg, rgba(124, 58, 237, 0.16) 0%, #ffffff 80%)',
    cardBorderDark: 'rgba(124, 58, 237, 0.60)',
    cardBorderLight: 'rgba(124, 58, 237, 0.45)'
  }
];

export function getPercentileColor(percentile: number | null | undefined): PercentileTier {
  if (percentile === null || percentile === undefined || !Number.isFinite(percentile)) {
    return {
      min: 0,
      max: 0,
      color: '#71717A',
      name: 'Não classificado',
      rangeLabel: '< 150 no mês',
      bgRgba: 'rgba(113, 113, 122, 0.14)',
      borderRgba: 'rgba(113, 113, 122, 0.40)',
      textContrast: '#52525B',
      textLight: '#52525B',
      textDark: '#A1A1AA',
      glowRgba: 'rgba(113, 113, 122, 0.20)',
      cardBgDark: 'linear-gradient(135deg, rgba(113, 113, 122, 0.14) 0%, rgba(18, 18, 21, 0.98) 75%)',
      cardBgLight: 'linear-gradient(135deg, rgba(113, 113, 122, 0.08) 0%, #ffffff 80%)',
      cardBorderDark: 'rgba(113, 113, 122, 0.35)',
      cardBorderLight: 'rgba(113, 113, 122, 0.25)'
    };
  }

  const p = Math.max(0, Math.min(100, Math.round(percentile * 10) / 10));
  if (p < 25) return PERCENTILE_TIERS[0];
  if (p < 40) return PERCENTILE_TIERS[1];
  if (p < 60) return PERCENTILE_TIERS[2];
  if (p < 70) return PERCENTILE_TIERS[3];
  if (p < 80) return PERCENTILE_TIERS[4];
  if (p < 90) return PERCENTILE_TIERS[5];
  if (p < 99) return PERCENTILE_TIERS[6];
  return PERCENTILE_TIERS[7];
}

/**
 * Função de retrocompatibilidade para o Adjusted Score IRT
 */
export function calculateAdjustedScore(
  correctOrTheta: number,
  questionsOrSe: number,
  globalMeanOrValidCount?: number
): number {
  if (globalMeanOrValidCount === undefined) {
    // 2 parâmetros
    return calculateIRTAdjustedScore(correctOrTheta, 0.2, questionsOrSe);
  }
  // Se chamado com (correct, questions, globalMean) legado:
  if (questionsOrSe <= 0) return 0;
  const p = correctOrTheta / questionsOrSe;
  const theta = (p - 0.5) * 3.5;
  const se = 1.0 / Math.sqrt(questionsOrSe * 0.2 + 1);
  return calculateIRTAdjustedScore(theta, se, questionsOrSe);
}

export function filterCohort(cohort: StudentProfile[], filters: PerformanceFilterState): StudentProfile[] {
  return cohort.filter((student) => {
    if (student.modalidade !== filters.modalidade) return false;
    if (filters.period === '2026.1' && student.semester !== '2026.1') return false;
    if (filters.period === '2026.2' && student.semester !== '2026.2') return false;

    if (filters.institutions.length > 0 && !filters.institutions.includes(student.institution)) {
      return false;
    }

    if (filters.banca !== 'Todas' && student.banca !== filters.banca) {
      return false;
    }

    return true;
  });
}

/**
 * Gera tentativas sintéticas ponderadas para perfis do mockStudentsCohort
 */
function createCohortStudentAttempts(student: StudentProfile): ValidatedAttempt[] {
  const attempts: ValidatedAttempt[] = [];
  const total = student.answered;
  const correct = student.correct;
  const acc = total > 0 ? correct / total : 0.7;

  // Distribuição típica de provas de residência: 30% Fácil, 40% Médio, 30% Difícil
  const facilCount = Math.round(total * 0.3);
  const medioCount = Math.round(total * 0.4);
  const dificilCount = total - facilCount - medioCount;

  // Fácil: acerto ~ acc * 1.15
  // Médio: acerto ~ acc * 1.0
  // Difícil: acerto ~ acc * 0.85
  const facilCorrect = Math.min(facilCount, Math.round(facilCount * Math.min(0.98, acc * 1.15)));
  const dificilCorrect = Math.min(dificilCount, Math.round(dificilCount * Math.max(0.2, acc * 0.82)));
  const medioCorrect = Math.min(medioCount, Math.max(0, correct - facilCorrect - dificilCorrect));

  for (let i = 0; i < facilCount; i++) {
    attempts.push({
      question_id: `q-c-${student.id}-f-${i}`,
      difficulty: 'Fácil',
      correct: i < facilCorrect,
      user_id: student.id,
      timestamp: Date.now() - (total - i) * 60000
    });
  }
  for (let i = 0; i < medioCount; i++) {
    attempts.push({
      question_id: `q-c-${student.id}-m-${i}`,
      difficulty: 'Médio',
      correct: i < medioCorrect,
      user_id: student.id,
      timestamp: Date.now() - (total - facilCount - i) * 60000
    });
  }
  for (let i = 0; i < dificilCount; i++) {
    attempts.push({
      question_id: `q-c-${student.id}-d-${i}`,
      difficulty: 'Difícil',
      correct: i < dificilCorrect,
      user_id: student.id,
      timestamp: Date.now() - (dificilCount - i) * 60000
    });
  }

  return attempts;
}

export interface UserStatsCalculationInput {
  totalAnswered: number;
  totalCorrect: number;
  filters: PerformanceFilterState;
  attempts?: UserAttempt[];
}

/**
 * 9. & 16. CÁLCULO DE PERCENTIL DO ALUNO BASEADO NO MODELO IRT
 */
// Cache estático dos scores IRT da população oficial (evita recomputar a TRI de centenas de candidatos mockados a cada renderização)
const officialScoresCohortCache = new Map<string, number[]>();

function getOrComputeOfficialCohortScores(officialCohort: StudentProfile[], filterKey: string): number[] {
  const cached = officialScoresCohortCache.get(filterKey);
  if (cached) return cached;

  const scores = officialCohort.map((s) => {
    const sAttempts = createCohortStudentAttempts(s);
    const theta = calculateIRTAbility(sAttempts);
    const se = calculateStandardError(theta, sAttempts);
    return calculateIRTAdjustedScore(theta, se, s.answered);
  });

  officialScoresCohortCache.set(filterKey, scores);
  return scores;
}

export function calculatePercentile(input: UserStatsCalculationInput): PercentileResult {
  const { totalAnswered, totalCorrect, filters, attempts } = input;

  let cohort = filterCohort(mockStudentsCohort, filters);
  if (cohort.length < 3) {
    cohort = mockStudentsCohort.filter((s) => s.modalidade === filters.modalidade);
  }

  // População Oficial (>= 500 questões)
  const officialCohort = cohort.filter((s) => s.answered >= OFFICIAL_THRESHOLD);
  const cacheKey = (filters.modalidade || 'Residência') + '_' + (filters.banca || 'Todas') + '_' + (filters.institutions || []).join(',') + '_' + (filters.period || '7d');

  // Recupera scores IRT da população oficial com cache memoizado instantâneo
  const officialScores: number[] = getOrComputeOfficialCohortScores(officialCohort, cacheKey);

  // Constrói ou valida as tentativas do usuário
  let validUserAttempts: ValidatedAttempt[] = [];
  if (attempts && attempts.length > 0) {
    validUserAttempts = getEligibleQuestions(attempts);
  } else {
    // Se ainda não houver array de tentativas (ex: no carregamento inicial da página com contadores demo)
    const mockStudent: StudentProfile = {
      id: 'current-user',
      name: 'Você',
      modalidade: filters.modalidade,
      institution: 'Geral',
      banca: 'Múltiplas',
      answered: totalAnswered,
      correct: totalCorrect,
      uniqueAnswered: totalAnswered,
      reviews: 0,
      repeated: 0,
      semester: '2026.1'
    };
    validUserAttempts = createCohortStudentAttempts(mockStudent);
  }

  const irtResult = computeStudentIRTEvaluation(validUserAttempts, officialScores);

  const status = irtResult.statusInfo.status;
  const missingForApprox = Math.max(0, UNRANKED_THRESHOLD - irtResult.validQuestionsCount);
  const missingForOfficial = Math.max(0, OFFICIAL_THRESHOLD - irtResult.validQuestionsCount);

  let rankPosition: number | undefined;
  if (irtResult.statusInfo.isEligibleForRanking && officialScores.length > 0) {
    rankPosition = officialScores.filter((score) => score > irtResult.adjustedScore).length + 1;
  }

  return {
    percentile: irtResult.percentile,
    status,
    missingForApprox,
    missingForOfficial,
    missingForNextTier: irtResult.statusInfo.missingForNextTier,
    adjustedScore: irtResult.adjustedScore,
    eligibleTotalStudents: officialCohort.length,
    rankPosition,
    theta: irtResult.theta,
    standard_error: irtResult.standard_error,
    reliability: irtResult.reliability,
    validQuestionsCount: irtResult.validQuestionsCount,
    easyCount: irtResult.easyCount,
    mediumCount: irtResult.mediumCount,
    hardCount: irtResult.hardCount,
    formattedPercentile: irtResult.formattedPercentile,
    statusLabel: irtResult.statusInfo.label,
    isOfficial: irtResult.isOfficial
  };
}

export interface RankedStudent {
  rank: number;
  name: string;
  institution: string;
  banca: string;
  answered: number;
  correct: number;
  rawAccuracy: number;
  adjustedScore: number;
  percentile: number;
  formattedPercentile: string;
  theta: number;
  standard_error: number;
  isOfficial: boolean;
}

/**
 * 8. & 9. RANKING OFICIAL BASEADO NO MODELO IRT
 * Apenas candidatos com >= 500 questões válidas
 */
export function getOfficialRanking(
  filters: PerformanceFilterState,
  currentUserScore?: {
    answered: number;
    correct: number;
    name: string;
    attempts?: UserAttempt[];
  }
): RankedStudent[] {
  interface ScoredCandidate {
    name: string;
    institution: string;
    banca: string;
    answered: number;
    correct: number;
    theta: number;
    se: number;
    adjustedScore: number;
    isCurrentUser?: boolean;
  }

  // Lista estrita de candidatos reais (sem inclusão de população simulada)
  const list: ScoredCandidate[] = [];

  // Se o aluno atual possuir >= 500 questões válidas, inclui no ranking oficial
  if (currentUserScore && currentUserScore.answered >= OFFICIAL_THRESHOLD) {
    let theta: number;
    let se: number;

    if (currentUserScore.attempts && currentUserScore.attempts.length > 0) {
      const eligible = getEligibleQuestions(currentUserScore.attempts);
      theta = calculateIRTAbility(eligible);
      se = calculateStandardError(theta, eligible);
    } else {
      const attempts = createCohortStudentAttempts({
        id: 'current-user',
        name: currentUserScore.name,
        modalidade: filters.modalidade,
        institution: filters.institutions[0] || 'Geral',
        banca: filters.banca !== 'Todas' ? filters.banca : 'Múltiplas',
        answered: currentUserScore.answered,
        correct: currentUserScore.correct,
        uniqueAnswered: currentUserScore.answered,
        reviews: 0,
        repeated: 0,
        semester: '2026.1'
      });
      theta = calculateIRTAbility(attempts);
      se = calculateStandardError(theta, attempts);
    }

    const adjustedScore = calculateIRTAdjustedScore(theta, se, currentUserScore.answered);

    list.push({
      name: `${currentUserScore.name} (Você)`,
      institution: filters.institutions[0] || 'Geral',
      banca: filters.banca !== 'Todas' ? filters.banca : 'Múltiplas',
      answered: currentUserScore.answered,
      correct: currentUserScore.correct,
      theta,
      se,
      adjustedScore,
      isCurrentUser: true
    });
  }

  // Ordenação determinística e estável pelo score IRT ajustado
  list.sort((a, b) => b.adjustedScore - a.adjustedScore);

  const scoresArray = list.map((item) => item.adjustedScore);

  return list.map((item, index) => {
    const rawAccuracy = item.answered > 0 ? (item.correct / item.answered) * 100 : 0;
    const percResult = calculateEmpiricalPercentile(item.adjustedScore, scoresArray);

    return {
      rank: index + 1,
      name: item.name,
      institution: item.institution,
      banca: item.banca,
      answered: item.answered,
      correct: item.correct,
      rawAccuracy,
      adjustedScore: item.adjustedScore,
      percentile: percResult.roundedPercentile,
      formattedPercentile: percResult.formattedPercentile,
      theta: item.theta,
      standard_error: item.se,
      isOfficial: true
    };
  });
}

/**
 * 8. RANKING PROVISÓRIO (150 a 499 questões válidas)
 * Apenas candidatos reais elegíveis
 */
export function getProvisionalRanking(
  filters: PerformanceFilterState,
  currentUserScore?: {
    answered: number;
    correct: number;
    name: string;
    attempts?: UserAttempt[];
  }
): RankedStudent[] {
  interface ScoredCandidate {
    name: string;
    institution: string;
    banca: string;
    answered: number;
    correct: number;
    theta: number;
    se: number;
    adjustedScore: number;
    isCurrentUser?: boolean;
  }

  // Lista estrita de candidatos reais provisórios
  const list: ScoredCandidate[] = [];

  if (currentUserScore && currentUserScore.answered >= UNRANKED_THRESHOLD && currentUserScore.answered < OFFICIAL_THRESHOLD) {
    let theta: number;
    let se: number;

    if (currentUserScore.attempts && currentUserScore.attempts.length > 0) {
      const eligible = getEligibleQuestions(currentUserScore.attempts);
      theta = calculateIRTAbility(eligible);
      se = calculateStandardError(theta, eligible);
    } else {
      const attempts = createCohortStudentAttempts({
        id: 'current-user',
        name: currentUserScore.name,
        modalidade: filters.modalidade,
        institution: filters.institutions[0] || 'Geral',
        banca: filters.banca !== 'Todas' ? filters.banca : 'Múltiplas',
        answered: currentUserScore.answered,
        correct: currentUserScore.correct,
        uniqueAnswered: currentUserScore.answered,
        reviews: 0,
        repeated: 0,
        semester: '2026.1'
      });
      theta = calculateIRTAbility(attempts);
      se = calculateStandardError(theta, attempts);
    }

    const adjustedScore = calculateIRTAdjustedScore(theta, se, currentUserScore.answered);

    list.push({
      name: `${currentUserScore.name} (Você)`,
      institution: filters.institutions[0] || 'Geral',
      banca: filters.banca !== 'Todas' ? filters.banca : 'Múltiplas',
      answered: currentUserScore.answered,
      correct: currentUserScore.correct,
      theta,
      se,
      adjustedScore,
      isCurrentUser: true
    });
  }

  list.sort((a, b) => b.adjustedScore - a.adjustedScore);
  const scoresArray = list.map((item) => item.adjustedScore);

  return list.map((item, index) => {
    const rawAccuracy = item.answered > 0 ? (item.correct / item.answered) * 100 : 0;
    const percResult = calculateEmpiricalPercentile(item.adjustedScore, scoresArray);

    return {
      rank: index + 1,
      name: item.name,
      institution: item.institution,
      banca: item.banca,
      answered: item.answered,
      correct: item.correct,
      rawAccuracy,
      adjustedScore: item.adjustedScore,
      percentile: percResult.roundedPercentile,
      formattedPercentile: `${percResult.formattedPercentile} (Provisório)`,
      theta: item.theta,
      standard_error: item.se,
      isOfficial: false
    };
  });
}
