export type MaterialVersionMode = 'summary' | 'book';

export type MaterialInlineBlockType = 'questions' | 'flashcards';

export type MaterialIncidenceTier = 'low' | 'medium' | 'high' | 'critical' | 'update';

export interface MaterialInlineBlock {
  id: string;
  sectionId: string;
  type: MaterialInlineBlockType;
  title?: string;
  subfocus?: string;
  questionIds?: string[];
  flashcardIds?: string[];
  limit?: number;
  incidenceTier?: MaterialIncidenceTier;
  incidencePct?: number;
  targetCount?: number;
}

export interface MaterialFocusNeighbor {
  slug: string;
  focusKey: string;
  especialidade: string;
  tema: string;
  foco: string;
}

export interface MaterialCatalogFocus {
  slug: string;
  focusKey: string;
  orderIndex: number;
  especialidade: string;
  tema: string;
  foco: string;
  subfocos: string[];
  materialId: string | null;
  title: string;
  hasSummary: boolean;
  hasBook: boolean;
  lastUpdatedYear: number | null;
  guidelineBadge: string | null;
  flashcardCount: number;
  prevSlug: string | null;
  nextSlug: string | null;
}

export interface MaterialCatalogTheme {
  slug: string;
  especialidade: string;
  tema: string;
  focos: MaterialCatalogFocus[];
  availableCount: number;
}

export interface MaterialCatalogSpecialty {
  slug: string;
  especialidade: string;
  temas: MaterialCatalogTheme[];
  totalTemas: number;
  totalFocos: number;
  availableCount: number;
}

export interface MaterialCatalogResponse {
  specialties: MaterialCatalogSpecialty[];
  totalSpecialties: number;
  totalThemes: number;
  totalFoci: number;
  availableMaterialsCount: number;
}

export interface MaterialDetailPayload {
  focus: MaterialCatalogFocus;
  prevFocus: MaterialFocusNeighbor | null;
  nextFocus: MaterialFocusNeighbor | null;
  summaryMarkdown: string | null;
  bookMarkdown: string | null;
  keyPoints: string[];
  inlineBlocks: MaterialInlineBlock[];
  linkedQuestionIds: string[];
  recurrenceStats: Record<string, unknown> | null;
  readTimeMinutes: number | null;
  source: 'supabase' | 'legacy' | 'empty';
}

export interface MaterialReadingProgress {
  focusKey: string;
  materialId: string;
  materialCompleted: boolean;
  materialCompletedAt: string | null;
  lastReadAt: string | null;
  lastMode: MaterialVersionMode;
  lastSectionId: string | null;
  readProgressPct: number;
}
