export type StudyModalidade =
  | 'Acesso Direto'
  | 'Revalida'
  | 'R+'
  | 'Título de Especialista'
  | 'Residência Médica'
  | 'Ciclo Básico'
  | 'R+ Clínica Médica'
  | 'R+ Pediatria'
  | 'R+ Cirurgia'
  | 'R+ Ginecologia e Obstetrícia'
  | 'R+ Neuropediatria'
  | 'Título de Oftalmologia (CBO)'
  | 'Título Clínica Médica (TECM)';

export type QuestionStatus =
  | 'Todas'
  | 'Não vistas'
  | 'Resolvidas'
  | 'Acertadas'
  | 'Erradas'
  | 'Ainda não acertadas';

export type QuestionDifficulty = 'Todas' | 'Fácil' | 'Médio' | 'Difícil' | 'Desconhecido';

export type QuestionType = 'Todas' | 'Múltipla escolha' | 'Dissertativa' | 'Discursiva' | 'Certo ou errado' | 'Verdadeiro ou falso' | 'Certo e Errado';

export interface SubfocoNode {
  subfoco: string;
  sub_subfocos?: string[];
  questoes_est?: number;
}

export type SubfocoItem = string | SubfocoNode;

export interface SpecialtyHierarchy {
  especialidade: string;
  temas: {
    tema: string;
    focos: {
      foco: string;
      subfocos: SubfocoItem[];
    }[];
  }[];
}

export interface AdvancedFilterState {
  search: string;
  modalidades: StudyModalidade[];
  especialidades: string[];
  temas: string[];
  focos: string[];
  subfocos: string[];
  subSubfocos?: string[];
  clinicalPaths?: string[][];
  programaRplus?: string[];
  bancaOrganizadora?: string[];
  macrorregioes?: string[];
  apenasComImagem?: boolean;
  apenasComentadas?: boolean;
  eixoClinico?: string[];
  instituicoes: string[];
  anos: number[];
  tipoProva: string[];
  status: QuestionStatus;
  dificuldade: QuestionDifficulty;
  tipoQuestao: QuestionType;
  ocultarAnuladasErro: boolean;
  ocultarRevisadas: boolean;
  ultimos5Anos: boolean;
  aleatorizar?: boolean;
  userSolvedIds?: string[];
  userCorrectIds?: string[];
  userWrongIds?: string[];
}

export interface QuestionOption {
  letter: 'A' | 'B' | 'C' | 'D' | 'E';
  text: string;
  explanation?: string;
}

export interface StudentComment {
  id: string;
  questionId: string;
  userId?: string;
  userName: string;
  userAvatar?: string;
  content: string;
  createdAt: string;
  likes: number;
  isLiked?: boolean;
}

export interface Question {
  id: string;
  code: string;
  institution: string;
  banca: string;
  year: number;
  tipoProva?: string;
  modalidade: StudyModalidade;
  modalidades?: StudyModalidade[];
  especialidade: string;
  specialty?: string;
  tema: string;
  foco: string;
  subfoco: string;
  sub_subfoco?: string;
  subSubfoco?: string;
  subtheme?: string;
  difficulty: 'Fácil' | 'Médio' | 'Difícil' | 'Desconhecido';
  type: 'Múltipla escolha' | 'Dissertativa' | 'Discursiva' | 'Certo ou errado' | 'Verdadeiro ou falso';
  isAnulada: boolean;
  statement: string;
  options: QuestionOption[];
  correctAnswer: 'A' | 'B' | 'C' | 'D' | 'E' | '' | 'ANULADA' | (string & {});
  commentary: string;
  mainErrorReason?: string;
  takeHomeMessage?: string;
  guidelineEvolution?: string;
  references?: string[];
  imageUrl?: string;
  images?: string[];
}

export type Modalidade = 'Residência' | 'Revalida' | 'Graduação / Internato';
export type PeriodFilter = '1d' | '7d' | '30d' | 'mes' | '3m' | '6m' | '2026.1' | '2026.2' | 'all' | 'custom';
export type ActiveTab =
  | 'home'
  | 'cronograma'
  | 'agenda'
  | 'banco'
  | 'caderno_erros'
  | 'flashcards'
  | 'resumos'
  | 'mapas'
  | 'listas'
  | 'provas'
  | 'simulados'
  | 'stats'
  | 'ranking'
  | 'configuracoes'
  | 'curadoria'
  | 'reportes'
  | 'auditoria_medevo'
  | 'admin_integridade'
  | 'admin_usuarios'
  | 'admin_pagamentos'
  | 'admin_embaixadores'
  | 'admin_planos';

export * from './flashcards';
export * from './studySchedule';

export type ReportReason =
  | 'Gabarito divergente / incorreto'
  | 'Erro no enunciado ou texto'
  | 'Alternativa com erro ou duplicada'
  | 'Imagem ilegível ou ausente'
  | 'Diretriz desatualizada'
  | 'Outro';

export type ReportStatus = 'pending' | 'in_progress' | 'resolved' | 'dismissed';

export interface StudentProfileSummary {
  id?: string;
  name?: string;
  email?: string;
  college?: string;
  specialtyTarget?: string;
  avatarUrl?: string;
  role?: string;
  isRegistered?: boolean;
}

export interface QuestionReport {
  id: string;
  questionId: string;
  userId?: string | null;
  userEmail?: string | null;
  userName?: string | null;
  userProfile?: StudentProfileSummary;
  reason: ReportReason | string;
  details: string;
  status: ReportStatus;
  adminNotes?: string | null;
  createdAt: string;
  resolvedAt?: string | null;
  question?: Partial<Question>;
}

export type ErrorReasonType =
  | 'lacuna_teorica'
  | 'desatencao'
  | 'duvida_entre_duas'
  | 'interpretacao'
  | 'pegadinha'
  | 'tempo_esgotado'
  | 'outro';

export interface AttemptRecord {
  letter: 'A' | 'B' | 'C' | 'D' | 'E';
  isCorrect: boolean;
  timestamp: number;
  errorReason?: ErrorReasonType;
}

export interface UserAnswerItem {
  letter: 'A' | 'B' | 'C' | 'D' | 'E' | '';
  isCorrect: boolean;
  timestamp: number;
  isWritten?: boolean;
  writtenAnswer?: string;
  selfEvaluated?: boolean;
  difficulty: 'Fácil' | 'Médio' | 'Difícil' | 'Desconhecido';
  isAnulada: boolean;
  specialty?: string;
  tema?: string;
  foco?: string;
  subfoco?: string;
  sub_subfoco?: string;
  subSubfoco?: string;
  banca?: string;
  year?: number | string;
  code?: string;
  errorReason?: ErrorReasonType;
  studentNotes?: string;
  statusRetrial?: 'pendente' | 'recuperado';
  lastRetriedAt?: number;
  syncedRemotely?: boolean;
  serverAnsweredAt?: string;
  // Rastreabilidade do Erro para Sessão de Revisão às Cegas
  previousLetter?: 'A' | 'B' | 'C' | 'D' | 'E';
  previousIsCorrect?: boolean;
  previousTimestamp?: number;
  previousErrorReason?: ErrorReasonType;
  attempts?: AttemptRecord[];
}

export interface PerformanceFilterState {
  institutions: string[];
  banca: string;
  period: PeriodFilter;
  modalidade: Modalidade;
  customStartDate?: string;
  customEndDate?: string;
}

export interface StudentProfile {
  id: string;
  name: string;
  avatar?: string;
  modalidade: Modalidade;
  institution: string;
  banca: string;
  answered: number;
  correct: number;
  uniqueAnswered: number;
  reviews: number;
  repeated: number;
  semester: '2026.1' | '2026.2';
}

export type RankingStatus = 'locked' | 'approximate' | 'official' | 'unranked' | 'provisional' | 'calibrando';

export interface PercentileResult {
  percentile: number | null;
  status: RankingStatus;
  missingForApprox: number;
  missingForOfficial: number;
  missingForNextTier?: number;
  adjustedScore: number;
  eligibleTotalStudents: number;
  rankPosition?: number;
  // Métricas do modelo estatístico IRT
  theta?: number;
  standard_error?: number;
  reliability?: number;
  validQuestionsCount?: number;
  easyCount?: number;
  mediumCount?: number;
  hardCount?: number;
  formattedPercentile?: string;
  statusLabel?: string;
  isOfficial?: boolean;
}

export interface UserAttempt {
  question_id: string;
  difficulty: 'Fácil' | 'Médio' | 'Difícil' | 'Desconhecido';
  correct: boolean;
  user_id: string;
  timestamp: number;
  selectedLetter?: 'A' | 'B' | 'C' | 'D' | 'E';
  specialty?: string;
  tema?: string;
  foco?: string;
  subfoco?: string;
  sub_subfoco?: string;
  subSubfoco?: string;
}

export interface DetailedHierarchyStats {
  specialty: string;
  tema: string;
  foco: string;
  subfoco: string;
  total: number;
  correct: number;
  accuracy: number;
  difficultyDistribution?: {
    facil: number;
    medio: number;
    dificil: number;
  };
}

export interface UserStats {
  totalAnswered: number;
  uniqueAnswered: number;
  reviews: number;
  repeated: number;
  totalCorrect: number;
  totalIncorrect: number;
  accuracyRate: number;
  daysOnPlatform: number;
  streakDays: number;
  studyTimeMinutes: number;
  percentileInfo: PercentileResult;
  historyByDay: {
    date: string;
    answered: number;
    correct: number;
  }[];
  historyByWeek?: {
    id: string;
    label: string;
    periodRange: string;
    answered: number;
    correct: number;
    accuracy: number;
  }[];
  historyByMonth?: {
    id: string;
    label: string;
    year: number;
    answered: number;
    correct: number;
    accuracy: number;
  }[];
  bySpecialty: {
    specialty: string;
    total: number;
    correct: number;
    accuracy: number;
  }[];
  byTheme?: {
    specialty: string;
    tema: string;
    total: number;
    correct: number;
    accuracy: number;
  }[];
  byFocus?: DetailedHierarchyStats[];
}

export interface FilterState {
  specialty: string;
  institution: string;
  year: string;
  difficulty: string;
  search: string;
}

export interface QuestionList {
  id: string;
  userId?: string;
  title: string;
  folderId?: string;
  questionIds: string[];
  totalQuestions: number;
  completedQuestions: number;
  lastStudiedAt: string;
  inProgress: boolean;
  progressPercentage: number;
  filters?: Partial<AdvancedFilterState>;
  lastQuestionIndex?: number;
  lastQuestionId?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface Folder {
  id: string;
  userId?: string;
  name: string;
  parentId?: string | null;
  color?: string;
  createdAt?: string;
  updatedAt?: string;
}

export * from './reviewSession';
