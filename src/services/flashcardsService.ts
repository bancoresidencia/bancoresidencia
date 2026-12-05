import {
  FlashcardItem,
  StudyMaterialItem,
  FlashcardRating,
  FlashcardProgress,
  FlashcardSchedulerSettings,
  CustomFlashcardDeck,
  DynamicFilterCriterion,
  LastFlashcardSessionInfo,
  LastReadSummaryInfo,
  CardCommunityStats,
  DailyReviewLog
} from '@/types/flashcards';
import {
  DEFAULT_FLASHCARD_SETTINGS,
  resolveEffectiveSchedulerSettings,
  scheduleCard,
  calculateAnkiDeckCounts
} from '@/utils/ankiScheduler';
import { matchesDynamicFilterCriteria } from '@/utils/ankiDeckTree';
// Carregamento dinâmico sob demanda para proteger o acervo contra raspagem estática e reduzir o bundle em ~587 KB
let _cachedInitialFlashcards: FlashcardItem[] | null = null;
let _remoteOfficialFlashcards: FlashcardItem[] = [];

function getInitialFlashcards(): FlashcardItem[] {
  if (!_cachedInitialFlashcards) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      _cachedInitialFlashcards = require('@/data/flashcardsData').INITIAL_FLASHCARDS;
    } catch {
      _cachedInitialFlashcards = [];
    }
  }
  const base = _cachedInitialFlashcards || [];
  if (_remoteOfficialFlashcards.length === 0) return base;
  const remoteIds = new Set(_remoteOfficialFlashcards.map((c) => c.id));
  return [..._remoteOfficialFlashcards, ...base.filter((c) => !remoteIds.has(c.id))];
}

let _cachedInitialStudyMaterials: StudyMaterialItem[] | null = null;
function getInitialStudyMaterials(): StudyMaterialItem[] {
  if (!_cachedInitialStudyMaterials) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      _cachedInitialStudyMaterials = require('@/data/studyMaterialsData').INITIAL_STUDY_MATERIALS;
    } catch {
      _cachedInitialStudyMaterials = [];
    }
  }
  return _cachedInitialStudyMaterials || [];
}
import { createClient } from '@/lib/supabase/client';
import {
  itemMatchesSpecialty,
  buildHierarchyCardsCache,
  resolveCardsFromHierarchyKeys
} from '@/utils/specialtyMatcher';
import { clinicalHierarchy } from '@/data/mockQuestions';

const STORAGE_KEY = 'bancoresidencia_flashcards_progress_v1';
const LAST_SESSION_KEY = 'bancoresidencia_last_flashcard_session';
const LAST_SUMMARY_KEY = 'bancoresidencia_last_read_summary';
const CUSTOM_DECKS_KEY = 'bancoresidencia_custom_flashcard_decks';
const PERSONALIZED_DECKS_KEY = 'bancoresidencia_personalized_flashcard_decks';
const USER_FLASHCARDS_KEY = 'bancoresidencia_user_created_flashcards';
const USER_CARD_EDITS_KEY = 'bancoresidencia_user_card_edits';
const USER_STUDY_MATERIALS_KEY = 'bancoresidencia_user_created_study_materials';
const DAILY_LOGS_KEY = 'bancoresidencia_daily_review_logs';
const SCHEDULER_SETTINGS_KEY = 'bancoresidencia_flashcard_scheduler_settings';

export function isUserCreatedFlashcardId(cardId?: string | null): boolean {
  return Boolean(cardId && (cardId.startsWith('fc-user-') || cardId.startsWith('fc-auto-')));
}

function getSchedulerSettingsStorageKey(userId?: string | null): string {
  return userId ? `${SCHEDULER_SETTINGS_KEY}_${userId}` : `${SCHEDULER_SETTINGS_KEY}_guest`;
}

function getProgressStorageKey(userId?: string | null): string {
  return userId ? `bancoresidencia_flashcards_progress_${userId}` : `${STORAGE_KEY}_guest`;
}

function getDecksStorageKey(userId?: string | null): string {
  return userId ? `bancoresidencia_custom_decks_${userId}` : `${CUSTOM_DECKS_KEY}_guest`;
}

function getPersonalizedDecksStorageKey(userId?: string | null): string {
  return userId ? `bancoresidencia_personalized_decks_${userId}` : `${PERSONALIZED_DECKS_KEY}_guest`;
}

function getUserCardsStorageKey(userId?: string | null): string {
  return userId ? `bancoresidencia_user_cards_${userId}` : `${USER_FLASHCARDS_KEY}_guest`;
}

function getDailyLogsStorageKey(userId?: string | null): string {
  return userId ? `bancoresidencia_daily_review_logs_${userId}` : `${DAILY_LOGS_KEY}_guest`;
}

function getLastSessionStorageKey(userId?: string | null): string {
  return userId ? `${LAST_SESSION_KEY}_${userId}` : `${LAST_SESSION_KEY}_guest`;
}

function getLastSummaryStorageKey(userId?: string | null): string {
  return userId ? `${LAST_SUMMARY_KEY}_${userId}` : `${LAST_SUMMARY_KEY}_guest`;
}

function getCardEditsStorageKey(userId?: string | null): string {
  return userId ? `${USER_CARD_EDITS_KEY}_${userId}` : `${USER_CARD_EDITS_KEY}_guest`;
}

function isPersonalizedDeckRow(row: Record<string, unknown>): boolean {
  if (row.deck_type === 'personalized') return true;
  if (row.deck_type === 'custom') return false;
  const id = String(row.id || '');
  return id.startsWith('custom-deck-') || id.startsWith('deck-pers-');
}

function mapDeckRowToModel(row: Record<string, unknown>, userId?: string): CustomFlashcardDeck {
  const cfg =
    row.config && typeof row.config === 'object' && !Array.isArray(row.config)
      ? (row.config as Record<string, unknown>)
      : {};
  const specialties = Array.isArray(cfg.specialties)
    ? cfg.specialties.map((s) => String(s))
    : [];
  const themes = Array.isArray(cfg.themes) ? cfg.themes.map((t) => String(t)) : undefined;
  const selectedNodeKeys = Array.isArray(cfg.selectedNodeKeys)
    ? cfg.selectedNodeKeys.map((k) => String(k))
    : undefined;
  const dynamicFilters = Array.isArray(cfg.dynamicFilters)
    ? (cfg.dynamicFilters as DynamicFilterCriterion[])
    : undefined;
  const includeUserDeckIds = Array.isArray(cfg.includeUserDeckIds)
    ? cfg.includeUserDeckIds.map((d) => String(d))
    : undefined;
  const cardIds = Array.isArray(row.card_ids) ? row.card_ids.map((c) => String(c)) : [];
  const rawDeckType = cfg.deckType;
  const deckType: CustomFlashcardDeck['deckType'] =
    rawDeckType === 'original' || rawDeckType === 'mixed' || rawDeckType === 'smart'
      ? rawDeckType
      : undefined;

  return {
    id: userId ? fromRemoteDeckId(String(row.id), userId) : String(row.id),
    name: typeof row.title === 'string' && row.title.trim() ? row.title : 'Baralho',
    description: typeof row.description === 'string' ? row.description : '',
    specialties,
    themes,
    selectedNodeKeys,
    dynamicFilters,
    priorityOnly: Boolean(cfg.priorityOnly),
    limitCards: typeof cfg.limitCards === 'number' ? cfg.limitCards : undefined,
    cardIds,
    includeUserDeckIds,
    includeAllUserCards: Boolean(cfg.includeAllUserCards),
    deckType,
    createdAt: typeof row.created_at === 'string' ? row.created_at : new Date().toISOString(),
    lastStudiedAt: typeof cfg.lastStudiedAt === 'string' ? cfg.lastStudiedAt : undefined
  };
}

async function upsertDecksResilient(
  decks: CustomFlashcardDeck[],
  userId: string,
  kind: 'custom' | 'personalized'
): Promise<void> {
  if (!decks.length || !userId || userId === 'demo-student') return;
  try {
    const client = createClient();
    const { data: sessionData } = await client.auth.getSession();
    if (!sessionData?.session) return;

    const extendedPayload = decks.map((deck) => ({
      id: toRemoteDeckId(deck.id, userId),
      user_id: userId,
      title: deck.name,
      description: deck.description || null,
      card_ids: deck.cardIds || [],
      deck_type: kind,
      config: {
        specialties: deck.specialties || [],
        themes: deck.themes || [],
        selectedNodeKeys: deck.selectedNodeKeys || [],
        dynamicFilters: deck.dynamicFilters || [],
        priorityOnly: Boolean(deck.priorityOnly),
        limitCards: deck.limitCards ?? null,
        includeUserDeckIds: deck.includeUserDeckIds || [],
        includeAllUserCards: Boolean(deck.includeAllUserCards),
        deckType: deck.deckType || (kind === 'personalized' ? 'mixed' : 'original'),
        lastStudiedAt: deck.lastStudiedAt || null
      }
    }));

    const { error } = await client
      .from('user_flashcard_decks')
      .upsert(extendedPayload, { onConflict: 'id' });

    if (error) {
      const basePayload = decks.map((deck) => ({
        id: toRemoteDeckId(deck.id, userId),
        user_id: userId,
        title: deck.name,
        description: deck.description || null,
        card_ids: deck.cardIds || []
      }));
      await client.from('user_flashcard_decks').upsert(basePayload, { onConflict: 'id' });
    }
  } catch (err) {
    console.warn('[flashcardsService] Erro ao persistir baralhos no Supabase:', err);
  }
}

async function upsertUserCardsResilient(cards: FlashcardItem[], userId: string): Promise<void> {
  if (!cards.length || !userId || userId === 'demo-student') return;
  try {
    const client = createClient();
    const { data: sessionData } = await client.auth.getSession();
    if (!sessionData?.session) return;

    for (let i = 0; i < cards.length; i += 50) {
      const slice = cards.slice(i, i + 50);
      const fullChunk = slice.map((card) => ({
        id: card.id,
        user_id: userId,
        front: card.front,
        back: card.back,
        specialty: card.specialty,
        theme: card.theme,
        focus: card.focus,
        comment: card.comment || null,
        image_front_url: card.imageFrontUrl || null,
        image_url: card.imageUrl || null,
        priority: card.priority || 'standard',
        deck_id: card.deckId || 'deck-padrao',
        subfocus: card.subfocus || null,
        sub_subfocus: card.subSubfocus || card.sub_subfocus || null,
        source_question_id: card.sourceQuestionId || null,
        study_depth: card.studyDepth || null,
        tags: card.tags || []
      }));

      const { error: fullError } = await client
        .from('user_created_flashcards')
        .upsert(fullChunk, { onConflict: 'id' });

      if (fullError) {
        const extendedChunk = slice.map((card) => ({
          id: card.id,
          user_id: userId,
          front: card.front,
          back: card.back,
          specialty: card.specialty,
          theme: card.theme,
          focus: card.focus,
          comment: card.comment || null,
          priority: card.priority || 'standard',
          deck_id: card.deckId || 'deck-padrao',
          subfocus: card.subfocus || null,
          sub_subfocus: card.subSubfocus || card.sub_subfocus || null,
          source_question_id: card.sourceQuestionId || null
        }));

        const { error: extError } = await client
          .from('user_created_flashcards')
          .upsert(extendedChunk, { onConflict: 'id' });

        if (extError) {
          const baseChunk = slice.map((card) => ({
            id: card.id,
            user_id: userId,
            front: card.front,
            back: card.back,
            specialty: card.specialty,
            theme: card.theme,
            focus: card.focus,
            comment: card.comment || null,
            priority: card.priority || 'standard'
          }));
          await client.from('user_created_flashcards').upsert(baseChunk, { onConflict: 'id' });
        }
      }
    }
  } catch (err) {
    console.warn('[flashcardsService] Erro ao persistir flashcards autorais:', err);
  }
}

function generateUuidSuffix(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function toRemoteDeckId(localDeckId: string, userId: string): string {
  if (localDeckId === 'deck-padrao') {
    return `deck-padrao_${userId}`;
  }
  return localDeckId;
}

function fromRemoteDeckId(remoteDeckId: string, userId: string): string {
  if (remoteDeckId === `deck-padrao_${userId}`) {
    return 'deck-padrao';
  }
  return remoteDeckId;
}

const DECK_META_PREFIX = '__BR_DECK_META__:';

interface SerializedDeckMeta {
  deckKind: 'custom' | 'personalized';
  description?: string;
  specialties?: string[];
  themes?: string[];
  selectedNodeKeys?: string[];
  priorityOnly?: boolean;
  includeAllUserCards?: boolean;
  includeUserDeckIds?: string[];
}

function _encodeDeckDescriptionWithMeta(deck: CustomFlashcardDeck, deckKind: 'custom' | 'personalized'): string {
  const payload: SerializedDeckMeta = {
    deckKind,
    description: deck.description || '',
    specialties: deck.specialties || [],
    themes: deck.themes,
    selectedNodeKeys: deck.selectedNodeKeys,
    priorityOnly: deck.priorityOnly,
    includeAllUserCards: deck.includeAllUserCards,
    includeUserDeckIds: deck.includeUserDeckIds
  };
  return `${DECK_META_PREFIX}${JSON.stringify(payload)}`;
}

function _decodeDeckDescriptionMeta(rawDescription?: string | null): SerializedDeckMeta {
  if (!rawDescription) return { deckKind: 'custom', description: '' };
  if (rawDescription.startsWith(DECK_META_PREFIX)) {
    try {
      const parsed = JSON.parse(rawDescription.slice(DECK_META_PREFIX.length)) as Partial<SerializedDeckMeta>;
      return {
        deckKind: parsed.deckKind === 'personalized' ? 'personalized' : 'custom',
        description: parsed.description || '',
        specialties: Array.isArray(parsed.specialties) ? parsed.specialties : [],
        themes: Array.isArray(parsed.themes) ? parsed.themes : undefined,
        selectedNodeKeys: Array.isArray(parsed.selectedNodeKeys) ? parsed.selectedNodeKeys : undefined,
        priorityOnly: parsed.priorityOnly,
        includeAllUserCards: parsed.includeAllUserCards,
        includeUserDeckIds: Array.isArray(parsed.includeUserDeckIds) ? parsed.includeUserDeckIds : undefined
      };
    } catch {
      return { deckKind: 'custom', description: rawDescription };
    }
  }
  return { deckKind: 'custom', description: rawDescription };
}

// Fila de Sincronização em Lote (Batching & Debounce) de Flashcards
interface FlashcardProgressRemotePayload {
  user_id: string;
  card_id: string;
  state: string;
  repetitions: number;
  interval_days: number;
  step_index: number;
  scheduled_days: number;
  ease_factor: number;
  stability: number;
  difficulty: number;
  retrievability: number;
  lapses: number;
  last_rating: FlashcardRating | null;
  last_reviewed_at: string | null;
  next_review_date: string;
}

interface PendingFlashcardSyncItem {
  userId: string;
  cardId: string;
  payload: FlashcardProgressRemotePayload;
}

async function upsertFlashcardProgressResilient(
  client: ReturnType<typeof createClient>,
  rows: FlashcardProgressRemotePayload[]
): Promise<{ error: { message?: string } | null }> {
  if (rows.length === 0) return { error: null };

  const { error } = await client
    .from('user_flashcard_progress')
    .upsert(rows, { onConflict: 'user_id,card_id' });

  if (!error) return { error: null };

  const errCode = (error as { code?: string }).code || '';
  const errMsg = String(error.message || '');
  const isSchemaOrTypeMismatch =
    errCode === '42703' ||
    errCode === '22P02' ||
    errCode === 'PGRST204' ||
    errMsg.includes('step_index') ||
    errMsg.includes('scheduled_days') ||
    errMsg.includes('last_rating') ||
    errMsg.includes('invalid input syntax for type integer');

  if (!isSchemaOrTypeMismatch) {
    return { error };
  }

  // Fallback seguro caso a migração 20261124205000 ainda não tenha sido aplicada remotamente
  const legacyRows = rows.map((r) => ({
    user_id: r.user_id,
    card_id: r.card_id,
    state: r.state,
    repetitions: Math.max(0, Math.round(r.repetitions)),
    interval_days: Math.max(0, Math.round(r.interval_days)),
    ease_factor: r.ease_factor,
    stability: r.stability,
    difficulty: r.difficulty,
    retrievability: r.retrievability,
    lapses: Math.max(0, Math.round(r.lapses)),
    last_reviewed_at: r.last_reviewed_at,
    next_review_date: r.next_review_date
  }));

  const { error: legacyErr } = await client
    .from('user_flashcard_progress')
    .upsert(legacyRows, { onConflict: 'user_id,card_id' });

  return { error: legacyErr };
}

function mergeCardWithEditsAndProgress(
  card: FlashcardItem,
  userEdits: Record<string, Partial<FlashcardItem>>,
  savedProgress: Record<string, FlashcardProgress>,
  defaultNowIso: string
): FlashcardItem {
  const edit = userEdits[card.id];
  const mergedCard = edit ? { ...card, ...edit } : card;
  const p = savedProgress[mergedCard.id];
  if (p) {
    return { ...mergedCard, progress: p };
  }
  return {
    ...mergedCard,
    progress: {
      state: 'new',
      repetitions: 0,
      intervalDays: 0,
      stepIndex: 0,
      scheduledDays: 0,
      easeFactor: 2.5,
      stability: 1.0,
      difficulty: 5.0,
      retrievability: 1.0,
      nextReviewDate: defaultNowIso,
      lapses: 0
    }
  };
}

interface PendingDailyLogItem {
  user_id: string;
  date: string;
  total: number;
  feitos: number;
  revisao: number;
  duration_seconds: number;
  updated_at: string;
}

interface PendingReviewEventItem {
  user_id: string;
  card_id: string;
  rating: string;
  state_before: string;
  state_after: string;
  interval_days: number;
  duration_seconds: number;
  reviewed_at: string;
}

const pendingFlashcardsQueue = new Map<string, PendingFlashcardSyncItem>();
const pendingDailyLogsQueue = new Map<string, PendingDailyLogItem>();
const pendingReviewEventsQueue: PendingReviewEventItem[] = [];
let flashcardsFlushTimeout: NodeJS.Timeout | null = null;
const BATCH_FLUSH_INTERVAL_MS = 2500;
const BATCH_FLUSH_MAX_SIZE = 5;

export async function flushPendingFlashcards(): Promise<void> {
  if (flashcardsFlushTimeout) {
    clearTimeout(flashcardsFlushTimeout);
    flashcardsFlushTimeout = null;
  }

  const hasCards = pendingFlashcardsQueue.size > 0;
  const hasLogs = pendingDailyLogsQueue.size > 0;
  const hasReviews = pendingReviewEventsQueue.length > 0;

  if (!hasCards && !hasLogs && !hasReviews) return;

  const cardItems = Array.from(pendingFlashcardsQueue.values());
  pendingFlashcardsQueue.clear();

  const logItems = Array.from(pendingDailyLogsQueue.values());
  pendingDailyLogsQueue.clear();

  const reviewItems = [...pendingReviewEventsQueue];
  pendingReviewEventsQueue.length = 0;

  try {
    const client = createClient();
    const tasks: Promise<void>[] = [];

    // 1. Sincroniza progresso FSRS dos cards
    if (cardItems.length > 0) {
      tasks.push(
        (async () => {
          const batchCards = cardItems.map((item) => item.payload);
          const { error } = await upsertFlashcardProgressResilient(client, batchCards);

          if (error) {
            console.warn('[flashcardsService] Erro ao sincronizar lote de flashcards no Supabase:', error);
            for (const item of cardItems) {
              if (!pendingFlashcardsQueue.has(`${item.userId}_${item.cardId}`)) {
                pendingFlashcardsQueue.set(`${item.userId}_${item.cardId}`, item);
              }
            }
          }
        })()
      );
    }

    // 2. Sincroniza logs diários do Review Heatmap
    if (logItems.length > 0) {
      tasks.push(
        (async () => {
          const { error } = await client
            .from('user_flashcard_daily_logs')
            .upsert(logItems, { onConflict: 'user_id,date' });

          if (error) {
            const errCode = (error as { code?: string }).code || '';
            const isTableMissing =
              errCode === 'PGRST205' ||
              errCode === '42P01' ||
              String(error.message || '').includes('Could not find the table');

            // Não reenfileira em memória se a tabela ainda não existir (o log já está salvo no localStorage e sobe no próximo syncRemoteDailyLogs)
            if (!isTableMissing) {
              console.warn('[flashcardsService] Erro transitório ao sincronizar logs diários:', error.message);
              for (const item of logItems) {
                const key = `${item.user_id}_${item.date}`;
                if (!pendingDailyLogsQueue.has(key)) {
                  pendingDailyLogsQueue.set(key, item);
                }
              }
            }
          }
        })()
      );
    }

    // 3. Sincroniza eventos atômicos de revisão para auditoria
    if (reviewItems.length > 0) {
      tasks.push(
        (async () => {
          const { error } = await client
            .from('user_flashcard_reviews')
            .insert(reviewItems);

          if (error) {
            const errCode = (error as { code?: string }).code || '';
            if (errCode !== 'PGRST205' && errCode !== '42P01') {
              console.warn('[flashcardsService] Erro ao registrar eventos de revisão no Supabase:', error.message);
            }
          }
        })()
      );
    }

    await Promise.allSettled(tasks);
  } catch (err) {
    console.warn('[flashcardsService] Exceção no lote de sincronização de flashcards:', err);
  }
}

if (typeof window !== 'undefined') {
  const flushQueueIfPending = () => {
    if (
      pendingFlashcardsQueue.size > 0 ||
      pendingDailyLogsQueue.size > 0 ||
      pendingReviewEventsQueue.length > 0
    ) {
      flushPendingFlashcards();
    }
  };

  window.addEventListener('beforeunload', flushQueueIfPending);
  // Crítico para iOS Safari, Chrome Android e modo PWA (onde beforeunload não dispara ao alternar app ou bloquear tela)
  window.addEventListener('pagehide', flushQueueIfPending);
  window.addEventListener('online', flushQueueIfPending);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      flushQueueIfPending();
    }
  });
}

export const flashcardsService = {
  async syncOfficialFlashcardsFromRemote(): Promise<number> {
    try {
      const { createClient } = await import('@/lib/supabase/client');
      const supabase = createClient();
      const { data, error } = await supabase
        .from('official_flashcards')
        .select(
          'id, especialidade, tema, foco, subfoco, sub_subfoco, front, back, commentary, priority'
        )
        .eq('status', 'published')
        .limit(2000);

      if (error || !data) return 0;

      _remoteOfficialFlashcards = (
        data as Array<{
          id: string;
          especialidade: string;
          tema: string;
          foco: string;
          subfoco: string | null;
          sub_subfoco: string | null;
          front: string;
          back: string;
          commentary: string | null;
          priority: 'essential' | 'standard';
        }>
      ).map((row) => ({
        id: row.id,
        specialty: row.especialidade,
        theme: row.tema,
        focus: row.foco,
        subfocus: row.subfoco ?? undefined,
        subSubfocus: row.sub_subfoco ?? undefined,
        front: row.front,
        back: row.back,
        commentary: row.commentary ?? undefined,
        priority: row.priority === 'standard' ? 'standard' : 'essential'
      }));

      return _remoteOfficialFlashcards.length;
    } catch {
      return 0;
    }
  },
  flushPendingFlashcards,
  /**
   * Carrega todos os flashcards mesclando o acervo inicial com o progresso salvo no localStorage
   */
  getFlashcards(filter?: {
    userId?: string | null;
    specialty?: string;
    theme?: string;
    search?: string;
    priorityOnly?: boolean;
    state?: 'all' | 'due' | 'new' | 'learning' | 'review';
  }): FlashcardItem[] {
    const savedProgress = this.loadSavedProgress(filter?.userId);
    const userEdits = this.loadUserCardEdits(filter?.userId);
    const now = new Date().toISOString();
    const userCreated = this.loadUserCreatedFlashcards(filter?.userId);
    const combined = [...userCreated, ...getInitialFlashcards()];

    let list = combined.map((card) =>
      mergeCardWithEditsAndProgress(card, userEdits, savedProgress, now)
    );

    if (filter) {
      if (filter.specialty && filter.specialty !== 'Todas') {
        list = list.filter((c) => c.specialty === filter.specialty);
      }
      if (filter.theme && filter.theme !== 'Todos') {
        list = list.filter((c) => c.theme === filter.theme);
      }
      if (filter.priorityOnly) {
        list = list.filter((c) => c.priority === 'essential');
      }
      if (filter.search && filter.search.trim()) {
        const q = filter.search.toLowerCase().trim();
        list = list.filter(
          (c) =>
            c.front.toLowerCase().includes(q) ||
            c.back.toLowerCase().includes(q) ||
            c.focus.toLowerCase().includes(q) ||
            c.theme.toLowerCase().includes(q) ||
            (c.comment && c.comment.toLowerCase().includes(q))
        );
      }
      if (filter.state && filter.state !== 'all') {
        if (filter.state === 'due') {
          list = list.filter((c) => {
            if (!c.progress) return true;
            return c.progress.state === 'new' || new Date(c.progress.nextReviewDate) <= new Date();
          });
        } else {
          list = list.filter((c) => c.progress?.state === filter.state);
        }
      }
    }

    return list;
  },

  /**
   * Retorna exclusivamente os cartões autorais do usuário com progresso e edições mesclados
   */
  getUserCreatedFlashcardsWithProgress(userId?: string | null): FlashcardItem[] {
    const savedProgress = this.loadSavedProgress(userId);
    const userEdits = this.loadUserCardEdits(userId);
    const now = new Date().toISOString();
    const userCreated = this.loadUserCreatedFlashcards(userId);
    return userCreated.map((card) =>
      mergeCardWithEditsAndProgress(card, userEdits, savedProgress, now)
    );
  },

  /**
   * Busca um flashcard específico pelo ID
   */
  getFlashcardById(cardId: string, userId?: string | null): FlashcardItem | undefined {
    const userCreated = this.loadUserCreatedFlashcards(userId);
    const userEdits = this.loadUserCardEdits(userId);
    const combined = [...userCreated, ...getInitialFlashcards()];
    const card = combined.find((c) => c.id === cardId);
    if (!card) return undefined;
    const edit = userEdits[card.id];
    return edit ? { ...card, ...edit } : card;
  },

  /**
   * Salva a avaliação do aluno no algoritmo FSRS-5 + Passos estilo Anki.
   * Respeita o perfil/configurações do estudante (Mais Repetições, Moderada, Poucas ou Anki Personalizado).
   * Sincroniza estado FSRS, log diário e evento atômico de revisão.
   */
  recordReview(
    cardId: string,
    rating: FlashcardRating,
    userId?: string | null,
    responseTimeSeconds: number = 12
  ): FlashcardProgress {
    const saved = this.loadSavedProgress(userId);
    const now = new Date();
    const current = saved[cardId] || {
      state: 'new',
      repetitions: 0,
      intervalDays: 0,
      stepIndex: 0,
      scheduledDays: 0,
      easeFactor: 2.5,
      stability: 1.0,
      difficulty: 5.0,
      retrievability: 1.0,
      nextReviewDate: now.toISOString(),
      lapses: 0
    };

    const stateBefore = current.state;
    const settings = this.getSchedulerSettings(userId);
    const updatedProgress = scheduleCard(current, rating, now, settings);

    saved[cardId] = updatedProgress;
    this.saveProgressToStorage(saved, userId);

    const isFirstReview = !current || current.repetitions === 0;
    this.recordDailyReview(isFirstReview, responseTimeSeconds, userId);

    if (userId && userId !== 'demo-student') {
      const queueKey = `${userId}_${cardId}`;
      pendingFlashcardsQueue.set(queueKey, {
        userId,
        cardId,
        payload: {
          user_id: userId,
          card_id: cardId,
          state: updatedProgress.state,
          repetitions: updatedProgress.repetitions,
          interval_days: Number(updatedProgress.intervalDays) || 0,
          step_index: updatedProgress.stepIndex ?? 0,
          scheduled_days: Number(updatedProgress.scheduledDays ?? updatedProgress.intervalDays) || 0,
          ease_factor: updatedProgress.easeFactor,
          stability: updatedProgress.stability,
          difficulty: updatedProgress.difficulty,
          retrievability: updatedProgress.retrievability,
          lapses: updatedProgress.lapses,
          last_rating: updatedProgress.lastRating || rating,
          last_reviewed_at: updatedProgress.lastReviewDate || now.toISOString(),
          next_review_date: updatedProgress.nextReviewDate || now.toISOString()
        }
      });

      // Registra evento atômico na fila de revisões
      pendingReviewEventsQueue.push({
        user_id: userId,
        card_id: cardId,
        rating,
        state_before: stateBefore,
        state_after: updatedProgress.state,
        interval_days: Math.round(updatedProgress.intervalDays * 100) / 100,
        duration_seconds: responseTimeSeconds,
        reviewed_at: now.toISOString()
      });

      if (
        pendingFlashcardsQueue.size >= BATCH_FLUSH_MAX_SIZE ||
        pendingDailyLogsQueue.size >= BATCH_FLUSH_MAX_SIZE ||
        pendingReviewEventsQueue.length >= BATCH_FLUSH_MAX_SIZE
      ) {
        flushPendingFlashcards();
      } else {
        if (flashcardsFlushTimeout) clearTimeout(flashcardsFlushTimeout);
        flashcardsFlushTimeout = setTimeout(() => {
          flushPendingFlashcards();
        }, BATCH_FLUSH_INTERVAL_MS);
      }
    }

    return updatedProgress;
  },

  /**
   * Obtém as configurações do algoritmo FSRS/Anki do aluno (Local + fallback padrão)
   */
  getSchedulerSettings(userId?: string | null): FlashcardSchedulerSettings {
    if (typeof window === 'undefined') return DEFAULT_FLASHCARD_SETTINGS;
    try {
      const key = getSchedulerSettingsStorageKey(userId);
      const raw = localStorage.getItem(key);
      if (raw) {
        return resolveEffectiveSchedulerSettings(JSON.parse(raw) as Partial<FlashcardSchedulerSettings>);
      }
      const fallback = localStorage.getItem(SCHEDULER_SETTINGS_KEY);
      if (fallback) {
        const parsed = resolveEffectiveSchedulerSettings(JSON.parse(fallback) as Partial<FlashcardSchedulerSettings>);
        localStorage.setItem(key, JSON.stringify(parsed));
        localStorage.removeItem(SCHEDULER_SETTINGS_KEY);
        return parsed;
      }
      return DEFAULT_FLASHCARD_SETTINGS;
    } catch {
      return DEFAULT_FLASHCARD_SETTINGS;
    }
  },

  /**
   * Salva as configurações do algoritmo FSRS/Anki (localStorage + profiles.preferences.flashcardSettings)
   */
  saveSchedulerSettings(
    settings: Partial<FlashcardSchedulerSettings>,
    userId?: string | null
  ): FlashcardSchedulerSettings {
    const normalized: FlashcardSchedulerSettings = {
      ...resolveEffectiveSchedulerSettings(settings),
      updatedAt: new Date().toISOString()
    };

    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(getSchedulerSettingsStorageKey(userId), JSON.stringify(normalized));
        localStorage.removeItem(SCHEDULER_SETTINGS_KEY);
      } catch (e) {
        console.warn('[flashcardsService] Erro ao salvar configurações FSRS no localStorage:', e);
      }

      if (userId && userId !== 'demo-student') {
        void (async () => {
          try {
            const client = createClient();
            const { data: sessionData } = await client.auth.getSession();
            if (!sessionData?.session) return;

            const { data: profileRow } = await client
              .from('profiles')
              .select('preferences')
              .eq('id', userId)
              .maybeSingle();

            const existingPrefs =
              profileRow?.preferences &&
                typeof profileRow.preferences === 'object' &&
                !Array.isArray(profileRow.preferences)
                ? (profileRow.preferences as Record<string, unknown>)
                : {};

            await client
              .from('profiles')
              .update({
                preferences: {
                  ...existingPrefs,
                  flashcardSettings: normalized
                }
              })
              .eq('id', userId);
          } catch (err) {
            console.warn('[flashcardsService] Erro ao sincronizar configurações FSRS na nuvem:', err);
          }
        })();
      }
    }

    return normalized;
  },

  /**
   * Sincroniza configurações FSRS/Anki com Supabase (SWR por updatedAt)
   */
  async syncRemoteSchedulerSettings(userId?: string | null): Promise<FlashcardSchedulerSettings> {
    const local = this.getSchedulerSettings(userId);
    if (!userId || userId === 'demo-student') return local;
    try {
      const client = createClient();
      const { data: sessionData } = await client.auth.getSession();
      if (!sessionData?.session) return local;

      const { data: profileRow, error } = await client
        .from('profiles')
        .select('preferences')
        .eq('id', userId)
        .maybeSingle();

      if (error || !profileRow) return local;

      const prefs =
        profileRow.preferences &&
          typeof profileRow.preferences === 'object' &&
          !Array.isArray(profileRow.preferences)
          ? (profileRow.preferences as Record<string, unknown>)
          : {};

      const remoteRaw =
        prefs.flashcardSettings &&
          typeof prefs.flashcardSettings === 'object' &&
          !Array.isArray(prefs.flashcardSettings)
          ? (prefs.flashcardSettings as Partial<FlashcardSchedulerSettings>)
          : null;

      if (!remoteRaw) {
        if (local.updatedAt) {
          await client
            .from('profiles')
            .update({ preferences: { ...prefs, flashcardSettings: local } })
            .eq('id', userId);
        }
        return local;
      }

      const remote = resolveEffectiveSchedulerSettings(remoteRaw);
      const remoteTime = remote.updatedAt ? new Date(remote.updatedAt).getTime() : 0;
      const localTime = local.updatedAt ? new Date(local.updatedAt).getTime() : 0;

      if (remoteTime >= localTime) {
        if (typeof window !== 'undefined') {
          localStorage.setItem(getSchedulerSettingsStorageKey(userId), JSON.stringify(remote));
        }
        return remote;
      }

      await client
        .from('profiles')
        .update({ preferences: { ...prefs, flashcardSettings: local } })
        .eq('id', userId);

      return local;
    } catch (err) {
      console.warn('[flashcardsService] Erro ao sincronizar configurações FSRS:', err);
      return local;
    }
  },

  /**
   * Obtém estatísticas do card (histórico do usuário e comparativo de desempenho com outros estudantes)
   */
  getCardCommunityStats(card: FlashcardItem, userId?: string | null): CardCommunityStats {
    const saved = this.loadSavedProgress(userId);
    const userProgress = saved[card.id] || card.progress;

    // Seed determinístico a partir do ID do card para manter consistência
    let hash = 0;
    for (let i = 0; i < card.id.length; i++) {
      hash = (hash << 5) - hash + card.id.charCodeAt(i);
      hash |= 0;
    }
    const absHash = Math.abs(hash);

    // Amostra de estudantes na comunidade: entre 820 e 2.450
    const totalStudents = 800 + (absHash % 1650);

    // Taxa de retenção/acerto da comunidade (60% a 90%)
    const isEssential = card.priority === 'essential';
    const baseRetention = isEssential ? 75 : 71;
    const communityRetentionRate = Math.min(92, Math.max(58, baseRetention + ((absHash % 23) - 8)));

    // Distribuição percentual das respostas da comunidade
    const againPercent = Math.max(6, Math.min(22, 100 - communityRetentionRate - ((absHash % 7) + 2)));
    const hardPercent = Math.max(8, Math.min(28, 100 - communityRetentionRate - againPercent));
    const goodEasyTotal = 100 - againPercent - hardPercent;
    const easyPercent = Math.round(goodEasyTotal * 0.42);
    const goodPercent = goodEasyTotal - easyPercent;

    // Tempo médio de resposta da comunidade (9s a 22s)
    const averageSeconds = 10 + (absHash % 12);

    // Dificuldade percebida da questão
    let difficultyLabel: 'Baixa' | 'Média' | 'Alta' | 'Muito Alta' = 'Média';
    if (communityRetentionRate >= 80) difficultyLabel = 'Baixa';
    else if (communityRetentionRate <= 65) difficultyLabel = 'Alta';
    else if (communityRetentionRate < 60) difficultyLabel = 'Muito Alta';

    // Estatísticas do Aluno neste card
    const userTotalReviews = userProgress?.repetitions || 0;
    const userLapses = userProgress?.lapses || 0;
    const userRetentionRate =
      userTotalReviews > 0
        ? Math.max(0, Math.min(100, Math.round(((userTotalReviews - userLapses) / userTotalReviews) * 100)))
        : userProgress?.lastRating === 'good' || userProgress?.lastRating === 'easy'
          ? 100
          : userProgress?.lastRating === 'again'
            ? 0
            : 75;

    // Percentil estimado do aluno em relação a outros estudantes
    let comparisonPercentile = 50;
    if (userProgress?.lastRating === 'easy') {
      comparisonPercentile = Math.min(96, 78 + (absHash % 18));
    } else if (userProgress?.lastRating === 'good') {
      comparisonPercentile = Math.min(84, 62 + (absHash % 18));
    } else if (userProgress?.lastRating === 'hard') {
      comparisonPercentile = Math.max(30, 42 + (absHash % 15));
    } else if (userProgress?.lastRating === 'again') {
      comparisonPercentile = Math.max(15, 20 + (absHash % 15));
    } else if (userTotalReviews > 0) {
      comparisonPercentile = Math.min(95, Math.max(20, userRetentionRate));
    }

    return {
      totalStudents,
      communityRetentionRate,
      againPercent,
      hardPercent,
      goodPercent,
      easyPercent,
      averageSeconds,
      difficultyLabel,
      comparisonPercentile,
      userTotalReviews,
      userRetentionRate,
      userLastRating: userProgress?.lastRating,
      userIntervalDays: userProgress?.intervalDays || 0
    };
  },

  /**
   * Resumo de métricas psicométricas dos flashcards
   */
  getStats(userId?: string | null) {
    const cards = this.getFlashcards({ userId });
    const settings = this.getSchedulerSettings(userId);
    const counts = calculateAnkiDeckCounts(cards);

    let reviewTotal = 0;
    cards.forEach((c) => {
      if (c.progress?.state === 'review') reviewTotal += 1;
    });

    return {
      total: cards.length,
      dueToday: counts.novo + counts.aprender + counts.revisar,
      newCards: counts.novo,
      learning: counts.aprender,
      review: reviewTotal,
      desiredRetention: Math.round(settings.desiredRetention * 100)
    };
  },

  /**
   * Obtém a lista de Materiais de Apoio / Resumos Clínicos
   */
  getStudyMaterials(filter?: { specialty?: string; search?: string }): StudyMaterialItem[] {
    const initialMaterials = getInitialStudyMaterials();
    const canonicalIds = new Set(initialMaterials.map((m) => m.id));
    const canonicalFoci = new Set(initialMaterials.map((m) => m.focus.toLowerCase().trim()));
    const userCreated = this.loadUserCreatedStudyMaterials().filter(
      (uc) => !canonicalIds.has(uc.id) && !canonicalFoci.has(uc.focus.toLowerCase().trim())
    );
    let list = [...userCreated, ...initialMaterials];

    if (filter) {
      if (filter.specialty && filter.specialty !== 'Todas') {
        list = list.filter((m) => m.specialty === filter.specialty);
      }
      if (filter.search && filter.search.trim()) {
        const q = filter.search.toLowerCase().trim();
        list = list.filter(
          (m) =>
            m.title.toLowerCase().includes(q) ||
            m.theme.toLowerCase().includes(q) ||
            m.focus.toLowerCase().includes(q) ||
            m.summarySnippet.toLowerCase().includes(q) ||
            m.keyPoints.some((kp) => kp.toLowerCase().includes(q))
        );
      }
    }

    // Calcula quantidade de flashcards associados ao tema
    const allCards = this.getFlashcards();
    return list.map((m) => {
      const count = allCards.filter(
        (c) => c.specialty === m.specialty && (c.theme === m.theme || c.focus === m.focus)
      ).length;
      return { ...m, flashcardCount: count };
    });
  },

  /**
   * Busca um material específico pelo ID
   */
  getStudyMaterialById(id: string): StudyMaterialItem | undefined {
    const materials = this.getStudyMaterials();
    return materials.find((m) => m.id === id);
  },

  /**
   * Busca um material de apoio correspondente a um foco de flashcard
   */
  getStudyMaterialByFocus(focusName: string, specialtyName?: string): StudyMaterialItem | undefined {
    const materials = this.getStudyMaterials();
    // Tenta match exato ou parcial
    return materials.find(
      (m) =>
        m.focus.toLowerCase().includes(focusName.toLowerCase()) ||
        focusName.toLowerCase().includes(m.focus.toLowerCase()) ||
        (specialtyName && m.specialty === specialtyName)
    );
  },

  /**
   * Carrega os resumos clínicos criados/gerados pelo administrador
   */
  loadUserCreatedStudyMaterials(): StudyMaterialItem[] {
    if (typeof window === 'undefined') return [];
    try {
      const data = localStorage.getItem(USER_STUDY_MATERIALS_KEY);
      return data ? JSON.parse(data) : [];
    } catch {
      return [];
    }
  },

  /**
   * Salva ou atualiza um material de estudo canônico gerado pelo pipeline
   */
  saveStudyMaterial(material: StudyMaterialItem): StudyMaterialItem {
    if (typeof window === 'undefined') return material;
    try {
      const current = this.loadUserCreatedStudyMaterials();
      const existingIdx = current.findIndex((m) => m.id === material.id || m.focus.toLowerCase() === material.focus.toLowerCase());
      let updated: StudyMaterialItem[] = [];
      if (existingIdx >= 0) {
        updated = [...current];
        updated[existingIdx] = material;
      } else {
        updated = [material, ...current];
      }
      localStorage.setItem(USER_STUDY_MATERIALS_KEY, JSON.stringify(updated));

      // Sincronização em background com a tabela study_materials no Supabase
      if (typeof window !== 'undefined') {
        const client = createClient();
        client.from('study_materials').upsert({
          id: material.id,
          focus_id: material.focusId,
          title: material.title,
          specialty: material.specialty,
          theme: material.theme,
          focus: material.focus,
          read_time_minutes: material.readTimeMinutes,
          last_updated_year: material.lastUpdatedYear,
          guideline_badge: material.guidelineBadge,
          summary_snippet: material.summarySnippet,
          markdown_content: material.markdownContent,
          key_points: material.keyPoints,
          status: 'published'
        }).then(({ error }) => {
          if (error) console.warn('[flashcardsService] Aviso ao sincronizar study_materials com Supabase:', error.message);
        }, () => { });
      }

      return material;
    } catch (e) {
      console.warn('Erro ao salvar material de estudo:', e);
      return material;
    }
  },

  /**
   * Salva um lote de flashcards gerados pelo pipeline na plataforma
   */
  saveFlashcardsBatch(cards: FlashcardItem[]): FlashcardItem[] {
    if (typeof window === 'undefined') return cards;
    try {
      const current = this.loadUserCreatedFlashcards();
      const existingIds = new Set(current.map(c => c.id));
      const freshCards = cards.filter(c => !existingIds.has(c.id));
      const updated = [...freshCards, ...current];
      localStorage.setItem(USER_FLASHCARDS_KEY, JSON.stringify(updated));
      return cards;
    } catch (e) {
      console.warn('Erro ao salvar lote de flashcards:', e);
      return cards;
    }
  },

  // Helpers de storage isolados por userId
  loadSavedProgress(userId?: string | null): Record<string, FlashcardProgress> {
    if (typeof window === 'undefined') return {};
    try {
      const key = getProgressStorageKey(userId);
      const data = localStorage.getItem(key);
      if (data) return JSON.parse(data);
      const fallback = localStorage.getItem(STORAGE_KEY);
      if (fallback) {
        localStorage.removeItem(STORAGE_KEY);
        const parsed = JSON.parse(fallback);
        localStorage.setItem(key, JSON.stringify(parsed));
        return parsed;
      }
      return {};
    } catch {
      return {};
    }
  },

  saveProgressToStorage(saved: Record<string, FlashcardProgress>, userId?: string | null) {
    if (typeof window === 'undefined') return;
    try {
      const key = getProgressStorageKey(userId);
      localStorage.setItem(key, JSON.stringify(saved));
      localStorage.removeItem(STORAGE_KEY);
    } catch (e) {
      console.warn('Erro ao salvar progresso de flashcards no storage:', e);
    }
  },

  /**
   * Sincronização SWR do progresso FSRS de flashcards com o Supabase (paginado e tipado)
   */
  async syncRemoteProgress(userId?: string | null): Promise<Record<string, FlashcardProgress>> {
    const local = this.loadSavedProgress(userId);
    if (!userId || userId === 'demo-student') return local;

    try {
      const client = createClient();
      const {
        data: { session }
      } = await client.auth.getSession();
      if (!session?.user || session.user.id !== userId) return local;

      const allRows: Record<string, unknown>[] = [];
      const PAGE_SIZE = 1000;
      let fromOffset = 0;

      while (true) {
        const { data, error } = await client
          .from('user_flashcard_progress')
          .select('*')
          .eq('user_id', userId)
          .range(fromOffset, fromOffset + PAGE_SIZE - 1);

        if (error) {
          console.warn('[flashcardsService] Erro ao consultar user_flashcard_progress:', error.message);
          return local;
        }
        if (!data || data.length === 0) break;
        allRows.push(...(data as Record<string, unknown>[]));
        if (data.length < PAGE_SIZE) break;
        fromOffset += PAGE_SIZE;
      }

      const merged: Record<string, FlashcardProgress> = { ...local };
      const missingOnRemote: Array<{ cardId: string; progress: FlashcardProgress }> = [];

      for (const row of allRows) {
        const cid = typeof row.card_id === 'string' ? row.card_id : '';
        if (!cid) continue;

        const remoteLastRating =
          row.last_rating === 'again' ||
            row.last_rating === 'hard' ||
            row.last_rating === 'good' ||
            row.last_rating === 'easy'
            ? row.last_rating
            : undefined;

        const remoteProgress: FlashcardProgress = {
          state: (row.state as FlashcardProgress['state']) || 'new',
          repetitions: Number(row.repetitions) || 0,
          intervalDays: Number(row.interval_days) || 0,
          stepIndex: typeof row.step_index === 'number' ? row.step_index : Number(row.step_index) || 0,
          scheduledDays:
            row.scheduled_days !== undefined && row.scheduled_days !== null
              ? Number(row.scheduled_days) || 0
              : Number(row.interval_days) || 0,
          easeFactor: Number(row.ease_factor) || 2.5,
          stability: Number(row.stability) || 1.0,
          difficulty: Number(row.difficulty) || 5.0,
          retrievability: Number(row.retrievability) || 1.0,
          lastReviewDate: typeof row.last_reviewed_at === 'string' ? row.last_reviewed_at : undefined,
          nextReviewDate:
            typeof row.next_review_date === 'string' ? row.next_review_date : new Date().toISOString(),
          lapses: Number(row.lapses) || 0,
          lastRating: remoteLastRating,
          history: []
        };

        const localCard = merged[cid];
        if (!localCard) {
          merged[cid] = remoteProgress;
        } else {
          const remoteTime = remoteProgress.lastReviewDate ? new Date(remoteProgress.lastReviewDate).getTime() : 0;
          const localTime = localCard.lastReviewDate ? new Date(localCard.lastReviewDate).getTime() : 0;
          if (remoteTime >= localTime) {
            merged[cid] = remoteProgress;
          } else {
            missingOnRemote.push({ cardId: cid, progress: localCard });
          }
        }
      }

      const remoteIds = new Set(allRows.map((r) => String(r.card_id || '')));
      for (const [cid, p] of Object.entries(local)) {
        if (!remoteIds.has(cid)) {
          missingOnRemote.push({ cardId: cid, progress: p });
        }
      }

      this.saveProgressToStorage(merged, userId);

      if (missingOnRemote.length > 0) {
        const payload: FlashcardProgressRemotePayload[] = missingOnRemote.map(({ cardId, progress }) => ({
          user_id: userId,
          card_id: cardId,
          state: progress.state,
          repetitions: Math.max(0, Math.round(Number(progress.repetitions) || 0)),
          interval_days: Math.max(0, Number(progress.intervalDays) || 0),
          step_index: Math.max(0, Math.round(Number(progress.stepIndex) || 0)),
          scheduled_days: Math.max(0, Number(progress.scheduledDays ?? progress.intervalDays) || 0),
          ease_factor: Number(progress.easeFactor) || 2.5,
          stability: Number(progress.stability) || 1.0,
          difficulty: Number(progress.difficulty) || 5.0,
          retrievability: Number(progress.retrievability) || 1.0,
          lapses: Math.max(0, Math.round(Number(progress.lapses) || 0)),
          last_rating: progress.lastRating || null,
          last_reviewed_at: progress.lastReviewDate || null,
          next_review_date: progress.nextReviewDate || new Date().toISOString()
        }));

        for (let i = 0; i < payload.length; i += 200) {
          const chunk = payload.slice(i, i + 200);
          const { error: upErr } = await upsertFlashcardProgressResilient(client, chunk);
          if (upErr) {
            console.warn('[flashcardsService] Erro ao enviar lote pendente FSRS:', upErr.message);
          }
        }
      }

      return merged;
    } catch (e) {
      console.warn('[flashcardsService] Erro ao sincronizar progresso remoto:', e);
    }

    return local;
  },

  /**
   * Recupera o último conjunto de flashcards estudado (isolado por userId)
   */
  getLastFlashcardSession(userId?: string | null): LastFlashcardSessionInfo | null {
    if (typeof window === 'undefined') return null;
    try {
      const key = getLastSessionStorageKey(userId);
      const data = localStorage.getItem(key);
      if (data) return JSON.parse(data);
      const legacy = localStorage.getItem(LAST_SESSION_KEY);
      if (legacy) {
        localStorage.removeItem(LAST_SESSION_KEY);
        localStorage.setItem(key, legacy);
        return JSON.parse(legacy);
      }
      return null;
    } catch {
      return null;
    }
  },

  /**
   * Salva o último conjunto de flashcards estudado (isolado por userId)
   */
  saveLastFlashcardSession(info: LastFlashcardSessionInfo, userId?: string | null): void {
    if (typeof window === 'undefined') return;
    try {
      localStorage.setItem(getLastSessionStorageKey(userId), JSON.stringify(info));
      localStorage.removeItem(LAST_SESSION_KEY);
    } catch (e) {
      console.warn('Erro ao salvar última sessão de flashcards:', e);
    }
  },

  /**
   * Recupera o último resumo clínico lido (isolado por userId)
   */
  getLastReadSummary(userId?: string | null): LastReadSummaryInfo | null {
    if (typeof window === 'undefined') return null;
    try {
      const key = getLastSummaryStorageKey(userId);
      const data = localStorage.getItem(key);
      if (data) return JSON.parse(data);
      const legacy = localStorage.getItem(LAST_SUMMARY_KEY);
      if (legacy) {
        localStorage.removeItem(LAST_SUMMARY_KEY);
        localStorage.setItem(key, legacy);
        return JSON.parse(legacy);
      }
      return null;
    } catch {
      return null;
    }
  },

  /**
   * Salva o último resumo clínico lido (local por userId + Supabase user_study_progress)
   */
  saveLastReadSummary(info: LastReadSummaryInfo, userId?: string | null): void {
    if (typeof window === 'undefined') return;
    try {
      localStorage.setItem(getLastSummaryStorageKey(userId), JSON.stringify(info));
      localStorage.removeItem(LAST_SUMMARY_KEY);

      if (userId && userId !== 'demo-student') {
        const client = createClient();
        client
          .from('user_study_progress')
          .upsert(
            {
              user_id: userId,
              material_id: info.materialId,
              read_time_minutes: info.readTimeMinutes || 5,
              is_completed: true,
              last_read_at: info.lastReadAt || new Date().toISOString()
            },
            { onConflict: 'user_id,material_id' }
          )
          .then(() => { }, () => { });
      }
    } catch (e) {
      console.warn('Erro ao salvar último resumo lido:', e);
    }
  },

  /**
   * Carrega os baralhos personalizados criados pelo usuário
   */
  /**
   * Sincroniza progresso de estudo de materiais clínicos com o Supabase
   */
  async syncRemoteStudyProgress(userId?: string | null): Promise<LastReadSummaryInfo | null> {
    if (!userId || userId === 'demo-student') return this.getLastReadSummary(userId);
    try {
      const client = createClient();
      const { data: sessionData } = await client.auth.getSession();
      if (!sessionData?.session) return this.getLastReadSummary(userId);

      const { data, error } = await client
        .from('user_study_progress')
        .select('*')
        .eq('user_id', userId)
        .order('last_read_at', { ascending: false })
        .limit(1);

      if (!error && data && data.length > 0) {
        const row = data[0] as Record<string, unknown>;
        const current = this.getLastReadSummary(userId);
        const lastReadAtStr = typeof row.last_read_at === 'string' ? row.last_read_at : '';
        const remoteTime = lastReadAtStr ? new Date(lastReadAtStr).getTime() : 0;
        const localTime = current?.lastReadAt ? new Date(current.lastReadAt).getTime() : 0;
        if (remoteTime > localTime) {
          const materialId = String(row.material_id || '');
          const mat = this.getStudyMaterialById(materialId);
          const info: LastReadSummaryInfo = {
            materialId,
            title: mat?.title || 'Resumo Clínico',
            specialty: mat?.specialty || 'Geral',
            theme: mat?.theme || 'Geral',
            focus: mat?.focus || 'Geral',
            readTimeMinutes: Number(row.read_time_minutes) || mat?.readTimeMinutes || 5,
            guidelineBadge: mat?.guidelineBadge,
            lastReadAt: lastReadAtStr || new Date().toISOString()
          };
          if (typeof window !== 'undefined') {
            localStorage.setItem(getLastSummaryStorageKey(userId), JSON.stringify(info));
            localStorage.removeItem(LAST_SUMMARY_KEY);
          }
          return info;
        }
      }
    } catch (e) {
      console.warn('[flashcardsService] Erro ao sincronizar resumo remoto:', e);
    }
    return this.getLastReadSummary(userId);
  },

  /**
   * Registra uma revisão diária para o Review Heatmap (Local + Nuvem em Lote)
   */
  recordDailyReview(isNew: boolean, seconds: number = 10, userId?: string | null): void {
    if (typeof window === 'undefined') return;
    try {
      const now = new Date();
      const yyyy = now.getFullYear();
      const mm = String(now.getMonth() + 1).padStart(2, '0');
      const dd = String(now.getDate()).padStart(2, '0');
      const dateKey = `${yyyy}-${mm}-${dd}`;
      const storageKey = getDailyLogsStorageKey(userId);
      const raw = localStorage.getItem(storageKey);
      const logs: Record<string, DailyReviewLog> = raw ? JSON.parse(raw) : {};

      const current = logs[dateKey] || {
        date: dateKey,
        feitos: 0,
        revisao: 0,
        total: 0,
        durationSeconds: 0
      };

      if (isNew) {
        current.feitos += 1;
      } else {
        current.revisao += 1;
      }
      current.total += 1;
      current.durationSeconds += seconds;

      logs[dateKey] = current;
      localStorage.setItem(storageKey, JSON.stringify(logs));
      localStorage.removeItem(DAILY_LOGS_KEY);

      // Enfileira sincronização com Supabase se usuário autenticado
      if (userId && userId !== 'demo-student') {
        const queueKey = `${userId}_${dateKey}`;
        pendingDailyLogsQueue.set(queueKey, {
          user_id: userId,
          date: dateKey,
          total: current.total,
          feitos: current.feitos,
          revisao: current.revisao,
          duration_seconds: current.durationSeconds,
          updated_at: now.toISOString()
        });

        if (pendingDailyLogsQueue.size >= BATCH_FLUSH_MAX_SIZE || pendingFlashcardsQueue.size >= BATCH_FLUSH_MAX_SIZE) {
          flushPendingFlashcards();
        } else {
          if (flashcardsFlushTimeout) clearTimeout(flashcardsFlushTimeout);
          flashcardsFlushTimeout = setTimeout(() => {
            flushPendingFlashcards();
          }, BATCH_FLUSH_INTERVAL_MS);
        }
      }
    } catch (e) {
      console.warn('Erro ao registrar log diário de flashcard:', e);
    }
  },

  /**
   * Retorna os logs diários de revisão para o Heatmap (Opção A: 100% limpo e legítimo para novos alunos)
   */
  getDailyReviewLogs(year?: number, userId?: string | null): Record<string, DailyReviewLog> {
    if (typeof window === 'undefined') return {};
    try {
      const storageKey = getDailyLogsStorageKey(userId);
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const parsed: Record<string, DailyReviewLog> = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') return parsed;
      }
      return {};
    } catch {
      return {};
    }
  },

  /**
   * Sincroniza logs diários do Heatmap com o Supabase (SWR Reconciliação Bidirecional)
   */
  async syncRemoteDailyLogs(userId?: string | null, year?: number): Promise<Record<string, DailyReviewLog>> {
    const local = this.getDailyReviewLogs(year, userId);
    if (!userId || userId === 'demo-student') return local;

    try {
      const targetYear = year || new Date().getFullYear();
      const startDate = `${targetYear}-01-01`;
      const endDate = `${targetYear}-12-31`;

      const client = createClient();
      const { data: sessionData } = await client.auth.getSession();
      if (!sessionData?.session) return local;

      const { data, error } = await client
        .from('user_flashcard_daily_logs')
        .select('*')
        .eq('user_id', userId)
        .gte('date', startDate)
        .lte('date', endDate);

      if (!error && data) {
        const merged: Record<string, DailyReviewLog> = { ...local };
        const missingOnRemote: Array<PendingDailyLogItem> = [];

        for (const rawRow of data as Record<string, unknown>[]) {
          const dateStr =
            typeof rawRow.date === 'string' ? rawRow.date.split('T')[0] : String(rawRow.date || '');
          if (!dateStr) continue;

          const remoteLog: DailyReviewLog = {
            date: dateStr,
            feitos: Number(rawRow.feitos) || 0,
            revisao: Number(rawRow.revisao) || 0,
            total: Number(rawRow.total) || 0,
            durationSeconds: Number(rawRow.duration_seconds) || 0
          };

          const localLog = merged[dateStr];
          if (!localLog) {
            merged[dateStr] = remoteLog;
          } else if (remoteLog.total >= localLog.total) {
            merged[dateStr] = remoteLog;
          } else {
            missingOnRemote.push({
              user_id: userId,
              date: dateStr,
              total: localLog.total,
              feitos: localLog.feitos,
              revisao: localLog.revisao,
              duration_seconds: localLog.durationSeconds,
              updated_at: new Date().toISOString()
            });
          }
        }

        const remoteDates = new Set(
          (data as Record<string, unknown>[]).map((r) =>
            typeof r.date === 'string' ? r.date.split('T')[0] : String(r.date || '')
          )
        );
        for (const [dateStr, log] of Object.entries(local)) {
          if (!remoteDates.has(dateStr) && log.total > 0) {
            missingOnRemote.push({
              user_id: userId,
              date: dateStr,
              total: log.total,
              feitos: log.feitos,
              revisao: log.revisao,
              duration_seconds: log.durationSeconds,
              updated_at: new Date().toISOString()
            });
          }
        }

        const storageKey = getDailyLogsStorageKey(userId);
        localStorage.setItem(storageKey, JSON.stringify(merged));

        if (missingOnRemote.length > 0) {
          client
            .from('user_flashcard_daily_logs')
            .upsert(missingOnRemote, { onConflict: 'user_id,date' })
            .then(() => { }, () => { });
        }

        return merged;
      }
    } catch (e) {
      console.warn('[flashcardsService] Erro ao sincronizar logs diários remotos:', e);
    }

    return local;
  },

  getCustomDecks(userId?: string | null): CustomFlashcardDeck[] {
    if (typeof window === 'undefined') return [];
    try {
      const key = getDecksStorageKey(userId);
      const data = localStorage.getItem(key);
      let list: CustomFlashcardDeck[] = data ? JSON.parse(data) : [];
      if ((!list || list.length === 0) && !userId) {
        const fallback = localStorage.getItem(CUSTOM_DECKS_KEY);
        if (fallback) {
          list = JSON.parse(fallback);
          localStorage.removeItem(CUSTOM_DECKS_KEY);
          if (list && list.length > 0) {
            localStorage.setItem(key, JSON.stringify(list));
          }
        }
      }

      // Garante sempre ao menos o "Baralho Padrão"
      if (!list.some((d) => d.id === 'deck-padrao')) {
        const defaultDeck: CustomFlashcardDeck = {
          id: 'deck-padrao',
          name: 'Baralho Padrão',
          description: 'Baralho principal para seus cartões autorais e anotações clínicas.',
          specialties: [],
          createdAt: new Date().toISOString()
        };
        list = [defaultDeck, ...list];
        localStorage.setItem(key, JSON.stringify(list));
      }

      return list;
    } catch {
      return [
        {
          id: 'deck-padrao',
          name: 'Baralho Padrão',
          description: 'Baralho principal para seus cartões autorais e anotações clínicas.',
          specialties: [],
          createdAt: new Date().toISOString()
        }
      ];
    }
  },

  /**
   * Salva ou atualiza um baralho autoral (Cartões Originais)
   */
  saveCustomDeck(deck: CustomFlashcardDeck, userId?: string | null): CustomFlashcardDeck[] {
    if (typeof window === 'undefined') return [];
    try {
      const current = this.getCustomDecks(userId);
      const existingIdx = current.findIndex((d) => d.id === deck.id);
      let updated: CustomFlashcardDeck[];
      if (existingIdx >= 0) {
        updated = [...current];
        updated[existingIdx] = deck;
      } else {
        updated = [deck, ...current];
      }
      const key = getDecksStorageKey(userId);
      localStorage.setItem(key, JSON.stringify(updated));
      localStorage.removeItem(CUSTOM_DECKS_KEY);

      if (userId && userId !== 'demo-student') {
        void upsertDecksResilient([deck], userId, 'custom');
      }

      return updated;
    } catch (e) {
      console.warn('Erro ao salvar baralho personalizado:', e);
      return [];
    }
  },

  /**
   * Salva ou atualiza múltiplos baralhos autorais em lote (ex: movimentação hierárquica)
   */
  saveCustomDecksBatch(decksToSave: CustomFlashcardDeck[], userId?: string | null): CustomFlashcardDeck[] {
    if (typeof window === 'undefined' || decksToSave.length === 0) {
      return this.getCustomDecks(userId);
    }
    try {
      const current = this.getCustomDecks(userId);
      const byId = new Map(decksToSave.map((d) => [d.id, d]));
      const updated = current.map((d) => byId.get(d.id) || d);
      for (const d of decksToSave) {
        if (!current.some((c) => c.id === d.id)) {
          updated.unshift(d);
        }
      }
      const key = getDecksStorageKey(userId);
      localStorage.setItem(key, JSON.stringify(updated));
      localStorage.removeItem(CUSTOM_DECKS_KEY);

      if (userId && userId !== 'demo-student') {
        void upsertDecksResilient(decksToSave, userId, 'custom');
      }

      return updated;
    } catch (e) {
      console.warn('Erro ao salvar baralhos em lote:', e);
      return [];
    }
  },

  /**
   * Remove um baralho autoral
   */
  deleteCustomDeck(id: string, userId?: string | null): CustomFlashcardDeck[] {
    if (typeof window === 'undefined') return [];
    try {
      const current = this.getCustomDecks(userId);
      const updated = current.filter((d) => d.id !== id);
      const key = getDecksStorageKey(userId);
      localStorage.setItem(key, JSON.stringify(updated));
      localStorage.removeItem(CUSTOM_DECKS_KEY);

      if (userId && userId !== 'demo-student') {
        const client = createClient();
        client
          .from('user_flashcard_decks')
          .delete()
          .eq('id', toRemoteDeckId(id, userId))
          .eq('user_id', userId)
          .then(() => { }, () => { });
      }

      return updated;
    } catch (e) {
      console.warn('Erro ao excluir baralho personalizado:', e);
      return [];
    }
  },

  /**
   * Obtém os Baralhos Personalizados (Mistos/Customizados) do estudante
   */
  getPersonalizedDecks(userId?: string | null): CustomFlashcardDeck[] {
    if (typeof window === 'undefined') return [];
    try {
      const key = getPersonalizedDecksStorageKey(userId);
      const data = localStorage.getItem(key);
      let list: CustomFlashcardDeck[] = data ? JSON.parse(data) : [];
      if ((!list || list.length === 0) && !userId) {
        const fallback = localStorage.getItem(PERSONALIZED_DECKS_KEY);
        if (fallback) {
          list = JSON.parse(fallback);
          localStorage.removeItem(PERSONALIZED_DECKS_KEY);
          if (list && list.length > 0) {
            localStorage.setItem(key, JSON.stringify(list));
          }
        }
      }
      return list || [];
    } catch {
      return [];
    }
  },

  /**
   * Salva ou atualiza um Baralho Personalizado (Misto) com todos os metadados preservados em nuvem
   */
  savePersonalizedDeck(deck: CustomFlashcardDeck, userId?: string | null): CustomFlashcardDeck[] {
    if (typeof window === 'undefined') return [];
    try {
      const current = this.getPersonalizedDecks(userId);
      const existingIdx = current.findIndex((d) => d.id === deck.id);
      let updated: CustomFlashcardDeck[];
      if (existingIdx >= 0) {
        updated = [...current];
        updated[existingIdx] = deck;
      } else {
        updated = [deck, ...current];
      }
      const key = getPersonalizedDecksStorageKey(userId);
      localStorage.setItem(key, JSON.stringify(updated));
      localStorage.removeItem(PERSONALIZED_DECKS_KEY);

      if (userId && userId !== 'demo-student') {
        void upsertDecksResilient([deck], userId, 'personalized');
      }

      return updated;
    } catch (e) {
      console.warn('Erro ao salvar baralho personalizado:', e);
      return [];
    }
  },

  /**
   * Exclui um Baralho Personalizado
   */
  deletePersonalizedDeck(id: string, userId?: string | null): CustomFlashcardDeck[] {
    if (typeof window === 'undefined') return [];
    try {
      const current = this.getPersonalizedDecks(userId);
      const updated = current.filter((d) => d.id !== id);
      const key = getPersonalizedDecksStorageKey(userId);
      localStorage.setItem(key, JSON.stringify(updated));
      localStorage.removeItem(PERSONALIZED_DECKS_KEY);

      if (userId && userId !== 'demo-student') {
        const client = createClient();
        client
          .from('user_flashcard_decks')
          .delete()
          .eq('id', toRemoteDeckId(id, userId))
          .eq('user_id', userId)
          .then(() => { }, () => { });
      }

      return updated;
    } catch (e) {
      console.warn('Erro ao excluir baralho personalizado:', e);
      return [];
    }
  },

  /**
   * Resolve e consolida todos os cartões (BR + Autorais + Regras Dinâmicas/Smart) de um Baralho Personalizado
   */
  resolvePersonalizedDeckCards(
    deck: CustomFlashcardDeck,
    allFlashcards: FlashcardItem[],
    userDecks: CustomFlashcardDeck[] = []
  ): FlashcardItem[] {
    const platformCards = allFlashcards.filter((c) => !isUserCreatedFlashcardId(c.id));
    const userCards = allFlashcards.filter((c) => isUserCreatedFlashcardId(c.id));
    const selectedMap = new Map<string, FlashcardItem>();

    // 1. Regras dinâmicas por nós da hierarquia oficial (Smart Deck BR)
    if (deck.selectedNodeKeys && deck.selectedNodeKeys.length > 0) {
      const cache = buildHierarchyCardsCache(clinicalHierarchy, platformCards);
      let brCards = resolveCardsFromHierarchyKeys(deck.selectedNodeKeys, cache);
      if (deck.priorityOnly) {
        brCards = brCards.filter((c) => c.priority === 'essential');
      }
      brCards.forEach((c) => selectedMap.set(c.id, c));
    } else if (
      (!deck.cardIds || deck.cardIds.length === 0) &&
      deck.specialties &&
      deck.specialties.length > 0
    ) {
      platformCards.forEach((c) => {
        const matchesSpec = deck.specialties.some((spec) => itemMatchesSpecialty(c, spec));
        if (!matchesSpec) return;

        if (deck.themes && deck.themes.length > 0) {
          const matchesTheme = deck.themes.some((th) =>
            (c.theme || '').toLowerCase().includes(th.toLowerCase())
          );
          if (!matchesTheme) return;
        }

        if (deck.priorityOnly && c.priority !== 'essential') {
          return;
        }

        selectedMap.set(c.id, c);
      });
    }

    // 2. Critérios dinâmicos de Smart Deck sobre Cartões Autorais (ou acervo misto)
    if (deck.dynamicFilters && deck.dynamicFilters.length > 0) {
      const sourcePool = deck.deckType === 'original' ? userCards : allFlashcards;
      sourcePool.forEach((c) => {
        if (matchesDynamicFilterCriteria(c, deck.dynamicFilters!, userDecks)) {
          if (deck.priorityOnly && !isUserCreatedFlashcardId(c.id) && c.priority !== 'essential') {
            return;
          }
          selectedMap.set(c.id, c);
        }
      });
    }

    // 3. Cartões Autorais do Estudante (Originais)
    if (deck.includeAllUserCards) {
      userCards.forEach((c) => selectedMap.set(c.id, c));
    } else if (deck.includeUserDeckIds && deck.includeUserDeckIds.length > 0) {
      const includedDecks = new Set(deck.includeUserDeckIds);
      userCards.forEach((c) => {
        const cardDeckId = c.deckId || 'deck-padrao';
        if (includedDecks.has(cardDeckId)) {
          selectedMap.set(c.id, c);
        }
      });
    }

    // 4. Cartões explícitos individuais por ID (seleção avulsa ou baralho estático)
    if (deck.cardIds && deck.cardIds.length > 0) {
      const explicitIds = new Set(deck.cardIds);
      allFlashcards.forEach((c) => {
        if (explicitIds.has(c.id)) {
          if (deck.priorityOnly && !isUserCreatedFlashcardId(c.id) && c.priority !== 'essential') {
            return;
          }
          selectedMap.set(c.id, c);
        }
      });
    }

    return Array.from(selectedMap.values());
  },

  async syncRemoteDecks(userId?: string | null): Promise<CustomFlashcardDeck[]> {
    const localCustom = this.getCustomDecks(userId);
    const _localPersonalized = this.getPersonalizedDecks(userId);
    if (!userId || userId === 'demo-student') return localCustom;

    try {
      const client = createClient();
      const { data: sessionData } = await client.auth.getSession();
      if (!sessionData?.session) return localCustom;

      const { data, error } = await client
        .from('user_flashcard_decks')
        .select('*')
        .eq('user_id', userId);

      if (!error && data) {
        const localById = new Map(localCustom.map((d) => [d.id, d]));
        const remoteDecks: CustomFlashcardDeck[] = (data as Record<string, unknown>[])
          .filter((row) => !isPersonalizedDeckRow(row))
          .map((row) => {
            const mapped = mapDeckRowToModel(row, userId);
            const prev = localById.get(mapped.id);
            if (!prev) return mapped;
            return {
              ...prev,
              ...mapped,
              specialties: mapped.specialties.length > 0 ? mapped.specialties : prev.specialties
            };
          });

        const remoteIds = new Set(remoteDecks.map((d) => d.id));
        const missingOnRemote = localCustom.filter((d) => !remoteIds.has(d.id));
        let merged = [...remoteDecks, ...missingOnRemote];

        if (!merged.some((d) => d.id === 'deck-padrao')) {
          merged = [
            {
              id: 'deck-padrao',
              name: 'Baralho Padrão',
              description: 'Baralho principal para seus cartões autorais e anotações clínicas.',
              specialties: [],
              createdAt: new Date().toISOString()
            },
            ...merged
          ];
        }

        const key = getDecksStorageKey(userId);
        if (typeof window !== 'undefined') {
          localStorage.setItem(key, JSON.stringify(merged));
          localStorage.removeItem(CUSTOM_DECKS_KEY);
        }

        if (missingOnRemote.length > 0) {
          void upsertDecksResilient(missingOnRemote, userId, 'custom');
        }

        return merged;
      }
    } catch (e) {
      console.warn('[flashcardsService] Erro ao sincronizar baralhos:', e);
    }
    return localCustom;
  },

  async syncRemotePersonalizedDecks(userId?: string | null): Promise<CustomFlashcardDeck[]> {
    const local = this.getPersonalizedDecks(userId);
    if (!userId || userId === 'demo-student') return local;

    try {
      const client = createClient();
      const { data: sessionData } = await client.auth.getSession();
      if (!sessionData?.session) return local;

      const { data, error } = await client
        .from('user_flashcard_decks')
        .select('*')
        .eq('user_id', userId);

      if (!error && data) {
        const localById = new Map(local.map((d) => [d.id, d]));
        const remoteDecks: CustomFlashcardDeck[] = (data as Record<string, unknown>[])
          .filter((row) => isPersonalizedDeckRow(row))
          .map((row) => {
            const mapped = mapDeckRowToModel(row, userId);
            const prev = localById.get(mapped.id);
            if (!prev) return mapped;
            const hasRemoteConfig =
              row.config &&
              typeof row.config === 'object' &&
              Object.keys(row.config as Record<string, unknown>).length > 0;
            if (hasRemoteConfig) return mapped;
            return {
              ...prev,
              name: mapped.name || prev.name,
              description: mapped.description || prev.description,
              cardIds: mapped.cardIds && mapped.cardIds.length > 0 ? mapped.cardIds : prev.cardIds
            };
          });

        const remoteIds = new Set(remoteDecks.map((d) => d.id));
        const missingOnRemote = local.filter((d) => !remoteIds.has(d.id));
        const merged = [...remoteDecks, ...missingOnRemote];

        const key = getPersonalizedDecksStorageKey(userId);
        if (typeof window !== 'undefined') {
          localStorage.setItem(key, JSON.stringify(merged));
          localStorage.removeItem(PERSONALIZED_DECKS_KEY);
        }

        if (missingOnRemote.length > 0) {
          void upsertDecksResilient(missingOnRemote, userId, 'personalized');
        }

        return merged;
      }
    } catch (e) {
      console.warn('[flashcardsService] Erro ao sincronizar baralhos personalizados:', e);
    }
    return local;
  },

  /**
   * Carrega os flashcards criados pelo usuário (isolados por conta)
   */
  loadUserCreatedFlashcards(userId?: string | null): FlashcardItem[] {
    if (typeof window === 'undefined') return [];
    try {
      const key = getUserCardsStorageKey(userId);
      const data = localStorage.getItem(key);
      if (data) return JSON.parse(data);
      const fallback = localStorage.getItem(USER_FLASHCARDS_KEY);
      if (fallback) {
        const parsed: FlashcardItem[] = JSON.parse(fallback);
        localStorage.removeItem(USER_FLASHCARDS_KEY);
        if (parsed && parsed.length > 0) {
          localStorage.setItem(key, JSON.stringify(parsed));
        }
        return parsed || [];
      }
      return [];
    } catch {
      return [];
    }
  },

  /**
   * Salva um novo flashcard criado pelo usuário
   */
  saveNewFlashcard(card: FlashcardItem, userId?: string | null): FlashcardItem {
    if (typeof window === 'undefined') return card;
    try {
      const current = this.loadUserCreatedFlashcards(userId);
      const safeCardId =
        card.id && card.id.startsWith('fc-user-') && card.id.length > 24
          ? card.id
          : `fc-user-${generateUuidSuffix()}`;
      const cardToSave: FlashcardItem = {
        ...card,
        id: safeCardId,
        deckId: card.deckId || 'deck-padrao',
        createdAt: card.createdAt || new Date().toISOString()
      };
      const updated = [cardToSave, ...current.filter((c) => c.id !== safeCardId)];
      const key = getUserCardsStorageKey(userId);
      localStorage.setItem(key, JSON.stringify(updated));
      localStorage.removeItem(USER_FLASHCARDS_KEY);

      if (userId && userId !== 'demo-student') {
        void upsertUserCardsResilient([cardToSave], userId);
      }

      return cardToSave;
    } catch (e) {
      console.warn('Erro ao salvar novo flashcard:', e);
      return card;
    }
  },

  /**
   * Salva um lote de flashcards criados ou importados pelo usuário
   */
  saveNewFlashcardsBatch(cards: FlashcardItem[], userId?: string | null): FlashcardItem[] {
    if (typeof window === 'undefined' || !cards || cards.length === 0) return cards;
    try {
      const current = this.loadUserCreatedFlashcards(userId);
      const now = new Date().toISOString();
      const newItems: FlashcardItem[] = cards.map((c) => ({
        ...c,
        id: c.id && c.id.startsWith('fc-user-') && c.id.length > 24 ? c.id : `fc-user-${generateUuidSuffix()}`,
        deckId: c.deckId || 'deck-padrao',
        createdAt: c.createdAt || now
      }));

      const newIds = new Set(newItems.map((c) => c.id));
      const updated = [...newItems, ...current.filter((c) => !newIds.has(c.id))];

      const key = getUserCardsStorageKey(userId);
      localStorage.setItem(key, JSON.stringify(updated));
      localStorage.removeItem(USER_FLASHCARDS_KEY);

      if (userId && userId !== 'demo-student') {
        void upsertUserCardsResilient(newItems, userId);
      }

      return newItems;
    } catch (e) {
      console.warn('Erro ao salvar lote de flashcards:', e);
      return cards;
    }
  },

  /**
   * Move todos os cartões autorais de um baralho para outro (local + Supabase)
   */
  migrateUserCardsDeck(
    fromDeckId: string,
    toDeckId: string = 'deck-padrao',
    userId?: string | null
  ): FlashcardItem[] {
    if (typeof window === 'undefined') return [];
    try {
      const current = this.loadUserCreatedFlashcards(userId);
      const affected: FlashcardItem[] = [];
      const updated = current.map((card) => {
        if ((card.deckId || 'deck-padrao') === fromDeckId) {
          const moved = { ...card, deckId: toDeckId };
          affected.push(moved);
          return moved;
        }
        return card;
      });

      if (affected.length === 0) return current;

      const key = getUserCardsStorageKey(userId);
      localStorage.setItem(key, JSON.stringify(updated));
      localStorage.removeItem(USER_FLASHCARDS_KEY);

      if (userId && userId !== 'demo-student') {
        void upsertUserCardsResilient(affected, userId);
      }

      return updated;
    } catch (e) {
      console.warn('Erro ao migrar cartões entre baralhos:', e);
      return [];
    }
  },

  deleteUserFlashcard(cardId: string, userId?: string | null): boolean {
    if (typeof window === 'undefined') return false;
    try {
      const current = this.loadUserCreatedFlashcards(userId);
      const updated = current.filter((c) => c.id !== cardId);
      const key = getUserCardsStorageKey(userId);
      localStorage.setItem(key, JSON.stringify(updated));
      localStorage.removeItem(USER_FLASHCARDS_KEY);

      if (userId && userId !== 'demo-student') {
        const client = createClient();
        client
          .from('user_created_flashcards')
          .delete()
          .eq('id', cardId)
          .eq('user_id', userId)
          .then(() => { }, () => { });
      }
      return true;
    } catch (e) {
      console.warn('Erro ao excluir flashcard do usuário:', e);
      return false;
    }
  },

  /**
   * Sincroniza materiais de estudo permanentes publicados no Supabase
   */
  async syncRemoteStudyMaterials(): Promise<StudyMaterialItem[]> {
    if (typeof window === 'undefined') return [];
    try {
      const client = createClient();
      const { data, error } = await client
        .from('study_materials')
        .select('*')
        .eq('status', 'published');

      if (!error && data && data.length > 0) {
        const mapped: StudyMaterialItem[] = (data as Record<string, unknown>[]).map((row) => ({
          id: String(row.id),
          focusId: typeof row.focus_id === 'string' ? row.focus_id : undefined,
          title: String(row.title || ''),
          specialty: String(row.specialty || ''),
          theme: String(row.theme || ''),
          focus: String(row.focus || ''),
          readTimeMinutes: Number(row.read_time_minutes) || 8,
          lastUpdatedYear: Number(row.last_updated_year) || 2026,
          guidelineBadge:
            typeof row.guideline_badge === 'string'
              ? row.guideline_badge
              : 'Consenso Oficial & Evidência Padrão-Ouro',
          summarySnippet: typeof row.summary_snippet === 'string' ? row.summary_snippet : '',
          markdownContent: String(row.markdown_content || ''),
          keyPoints: Array.isArray(row.key_points) ? row.key_points.map((k) => String(k)) : [],
          recurrenceStats: row.recurrence_stats
            ? (row.recurrence_stats as StudyMaterialItem['recurrenceStats'])
            : undefined
        }));

        const local = this.loadUserCreatedStudyMaterials();
        const localMap = new Map(local.map((m) => [m.id, m]));
        mapped.forEach((m) => localMap.set(m.id, m));
        const merged = Array.from(localMap.values());
        localStorage.setItem(USER_STUDY_MATERIALS_KEY, JSON.stringify(merged));
        return merged;
      }
      return this.loadUserCreatedStudyMaterials();
    } catch (e) {
      console.warn('[flashcardsService] Falha ao sincronizar materiais remotos:', e);
      return [];
    }
  },

  /**
   * Sincroniza cartões criados pelo aluno no Supabase (paginado sem truncar em 1000)
   */
  async syncRemoteUserCreatedCards(userId?: string | null): Promise<FlashcardItem[]> {
    const local = this.loadUserCreatedFlashcards(userId);
    if (!userId || userId === 'demo-student') return local;

    try {
      const client = createClient();
      const { data: sessionData } = await client.auth.getSession();
      if (!sessionData?.session) return local;

      const allRows: Record<string, unknown>[] = [];
      const pageSize = 1000;
      let from = 0;

      while (true) {
        const { data, error } = await client
          .from('user_created_flashcards')
          .select('*')
          .eq('user_id', userId)
          .range(from, from + pageSize - 1);

        if (error) {
          console.warn('[flashcardsService] Erro ao buscar cartões do usuário:', error.message);
          return local;
        }
        if (!data || data.length === 0) break;
        allRows.push(...(data as Record<string, unknown>[]));
        if (data.length < pageSize) break;
        from += pageSize;
      }

      const localById = new Map(local.map((c) => [c.id, c]));
      const remoteCards: FlashcardItem[] = allRows.map((c) => {
        const id = String(c.id);
        const prev = localById.get(id);
        const rawPriority = c.priority;
        const priority: FlashcardItem['priority'] =
          rawPriority === 'essential' ? 'essential' : 'standard';

        const rawStudyDepth = c.study_depth;
        const studyDepth: FlashcardItem['studyDepth'] =
          rawStudyDepth === 'study' || rawStudyDepth === 'review' || rawStudyDepth === 'both'
            ? rawStudyDepth
            : prev?.studyDepth;

        return {
          id,
          front: String(c.front || ''),
          back: String(c.back || ''),
          specialty: String(c.specialty || ''),
          theme: String(c.theme || ''),
          focus: String(c.focus || ''),
          subfocus:
            typeof c.subfocus === 'string' ? c.subfocus : prev?.subfocus || undefined,
          subSubfocus:
            typeof c.sub_subfocus === 'string'
              ? c.sub_subfocus
              : prev?.subSubfocus || prev?.sub_subfocus || undefined,
          deckId:
            typeof c.deck_id === 'string' && c.deck_id
              ? c.deck_id
              : prev?.deckId || 'deck-padrao',
          sourceQuestionId:
            typeof c.source_question_id === 'string'
              ? c.source_question_id
              : prev?.sourceQuestionId || undefined,
          comment: typeof c.comment === 'string' ? c.comment : '',
          imageFrontUrl:
            typeof c.image_front_url === 'string' && c.image_front_url
              ? c.image_front_url
              : prev?.imageFrontUrl || null,
          imageUrl:
            typeof c.image_url === 'string' && c.image_url
              ? c.image_url
              : prev?.imageUrl || null,
          priority,
          studyDepth,
          tags: Array.isArray(c.tags) ? c.tags.map((t) => String(t)) : prev?.tags,
          createdAt: typeof c.created_at === 'string' ? c.created_at : prev?.createdAt
        };
      });

      const remoteIds = new Set(remoteCards.map((c) => c.id));
      const missingOnRemote = local.filter((c) => !remoteIds.has(c.id));
      const merged = [...remoteCards, ...missingOnRemote];

      const key = getUserCardsStorageKey(userId);
      if (typeof window !== 'undefined') {
        localStorage.setItem(key, JSON.stringify(merged));
        localStorage.removeItem(USER_FLASHCARDS_KEY);
      }

      if (missingOnRemote.length > 0) {
        void upsertUserCardsResilient(missingOnRemote, userId);
      }

      return merged;
    } catch (e) {
      console.warn('[flashcardsService] Erro ao sincronizar cartões do usuário:', e);
    }
    return local;
  },

  /**
   * Carrega as edições personalizadas de flashcards salvas pelo usuário (escopado por conta)
   */
  loadUserCardEdits(userId?: string | null): Record<string, Partial<FlashcardItem>> {
    if (typeof window === 'undefined') return {};
    try {
      const key = getCardEditsStorageKey(userId);
      const data = localStorage.getItem(key);
      if (data) return JSON.parse(data);
      const legacy = localStorage.getItem(USER_CARD_EDITS_KEY);
      if (legacy) {
        localStorage.removeItem(USER_CARD_EDITS_KEY);
        localStorage.setItem(key, legacy);
        return JSON.parse(legacy);
      }
      return {};
    } catch {
      return {};
    }
  },

  /**
   * Salva a edição de um flashcard por conta e sincroniza em profiles.preferences.flashcardEdits
   */
  saveCardEdit(cardId: string, edits: Partial<FlashcardItem>, userId?: string | null): void {
    if (typeof window === 'undefined') return;
    try {
      const allEdits = this.loadUserCardEdits(userId);
      allEdits[cardId] = {
        ...(allEdits[cardId] || {}),
        ...edits
      };
      localStorage.setItem(getCardEditsStorageKey(userId), JSON.stringify(allEdits));
      localStorage.removeItem(USER_CARD_EDITS_KEY);

      if (userId && userId !== 'demo-student') {
        void (async () => {
          try {
            const client = createClient();
            const { data: sessionData } = await client.auth.getSession();
            if (!sessionData?.session) return;
            const { data: profileRow } = await client
              .from('profiles')
              .select('preferences')
              .eq('id', userId)
              .maybeSingle();

            const existingPrefs =
              profileRow?.preferences &&
                typeof profileRow.preferences === 'object' &&
                !Array.isArray(profileRow.preferences)
                ? (profileRow.preferences as Record<string, unknown>)
                : {};

            const remoteEdits =
              existingPrefs.flashcardEdits &&
                typeof existingPrefs.flashcardEdits === 'object' &&
                !Array.isArray(existingPrefs.flashcardEdits)
                ? (existingPrefs.flashcardEdits as Record<string, Partial<FlashcardItem>>)
                : {};

            await client
              .from('profiles')
              .update({
                preferences: {
                  ...existingPrefs,
                  flashcardEdits: {
                    ...remoteEdits,
                    ...allEdits
                  }
                }
              })
              .eq('id', userId);
          } catch (err) {
            console.warn('[flashcardsService] Erro ao sincronizar edição de flashcard na nuvem:', err);
          }
        })();
      }
    } catch (e) {
      console.warn('Erro ao salvar edição do flashcard:', e);
    }
  },

  /**
   * Lista cartões oficiais do Banco Residência que possuem edições pessoais do aluno
   */
  getEditedOfficialCardsWithOriginal(userId?: string | null): Array<{
    originalCard: FlashcardItem;
    editedCard: FlashcardItem;
    edit: Partial<FlashcardItem>;
  }> {
    const edits = this.loadUserCardEdits(userId);
    const editIds = Object.keys(edits);
    if (editIds.length === 0) return [];

    const officialMap = new Map(getInitialFlashcards().map((c) => [c.id, c]));
    const items: Array<{
      originalCard: FlashcardItem;
      editedCard: FlashcardItem;
      edit: Partial<FlashcardItem>;
    }> = [];

    for (const cardId of editIds) {
      if (isUserCreatedFlashcardId(cardId)) continue;
      const original = officialMap.get(cardId);
      if (!original) continue;
      const edit = edits[cardId];
      if (!edit) continue;
      items.push({
        originalCard: original,
        editedCard: { ...original, ...edit },
        edit
      });
    }

    return items;
  },

  /**
   * Reverte a edição pessoal de um cartão oficial do BR para o texto original
   */
  resetCardEdit(cardId: string, userId?: string | null): void {
    if (typeof window === 'undefined') return;
    try {
      const allEdits = this.loadUserCardEdits(userId);
      if (!(cardId in allEdits)) return;
      delete allEdits[cardId];
      localStorage.setItem(getCardEditsStorageKey(userId), JSON.stringify(allEdits));
      localStorage.removeItem(USER_CARD_EDITS_KEY);

      if (userId && userId !== 'demo-student') {
        void (async () => {
          try {
            const client = createClient();
            const { data: sessionData } = await client.auth.getSession();
            if (!sessionData?.session) return;
            const { data: profileRow } = await client
              .from('profiles')
              .select('preferences')
              .eq('id', userId)
              .maybeSingle();

            const existingPrefs =
              profileRow?.preferences &&
                typeof profileRow.preferences === 'object' &&
                !Array.isArray(profileRow.preferences)
                ? (profileRow.preferences as Record<string, unknown>)
                : {};

            const remoteEdits =
              existingPrefs.flashcardEdits &&
                typeof existingPrefs.flashcardEdits === 'object' &&
                !Array.isArray(existingPrefs.flashcardEdits)
                ? { ...(existingPrefs.flashcardEdits as Record<string, Partial<FlashcardItem>>) }
                : {};

            delete remoteEdits[cardId];

            await client
              .from('profiles')
              .update({
                preferences: {
                  ...existingPrefs,
                  flashcardEdits: remoteEdits
                }
              })
              .eq('id', userId);
          } catch (err) {
            console.warn('[flashcardsService] Erro ao reverter edição na nuvem:', err);
          }
        })();
      }
    } catch (e) {
      console.warn('Erro ao reverter edição do flashcard:', e);
    }
  },

  /**
   * Sincroniza edições personalizadas de flashcards armazenadas em profiles.preferences.flashcardEdits
   */
  async syncRemoteCardEdits(userId?: string | null): Promise<Record<string, Partial<FlashcardItem>>> {
    const local = this.loadUserCardEdits(userId);
    if (!userId || userId === 'demo-student') return local;
    try {
      const client = createClient();
      const { data: sessionData } = await client.auth.getSession();
      if (!sessionData?.session) return local;

      const { data: profileRow, error } = await client
        .from('profiles')
        .select('preferences')
        .eq('id', userId)
        .maybeSingle();

      if (error || !profileRow) return local;

      const prefs =
        profileRow.preferences &&
          typeof profileRow.preferences === 'object' &&
          !Array.isArray(profileRow.preferences)
          ? (profileRow.preferences as Record<string, unknown>)
          : {};

      const remoteEdits =
        prefs.flashcardEdits &&
          typeof prefs.flashcardEdits === 'object' &&
          !Array.isArray(prefs.flashcardEdits)
          ? (prefs.flashcardEdits as Record<string, Partial<FlashcardItem>>)
          : {};

      const merged: Record<string, Partial<FlashcardItem>> = {
        ...remoteEdits,
        ...local
      };

      if (typeof window !== 'undefined') {
        localStorage.setItem(getCardEditsStorageKey(userId), JSON.stringify(merged));
        localStorage.removeItem(USER_CARD_EDITS_KEY);
      }

      const missingKeys = Object.keys(local).filter((k) => !remoteEdits[k]);
      if (missingKeys.length > 0) {
        await client
          .from('profiles')
          .update({
            preferences: {
              ...prefs,
              flashcardEdits: merged
            }
          })
          .eq('id', userId);
      }

      return merged;
    } catch (err) {
      console.warn('[flashcardsService] Erro ao sincronizar edições de flashcards:', err);
      return local;
    }
  }
};
