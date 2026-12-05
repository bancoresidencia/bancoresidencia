export type TaxonomyLevel = 1 | 2 | 3 | 4 | 5;

export type TaxonomyLevelName =
  | 'especialidade'
  | 'tema'
  | 'foco'
  | 'subfoco'
  | 'sub_subfoco';

export type RecurrenceModalidade =
  | 'ALL'
  | 'Acesso Direto'
  | 'R+'
  | 'Revalida'
  | 'Título de Especialista';

export const RECURRENCE_MODALIDADES: readonly RecurrenceModalidade[] = [
  'ALL',
  'Acesso Direto',
  'R+',
  'Revalida',
  'Título de Especialista'
] as const;

export type RecurrenceScopeType = 'general' | 'institution';

export type RecurrencePriorityTier = 'critica' | 'alta' | 'media' | 'baixa';

export type RecurrenceTrendStatus = 'alta' | 'estavel' | 'queda' | 'insuficiente';

export type RecurrenceSnapshotStatus = 'draft' | 'certified' | 'archived';

export type SimilarityComparisonLevel = 2 | 3;

export interface TaxonomyNodeRecord {
  nodeKey: string;
  level: TaxonomyLevel;
  levelName: TaxonomyLevelName;
  parentKey: string | null;
  especialidade: string;
  tema: string | null;
  foco: string | null;
  subfoco: string | null;
  subSubfoco: string | null;
  label: string;
  slug: string;
  materialSlug: string | null;
  orderIndex: number;
  taxonomyVersion: string;
  isActive: boolean;
}

export interface RecurrenceSnapshotRecord {
  id: string;
  runKey: string;
  taxonomyVersion: string;
  yearMin: number | null;
  yearMax: number | null;
  totalQuestionsScanned: number;
  institutionsCount: number;
  status: RecurrenceSnapshotStatus;
  auditHash: string | null;
  notes: string | null;
  createdAt: string;
  certifiedAt: string | null;
}

export type YearlyQuestionCounts = Record<string, number>;

export type DifficultyBreakdown = {
  Fácil?: number;
  Médio?: number;
  Difícil?: number;
};

export interface RecurrenceMetricRecord {
  snapshotId: string;
  scopeType: RecurrenceScopeType;
  institutionKey: string;
  modalidade: RecurrenceModalidade;
  nodeKey: string;
  level: TaxonomyLevel;
  parentKey: string | null;
  questionCount: number;
  parentTotalQuestions: number;
  scopeTotalQuestions: number;
  pctWithinParent: number;
  pctOfScope: number;
  weightedScore: number;
  heatScore: number;
  priorityTier: RecurrencePriorityTier;
  trend: RecurrenceTrendStatus;
  isReliableSample: boolean;
  byYear: YearlyQuestionCounts;
  difficultyBreakdown: DifficultyBreakdown;
}

export interface RecurrenceNodeWithMetric {
  node: TaxonomyNodeRecord;
  metric: RecurrenceMetricRecord | null;
  childrenCount?: number;
}

export interface InstitutionTopNodeSummary {
  nodeKey: string;
  label: string;
  questionCount: number;
  pctOfScope: number;
  heatScore: number;
}

export interface InstitutionRecurrenceProfileRecord {
  snapshotId: string;
  institutionKey: string;
  modalidade: RecurrenceModalidade;
  institutionName: string;
  uf: string | null;
  macrorregiao: string | null;
  bancaOrganizadora: string | null;
  totalQuestions: number;
  yearMin: number | null;
  yearMax: number | null;
  byYear: YearlyQuestionCounts;
  topEspecialidades: InstitutionTopNodeSummary[];
  topTemas: InstitutionTopNodeSummary[];
  topFocos: InstitutionTopNodeSummary[];
  isReliableSample: boolean;
}

export interface SimilarityNodeHighlight {
  nodeKey: string;
  label: string;
  pctA: number;
  pctB: number;
  diffPct: number;
}

export interface InstitutionSimilarityRecord {
  snapshotId: string;
  modalidade: RecurrenceModalidade;
  comparisonLevel: SimilarityComparisonLevel;
  institutionA: string;
  institutionB: string;
  cosineSimilarity: number;
  jsSimilarity: number;
  overlapScore: number;
  compositeSimilarity: number;
  sharedTopNodes: SimilarityNodeHighlight[];
  divergentNodes: SimilarityNodeHighlight[];
  sampleSizeA: number;
  sampleSizeB: number;
}

export interface RecurrenceOverviewPayload {
  snapshot: RecurrenceSnapshotRecord | null;
  scopeType: RecurrenceScopeType;
  institutionKey: string;
  modalidade: RecurrenceModalidade;
  profile: InstitutionRecurrenceProfileRecord | null;
  availableInstitutions: InstitutionRecurrenceProfileRecord[];
  especialidades: RecurrenceNodeWithMetric[];
}

export interface RecurrenceChildrenPayload {
  snapshot: RecurrenceSnapshotRecord | null;
  parent: TaxonomyNodeRecord | null;
  breadcrumbs: TaxonomyNodeRecord[];
  items: RecurrenceNodeWithMetric[];
}

export interface InstitutionSimilarityPayload {
  snapshot: RecurrenceSnapshotRecord | null;
  institutionKey: string;
  modalidade: RecurrenceModalidade;
  comparisonLevel: SimilarityComparisonLevel;
  similarInstitutions: InstitutionSimilarityRecord[];
}
