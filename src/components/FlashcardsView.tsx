'use client';

import React, { useState, useMemo, useEffect } from 'react';
import {
  BookOpen,
  Search,
  Layers,
  CheckCircle2,
  Clock,
  Play,
  Star,
  Brain,
  Stethoscope,
  Activity,
  Baby,
  Heart,
  ShieldCheck,
  ChevronDown,
  ChevronRight,
  X,
  Plus,
  Check,
  History,
  Bookmark,
  Shuffle,
  Settings
} from 'lucide-react';
import {
  FlashcardItem,
  StudyMaterialItem,
  LastFlashcardSessionInfo,
  LastReadSummaryInfo,
  FlashcardSchedulerSettings,
  FlashcardSessionMode,
  CustomStudyFilterType,
  CustomStudyLaunchOptions
} from '@/types/flashcards';
import { useTheme } from '@/context/ThemeContext';
import { useAuth } from '@/context/AuthContext';
import { useStudentData } from '@/context/StudentDataContext';
import { Button, Badge } from '@/components/ui';
import { flashcardsService, isUserCreatedFlashcardId } from '@/services/flashcardsService';
import { buildAnkiSessionQueue, countTodayStudiedCards } from '@/utils/ankiSessionQueue';
import { clinicalHierarchy } from '@/data/mockQuestions';
import { FlashcardStudySession } from './FlashcardStudySession';
import { StudyMaterialReader } from './StudyMaterialReader';
import { AnkiCompactHeader } from './flashcards/AnkiCompactHeader';
import { AnkiDeckTree } from './flashcards/AnkiDeckTree';
import { AnkiReviewHeatmap } from './flashcards/AnkiReviewHeatmap';
import { OriginalCardsSection } from './flashcards/OriginalCardsSection';
import { AddFlashcardDrawer } from './flashcards/AddFlashcardDrawer';
import { CustomDecksSection } from './flashcards/CustomDecksSection';
import { AnkiSettingsSection } from './flashcards/AnkiSettingsSection';
import { CustomStudyModal } from './flashcards/CustomStudyModal';

export interface SpecialtyConfig {
  id: string;
  name: string;
  hierarchyKey: string;
  icon: React.ComponentType<{ className?: string }>;
  colorHex: string;
  bgLight: string;
  bgDark: string;
  borderLight: string;
  borderDark: string;
  accentText: string;
}

export const SPECIALTY_CONFIGS: SpecialtyConfig[] = [
  {
    id: 'clinica',
    name: 'Clínica Médica',
    hierarchyKey: 'Clínica Médica',
    icon: Stethoscope,
    colorHex: '#3B82F6',
    bgLight: 'bg-[var(--accent-subtle)]',
    bgDark: 'bg-[var(--accent-subtle)]',
    borderLight: 'border-[var(--accent-border)]',
    borderDark: 'border-[var(--accent-border)]',
    accentText: 'text-[var(--primary-color)]'
  },
  {
    id: 'cirurgia',
    name: 'Cirurgia Geral',
    hierarchyKey: 'Cirurgia',
    icon: Activity,
    colorHex: '#10B981',
    bgLight: 'bg-emerald-50/80',
    bgDark: 'dark:bg-emerald-950/25',
    borderLight: 'border-emerald-200/80',
    borderDark: 'dark:border-emerald-800/40',
    accentText: 'text-emerald-600 dark:text-emerald-400'
  },
  {
    id: 'pediatria',
    name: 'Pediatria',
    hierarchyKey: 'Pediatria',
    icon: Baby,
    colorHex: '#F59E0B',
    bgLight: 'bg-amber-50/80',
    bgDark: 'dark:bg-amber-950/25',
    borderLight: 'border-amber-200/80',
    borderDark: 'dark:border-amber-800/40',
    accentText: 'text-amber-600 dark:text-amber-400'
  },
  {
    id: 'ginecologia',
    name: 'Ginecologia',
    hierarchyKey: 'Ginecologia',
    icon: Layers,
    colorHex: '#EC4899',
    bgLight: 'bg-pink-50/80',
    bgDark: 'dark:bg-pink-950/25',
    borderLight: 'border-pink-200/80',
    borderDark: 'dark:border-pink-800/40',
    accentText: 'text-pink-600 dark:text-pink-400'
  },
  {
    id: 'obstetricia',
    name: 'Obstetrícia',
    hierarchyKey: 'Obstetrícia',
    icon: Heart,
    colorHex: '#8B5CF6',
    bgLight: 'bg-purple-50/80',
    bgDark: 'dark:bg-purple-950/25',
    borderLight: 'border-purple-200/80',
    borderDark: 'dark:border-purple-800/40',
    accentText: 'text-purple-600 dark:text-purple-400'
  },
  {
    id: 'preventiva',
    name: 'Medicina Preventiva e Social',
    hierarchyKey: 'Medicina Preventiva e Social',
    icon: ShieldCheck,
    colorHex: '#06B6D4',
    bgLight: 'bg-cyan-50/80',
    bgDark: 'dark:bg-cyan-950/25',
    borderLight: 'border-cyan-200/80',
    borderDark: 'dark:border-cyan-800/40',
    accentText: 'text-cyan-600 dark:text-cyan-400'
  }
];

function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

function shuffleCards<T>(array: T[]): T[] {
  const arr = [...array];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function itemMatchesSpecialty(
  item: { specialty: string; theme: string; focus: string },
  specHierarchyKey: string
): boolean {
  const s = item.specialty.toLowerCase();
  const target = specHierarchyKey.toLowerCase();

  if (target.includes('clínica') || target.includes('clinica')) {
    return s.includes('clínica') || s.includes('clinica');
  }
  if (target.includes('cirurgia')) {
    return s.includes('cirurgia');
  }
  if (target.includes('pediatria')) {
    return s.includes('pediatria');
  }
  if (target.includes('preventiva')) {
    return s.includes('preventiva');
  }
  if (target.includes('ginecologia')) {
    if (s === 'ginecologia') return true;
    if (s.includes('ginecologia')) {
      const th = item.theme.toLowerCase();
      const fo = item.focus.toLowerCase();
      if (
        th.includes('obstetr') ||
        fo.includes('parto') ||
        fo.includes('eclâmpsia') ||
        fo.includes('eclampsia')
      ) {
        return false;
      }
      return true;
    }
    return false;
  }
  if (target.includes('obstetr')) {
    if (s === 'obstetrícia' || s === 'obstetricia') return true;
    if (s.includes('obstetr')) {
      const th = item.theme.toLowerCase();
      const fo = item.focus.toLowerCase();
      if (
        th.includes('gineco') ||
        th.includes('mioma') ||
        fo.includes('colo uterino') ||
        fo.includes('mioma')
      ) {
        return false;
      }
      return true;
    }
    return false;
  }
  return false;
}

interface FlashcardsViewProps {
  mode?: 'flashcards' | 'resumos';
  initialFilterErrorsOnly?: boolean;
  initialSearchQuery?: string;
  initialSpecialty?: string;
  onNavigateToBanco?: (specialty?: string, tema?: string) => void;
}

export const FlashcardsView: React.FC<FlashcardsViewProps> = ({
  mode = 'flashcards',
  initialFilterErrorsOnly = false,
  initialSearchQuery = '',
  initialSpecialty,
  onNavigateToBanco
}) => {
  const { accentConfig } = useTheme();
  const { user } = useAuth();
  const { userAnswers } = useStudentData();

  // Estados de Expansão dos Cards de Especialidade
  const [expandedSpecialties, setExpandedSpecialties] = useState<Record<string, boolean>>(() => {
    if (initialSpecialty) {
      return { [initialSpecialty]: true };
    }
    return {};
  });

  // Termo de Busca Rápida (Flashcards & Resumos)
  const [searchQuery, setSearchQuery] = useState(initialSearchQuery || '');

  // Reage se initialSpecialty mudar externamente
  useEffect(() => {
    if (initialSpecialty) {
      setExpandedSpecialties((prev) => ({ ...prev, [initialSpecialty]: true }));
    }
    if (initialSearchQuery) {
      setSearchQuery(initialSearchQuery);
    }
  }, [initialSpecialty, initialSearchQuery]);

  // Estados de Expansão dos Temas (todos colapsados por padrão)
  const [expandedTemas, setExpandedTemas] = useState<Record<string, boolean>>({});

  // Multi-seleção de Especialidades
  const [selectedSpecialties, setSelectedSpecialties] = useState<Set<string>>(new Set());

  // Multi-seleção de Temas
  const [selectedTemas, setSelectedTemas] = useState<Set<string>>(new Set());

  // Multi-seleção de Focos
  const [selectedFocos, setSelectedFocos] = useState<Set<string>>(new Set());

  // Sessão Ativa ou Leitor Ativo
  const [activeSessionCards, setActiveSessionCards] = useState<FlashcardItem[] | null>(null);
  const [activeSessionMode, setActiveSessionMode] = useState<FlashcardSessionMode>('srs');
  const [activeMaterial, setActiveMaterial] = useState<StudyMaterialItem | null>(null);
  const [customStudyRequest, setCustomStudyRequest] = useState<{
    title: string;
    cards: FlashcardItem[];
    defaultFilterType?: CustomStudyFilterType;
  } | null>(null);
  const [emptyDuePrompt, setEmptyDuePrompt] = useState<{
    title: string;
    cards: FlashcardItem[];
    totalCount: number;
    futureCount: number;
    limitBlockedCount: number;
  } | null>(null);

  // Histórico de Última Sessão e Resumo Lido
  const [lastFlashcardSession, setLastFlashcardSession] = useState<LastFlashcardSessionInfo | null>(null);
  const [lastReadSummary, setLastReadSummary] = useState<LastReadSummaryInfo | null>(null);

  // Filtro exclusivo para estudar apenas flashcards essenciais (alta incidência em provas)
  const [filterEssentialOnly, setFilterEssentialOnly] = useState(false);

  // Filtro exclusivo para estudar flashcards de questões erradas pelo estudante
  const [filterErrorsOnly, setFilterErrorsOnly] = useState(initialFilterErrorsOnly || false);

  // Opção de embaralhar flashcards (com persistência no localStorage)
  const [isShuffleEnabled, setIsShuffleEnabled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    try {
      const saved = localStorage.getItem('bancoresidencia_flashcards_shuffle');
      return saved !== null ? saved === 'true' : true;
    } catch {
      return true;
    }
  });

  const normalizedQuery = useMemo(() => normalizeText(searchQuery), [searchQuery]);

  const continuationTitle = useMemo(() => {
    if ((mode as string) === 'flashcards') {
      return lastFlashcardSession
        ? lastFlashcardSession.deckTitle
        : 'Alta Incidência: Cartões Prioritários (Clínica & Cirurgia)';
    }
    return lastReadSummary
      ? lastReadSummary.title
      : 'Endoscopia Digestiva Alta & Hemorragia Digestiva Alta (HDA)';
  }, [mode, lastFlashcardSession, lastReadSummary]);

  // Estado do Drawer Central de Adicionar Flashcard
  const [isAddCardDrawerOpen, setIsAddCardDrawerOpen] = useState(false);
  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState(false);
  const [flashcardTab, setFlashcardTab] = useState<
    'br' | 'originais' | 'personalizados' | 'configuracoes'
  >('br');
  const [openOriginalBrowserNonce, setOpenOriginalBrowserNonce] = useState(0);
  const [schedulerSettings, setSchedulerSettings] = useState<FlashcardSchedulerSettings>(() =>
    flashcardsService.getSchedulerSettings(user?.id)
  );
  const [personalizedDecksCount, setPersonalizedDecksCount] = useState<number>(() => {
    return flashcardsService.getPersonalizedDecks(user?.id).length;
  });
  const [activeDeckIdForNewCard, setActiveDeckIdForNewCard] = useState<string>('deck-padrao');
  const [heatmapRefreshKey, setHeatmapRefreshKey] = useState(0);
  const [creationToast, setCreationToast] = useState<string | null>(null);

  const showCreationToast = (deckName?: string) => {
    setCreationToast(`Salvo em Cartões Autorais → ${deckName || 'Baralho Padrão'}`);
    setTimeout(() => setCreationToast(null), 4000);
  };

  // Carrega Flashcards e Materiais base
  const [allFlashcards, setAllFlashcards] = useState<FlashcardItem[]>([]);

  useEffect(() => {
    setAllFlashcards(flashcardsService.getFlashcards({ userId: user?.id }));
  }, [activeSessionCards, user?.id]);

  const platformFlashcards = useMemo(() => {
    return allFlashcards.filter((c) => !isUserCreatedFlashcardId(c.id));
  }, [allFlashcards]);

  const userFlashcardsCount = useMemo(() => {
    return allFlashcards.filter((c) => isUserCreatedFlashcardId(c.id)).length;
  }, [allFlashcards]);

  // SWR: Sincroniza progresso remoto, baralhos, cards criados pelo usuário e logs do Heatmap (com revalidação multi-dispositivo)
  useEffect(() => {
    if (!user?.id) return;
    let active = true;

    const syncAllFlashcardData = () => {
      flashcardsService.syncRemoteProgress(user.id).then(() => {
        if (active) setAllFlashcards(flashcardsService.getFlashcards({ userId: user.id }));
      });
      flashcardsService.syncRemoteDecks(user.id);
      flashcardsService.syncRemotePersonalizedDecks(user.id).then((decks) => {
        if (active) setPersonalizedDecksCount(decks.length);
      });
      flashcardsService.syncRemoteUserCreatedCards(user.id).then(() => {
        if (active) setAllFlashcards(flashcardsService.getFlashcards({ userId: user.id }));
      });
      flashcardsService.syncOfficialFlashcardsFromRemote().then((count) => {
        if (active && count > 0) {
          setAllFlashcards(flashcardsService.getFlashcards({ userId: user.id }));
        }
      });
      flashcardsService.syncRemoteCardEdits(user.id).then(() => {
        if (active) setAllFlashcards(flashcardsService.getFlashcards({ userId: user.id }));
      });
      flashcardsService.syncRemoteDailyLogs(user.id).then(() => {
        if (active) setHeatmapRefreshKey((k) => k + 1);
      });
      flashcardsService.syncRemoteStudyProgress(user.id).then((lastSumm) => {
        if (active && lastSumm) setLastReadSummary(lastSumm);
      });
      flashcardsService.syncRemoteSchedulerSettings(user.id).then((remoteSettings) => {
        if (active) setSchedulerSettings(remoteSettings);
      });
    };

    syncAllFlashcardData();

    let lastVisSync = Date.now();
    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastVisSync >= 25000) {
        lastVisSync = Date.now();
        syncAllFlashcardData();
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('online', syncAllFlashcardData);
    return () => {
      active = false;
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('online', syncAllFlashcardData);
    };
  }, [user?.id]);

  const [allStudyMaterials, setAllStudyMaterials] = useState<StudyMaterialItem[]>(() => {
    return flashcardsService.getStudyMaterials();
  });

  useEffect(() => {
    flashcardsService.syncRemoteStudyMaterials().then((remote) => {
      if (remote && remote.length > 0) {
        setAllStudyMaterials(flashcardsService.getStudyMaterials());
      }
    });
  }, []);

  // Estatísticas FSRS
  const stats = useMemo(() => {
    void activeSessionCards;
    void allFlashcards;
    void schedulerSettings;
    return flashcardsService.getStats(user?.id);
  }, [activeSessionCards, allFlashcards, schedulerSettings, user?.id]);

  // Contagem dinâmica para KPIs de Resumos
  const totalTemasCount = useMemo(() => {
    return clinicalHierarchy.reduce((acc, h) => acc + h.temas.length, 0);
  }, []);

  const totalFocosCount = useMemo(() => {
    return clinicalHierarchy.reduce((acc, h) => {
      return acc + h.temas.reduce((tAcc, t) => tAcc + t.focos.length, 0);
    }, 0);
  }, []);

  // Carrega histórico salvo no localStorage por conta
  useEffect(() => {
    setLastFlashcardSession(flashcardsService.getLastFlashcardSession(user?.id));
    setLastReadSummary(flashcardsService.getLastReadSummary(user?.id));
    setPersonalizedDecksCount(flashcardsService.getPersonalizedDecks(user?.id).length);
    setSchedulerSettings(flashcardsService.getSchedulerSettings(user?.id));
  }, [user?.id]);

  // Quantidade total de flashcards essenciais
  const essentialCardsCount = useMemo(() => {
    return allFlashcards.filter((c) => c.priority === 'essential').length;
  }, [allFlashcards]);

  // Flashcards vinculados diretamente aos erros ativos do estudante
  const { errorCards, errorCardIds } = useMemo(() => {
    const pendingErrors = Object.entries(userAnswers || {})
      .filter(([, ans]) => !ans.isCorrect && (ans.statusRetrial || 'pendente') === 'pendente')
      .map(([qid, ans]) => ({ qid, ans }));

    if (pendingErrors.length === 0) {
      return { errorCards: [] as FlashcardItem[], errorCardIds: new Set<string>() };
    }

    const errorQids = new Set(pendingErrors.map((e) => e.qid));
    const errorThemes = new Set(pendingErrors.map((e) => normalizeText(e.ans.tema || '')).filter(Boolean));
    const errorFocos = new Set(pendingErrors.map((e) => normalizeText(e.ans.foco || '')).filter(Boolean));

    const matched = allFlashcards.filter((card) => {
      if (card.sourceQuestionId && errorQids.has(card.sourceQuestionId)) return true;
      if (card.focus && errorFocos.has(normalizeText(card.focus))) return true;
      if (card.theme && errorThemes.has(normalizeText(card.theme))) return true;
      return false;
    });

    return { errorCards: matched, errorCardIds: new Set(matched.map((c) => c.id)) };
  }, [userAnswers, allFlashcards]);

  // Iniciar sessão de estudo de flashcards filtrando devidos + limites diários (modo SRS)
  // ou em modo Estudo Personalizado (com ou sem reagendamento FSRS)
  const handleStartStudy = (
    cardsToStudy: FlashcardItem[],
    sessionTitle?: string,
    overridePriorityOnly?: boolean,
    allCardsMode?: boolean,
    requestedMode: FlashcardSessionMode = 'srs'
  ) => {
    if (!cardsToStudy || cardsToStudy.length === 0) return;

    let preFiltered = cardsToStudy;
    if (filterErrorsOnly) {
      preFiltered = preFiltered.filter((c) => errorCardIds.has(c.id));
    }

    const shouldFilterEssential = overridePriorityOnly ?? filterEssentialOnly;
    const filtered = (shouldFilterEssential && !allCardsMode && requestedMode === 'srs')
      ? preFiltered.filter((c) => c.priority === 'essential')
      : preFiltered;

    if (filtered.length === 0) return;

    let cardsForSession: FlashcardItem[];

    if (allCardsMode || requestedMode !== 'srs') {
      cardsForSession = isShuffleEnabled && requestedMode === 'srs' ? shuffleCards(filtered) : [...filtered];
    } else {
      const now = new Date();
      const todayUsed = countTodayStudiedCards(allFlashcards, now);
      const dueQueue = buildAnkiSessionQueue(filtered, now, schedulerSettings, {
        filterDueOnly: true,
        applyDailyLimits: true,
        shuffled: isShuffleEnabled,
        dailyNewUsed: todayUsed.newUsedToday,
        dailyReviewUsed: todayUsed.reviewsUsedToday
      });

      const dueCards: FlashcardItem[] = [
        ...(dueQueue.currentCard ? [dueQueue.currentCard] : []),
        ...dueQueue.learningQueue.map((e) => e.card),
        ...dueQueue.reviewQueue,
        ...dueQueue.newQueue
      ];

      if (dueCards.length === 0) {
        const withoutLimits = buildAnkiSessionQueue(filtered, now, schedulerSettings, {
          filterDueOnly: true,
          applyDailyLimits: false
        });
        const dueIgnoringLimitsCount =
          (withoutLimits.currentCard ? 1 : 0) +
          withoutLimits.learningQueue.length +
          withoutLimits.reviewQueue.length +
          withoutLimits.newQueue.length;

        setEmptyDuePrompt({
          title: sessionTitle || 'Baralho Selecionado',
          cards: filtered,
          totalCount: filtered.length,
          futureCount: filtered.length - dueIgnoringLimitsCount,
          limitBlockedCount: dueIgnoringLimitsCount
        });
        return;
      }

      cardsForSession = dueCards;
    }

    const title =
      sessionTitle ||
      (cardsForSession[0]?.specialty
        ? `${cardsForSession[0].specialty} (${cardsForSession.length} cards)`
        : 'Sessão de Flashcards');

    const sessionInfo: LastFlashcardSessionInfo = {
      deckTitle: title,
      specialty: cardsForSession[0]?.specialty,
      theme: cardsForSession[0]?.theme,
      focus: cardsForSession[0]?.focus,
      cardIds: cardsForSession.map((c) => c.id),
      cardCount: cardsForSession.length,
      lastStudiedAt: new Date().toISOString()
    };

    flashcardsService.saveLastFlashcardSession(sessionInfo, user?.id);
    setLastFlashcardSession(sessionInfo);
    setEmptyDuePrompt(null);
    setActiveSessionMode(requestedMode);
    setActiveSessionCards(cardsForSession);
  };

  const handleOpenCustomStudy = (
    cardsToCustomize: FlashcardItem[],
    title: string,
    defaultFilterType: CustomStudyFilterType = 'all'
  ) => {
    if (!cardsToCustomize || cardsToCustomize.length === 0) return;
    setCustomStudyRequest({ title, cards: cardsToCustomize, defaultFilterType });
  };

  const handleLaunchCustomStudy = (
    filteredCards: FlashcardItem[],
    title: string,
    options: CustomStudyLaunchOptions
  ) => {
    const modeToLaunch: FlashcardSessionMode = options.reschedule
      ? 'custom_reschedule'
      : 'custom_no_reschedule';
    handleStartStudy(
      filteredCards,
      `Personalizado: ${title}`,
      false,
      true,
      modeToLaunch
    );
  };

  // Iniciar sessão exclusiva com os flashcards essenciais (mais cobrados na prova)
  const handleStartEssentialStudy = () => {
    const essentials = allFlashcards.filter((c) => c.priority === 'essential');
    if (essentials.length === 0) return;
    handleStartStudy(
      essentials,
      `Flashcards Essenciais de Prova (${essentials.length} cards)`,
      true
    );
  };

  // Abrir resumo clínico e registrar como último resumo lido
  const handleOpenMaterial = (material: StudyMaterialItem) => {
    const summaryInfo: LastReadSummaryInfo = {
      materialId: material.id,
      title: material.title,
      specialty: material.specialty,
      theme: material.theme,
      focus: material.focus,
      readTimeMinutes: material.readTimeMinutes,
      guidelineBadge: material.guidelineBadge,
      lastReadAt: new Date().toISOString()
    };

    flashcardsService.saveLastReadSummary(summaryInfo, user?.id);
    setLastReadSummary(summaryInfo);
    setActiveMaterial(material);
  };

  // Toggle expansão especialidade
  const toggleSpecialtyExpand = (specName: string) => {
    setExpandedSpecialties((prev) => ({
      ...prev,
      [specName]: !prev[specName]
    }));
  };

  // Toggle expansão tema
  const toggleTemaExpand = (specName: string, temaName: string) => {
    const key = `${specName}:::${temaName}`;
    setExpandedTemas((prev) => ({
      ...prev,
      [key]: !prev[key]
    }));
  };

  // Helper para obter flashcards de uma especialidade inteira
  const getCardsForSpecialty = (specName: string) => {
    let list = allFlashcards.filter((c) => itemMatchesSpecialty(c, specName));
    if (filterErrorsOnly) {
      list = list.filter((c) => errorCardIds.has(c.id));
    }
    return filterEssentialOnly ? list.filter((c) => c.priority === 'essential') : list;
  };

  // Helper para obter flashcards de um tema específico
  const getCardsForTema = (specName: string, temaName: string) => {
    let list = allFlashcards
      .filter((c) => itemMatchesSpecialty(c, specName))
      .filter((c) => {
        const normTema = normalizeText(temaName);
        const normItemTh = normalizeText(c.theme);
        const normItemFo = normalizeText(c.focus);

        const matchesTh =
          normItemTh.includes(normTema) ||
          normTema.includes(normItemTh) ||
          normItemFo.includes(normTema);

        const isEndo = normTema.includes('endocrino') && normItemTh.includes('endocrino');
        const isCardio = normTema.includes('cardio') && normItemTh.includes('cardio');
        const isGinecoOnco = normTema.includes('oncologia') && normItemTh.includes('ginecologia');
        const isMioma = normTema.includes('mioma') && normItemTh.includes('mioma');
        const isObstetr = normTema.includes('obstetr') && normItemTh.includes('obstetr');
        const isPrev = normTema.includes('epidemiologia') && normItemTh.includes('epidemiologia');

        return matchesTh || isEndo || isCardio || isGinecoOnco || isMioma || isObstetr || isPrev;
      });
    if (filterErrorsOnly) {
      list = list.filter((c) => errorCardIds.has(c.id));
    }
    return filterEssentialOnly ? list.filter((c) => c.priority === 'essential') : list;
  };

  // Helper para obter flashcards de um foco específico
  const getCardsForFoco = (specName: string, temaName: string, focoName: string) => {
    let list = getCardsForTema(specName, temaName).filter((c) => {
      const normFoco = normalizeText(focoName);
      const normItemFo = normalizeText(c.focus);
      const normFront = c.front ? normalizeText(c.front) : '';
      const normBack = c.back ? normalizeText(c.back) : '';
      const normComment = c.comment ? normalizeText(c.comment) : '';

      const direct = normItemFo.includes(normFoco) || normFoco.includes(normItemFo);
      const content =
        normFront.includes(normFoco) ||
        normBack.includes(normFoco) ||
        normComment.includes(normFoco);

      const words = normFoco.split(/\s+/).filter((w) => w.length > 3);
      const wordsMatch =
        words.length > 0 &&
        words.some(
          (w) =>
            normItemFo.includes(w) ||
            normFront.includes(w) ||
            (c.tags && c.tags.some((t) => normalizeText(t).includes(w)))
        );

      return direct || content || wordsMatch;
    });
    if (filterErrorsOnly) {
      list = list.filter((c) => errorCardIds.has(c.id));
    }
    return filterEssentialOnly ? list.filter((c) => c.priority === 'essential') : list;
  };

  // Helper para verificar se um foco clínico dá match com o termo de busca
  const focoMatchesSearch = (specName: string, temaName: string, focoName: string) => {
    if (!normalizedQuery) return true;

    const normFoco = normalizeText(focoName);
    const normTema = normalizeText(temaName);
    const normSpec = normalizeText(specName);

    if (normFoco.includes(normalizedQuery) || normalizedQuery.includes(normFoco)) return true;
    if (normTema.includes(normalizedQuery) || normSpec.includes(normalizedQuery)) return true;

    if ((mode as string) === 'flashcards') {
      const cards = getCardsForFoco(specName, temaName, focoName);
      return cards.some(
        (c) =>
          normalizeText(c.front).includes(normalizedQuery) ||
          normalizeText(c.back).includes(normalizedQuery) ||
          (c.comment && normalizeText(c.comment).includes(normalizedQuery)) ||
          (c.tags && c.tags.some((t) => normalizeText(t).includes(normalizedQuery)))
      );
    }

    if (mode === 'resumos') {
      const existingMat =
        allStudyMaterials.find(
          (m) =>
            normalizeText(m.focus) === normFoco ||
            normalizeText(m.focus).includes(normFoco) ||
            normFoco.includes(normalizeText(m.focus))
        ) ||
        allStudyMaterials.find(
          (m) => m.theme && normalizeText(m.theme) === normTema && !m.focus
        );
      if (existingMat) {
        if (normalizeText(existingMat.title).includes(normalizedQuery)) return true;
        if (normalizeText(existingMat.summarySnippet).includes(normalizedQuery)) return true;
        if (
          existingMat.keyPoints &&
          existingMat.keyPoints.some((kp) => normalizeText(kp).includes(normalizedQuery))
        ) {
          return true;
        }
      }
    }

    return false;
  };

  // Contagem total de focos que dão match com a busca ativa
  const totalMatchingFocosCount = useMemo(() => {
    if (!normalizedQuery) return null;
    let count = 0;
    SPECIALTY_CONFIGS.forEach((spec) => {
      const hNode = clinicalHierarchy.find(
        (h) =>
          h.especialidade.toLowerCase() === spec.name.toLowerCase() ||
          (spec.name === 'Cirurgia Geral' && h.especialidade === 'Cirurgia') ||
          (spec.name === 'Cirurgia' && h.especialidade === 'Cirurgia')
      );
      hNode?.temas.forEach((tem) => {
        tem.focos.forEach((foc) => {
          if (focoMatchesSearch(spec.name, tem.tema, foc.foco)) {
            count++;
          }
        });
      });
    });
    return count;
  }, [normalizedQuery, mode, allFlashcards, allStudyMaterials]);

  // Multi-seleção de Especialidades
  const toggleSpecialtySelection = (specName: string) => {
    setSelectedSpecialties((prev) => {
      const next = new Set(prev);
      if (next.has(specName)) {
        next.delete(specName);
      } else {
        next.add(specName);
      }
      return next;
    });
  };

  // Multi-seleção de Temas
  const toggleTemaSelection = (specName: string, temaName: string) => {
    const key = `${specName}:::${temaName}`;
    setSelectedTemas((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  };

  // Multi-seleção de Focos
  const toggleFocoSelection = (specName: string, temaName: string, focoName: string) => {
    const key = `${specName}:::${temaName}:::${focoName}`;
    setSelectedFocos((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  };

  // Total de Flashcards Selecionados (Especialidades + Temas + Focos)
  const selectedCardsList = useMemo(() => {
    const cardSet = new Map<string, FlashcardItem>();

    // 1. Cards de Especialidades selecionadas inteiras
    selectedSpecialties.forEach((specName) => {
      getCardsForSpecialty(specName).forEach((c) => cardSet.set(c.id, c));
    });

    // 2. Cards de Temas selecionados
    selectedTemas.forEach((key) => {
      const [specName, temaName] = key.split(':::');
      getCardsForTema(specName, temaName).forEach((c) => cardSet.set(c.id, c));
    });

    // 3. Cards de Focos selecionados
    selectedFocos.forEach((key) => {
      const [specName, temaName, focoName] = key.split(':::');
      getCardsForFoco(specName, temaName, focoName).forEach((c) => cardSet.set(c.id, c));
    });

    return Array.from(cardSet.values());
  }, [selectedSpecialties, selectedTemas, selectedFocos, allFlashcards]);

  const totalSelectionCount =
    selectedSpecialties.size + selectedTemas.size + selectedFocos.size;

  // Limpar todas as seleções
  const handleClearSelections = () => {
    setSelectedSpecialties(new Set());
    setSelectedTemas(new Set());
    setSelectedFocos(new Set());
  };

  // Continuação do Último Conjunto Estudado
  const handleContinueLastSession = () => {
    if (lastFlashcardSession && lastFlashcardSession.cardIds.length > 0) {
      const cards = allFlashcards.filter((c) =>
        lastFlashcardSession.cardIds.includes(c.id)
      );
      if (cards.length > 0) {
        handleStartStudy(cards, lastFlashcardSession.deckTitle);
        return;
      }
    }
    const priorityCards = allFlashcards
      .filter((c) => c.priority === 'essential')
      .slice(0, 15);
    handleStartStudy(priorityCards, 'Alta Incidência: Cartões Prioritários');
  };

  // Continuação do Último Resumo Lido
  const handleContinueLastSummary = () => {
    if (lastReadSummary) {
      const mat = allStudyMaterials.find((m) => m.id === lastReadSummary.materialId);
      if (mat) {
        handleOpenMaterial(mat);
        return;
      }
    }
    if (allStudyMaterials.length > 0) {
      handleOpenMaterial(allStudyMaterials[0]);
    }
  };

  // Abrir ou Gerar Resumo de um Foco
  const handleOpenFocoSummary = (specName: string, temaName: string, focoName: string) => {
    const existingMat =
      allStudyMaterials.find(
        (m) =>
          normalizeText(m.focus) === normalizeText(focoName) ||
          normalizeText(m.focus).includes(normalizeText(focoName)) ||
          normalizeText(focoName).includes(normalizeText(m.focus))
      ) ||
      allStudyMaterials.find(
        (m) => m.theme && normalizeText(m.theme) === normalizeText(temaName) && !m.focus
      );

    if (existingMat) {
      handleOpenMaterial(existingMat);
      return;
    }

    const cardsForFoco = getCardsForFoco(specName, temaName, focoName);

    const dynamicMat: StudyMaterialItem = {
      id: `mat-curadoria-${normalizeText(focoName).replace(/\s+/g, '-')}`,
      title: `${focoName}: Resumo em Curadoria Médica`,
      specialty: specName,
      theme: temaName,
      focus: focoName,
      readTimeMinutes: 3,
      lastUpdatedYear: 2026,
      guidelineBadge: 'Em Homologação pelo Preceptor',
      summarySnippet: `O resumo clínico padrão-ouro para ${focoName} está em processo de curadoria baseada nas diretrizes mais recentes e censo de questões.`,
      keyPoints: [
        `Foco clínico: ${focoName} (${temaName} • ${specName}).`,
        `Treine este tópico imediatamente com os ${cardsForFoco.length} flashcards disponíveis.`,
        `O resumo completo com Donut Recharts e algoritmo decisório será homologado em breve.`
      ],
      markdownContent: `> [!NOTE] Material em Curadoria Canônica
> O resumo clínico de alto rendimento para **${focoName}** está em homologação pelo preceptor médico sênior com base no censo estatístico de questões das bancas líderes (ENARE, USP, UNICAMP).

## Pratique Enquanto o Resumo é Homologado

Enquanto o texto canônico e os gráficos de recorrência estão sendo finalizados, você pode consolidar este foco através da repetição espaçada (FSRS) com os flashcards já calibrados.

* **Especialidade:** ${specName}
* **Tema:** ${temaName}
* **Foco Clínico:** ${focoName}
* **Flashcards Disponíveis:** ${cardsForFoco.length} cartões ativos

Utilize o botão de prática abaixo para iniciar seu treino de memorização ativa.`,
      flashcardCount: cardsForFoco.length
    };

    handleOpenMaterial(dynamicMat);
  };

  // Se estiver em modo de sessão ativa de flashcards
  if (activeSessionCards) {
    return (
      <FlashcardStudySession
        cards={activeSessionCards}
        onExit={() => {
          setActiveSessionCards(null);
          setActiveSessionMode('srs');
          setHeatmapRefreshKey((k) => k + 1);
          flashcardsService.flushPendingFlashcards();
          if (user?.id) {
            flashcardsService.syncRemoteDailyLogs(user.id);
          }
        }}
        onOpenMaterial={(mat) => handleOpenMaterial(mat)}
        onOpenPanel={() => {
          setActiveSessionCards(null);
          setActiveSessionMode('srs');
          setFlashcardTab('originais');
          setOpenOriginalBrowserNonce((n) => n + 1);
        }}
        initialShuffled={activeSessionMode === 'srs' ? isShuffleEnabled : false}
        schedulerSettings={schedulerSettings}
        sessionMode={activeSessionMode}
      />
    );
  }

  // Se estiver lendo um material de apoio específico
  if (activeMaterial) {
    return (
      <StudyMaterialReader
        material={activeMaterial}
        onBack={() => setActiveMaterial(null)}
        onPracticeFlashcards={(mat) => {
          const related = allFlashcards
            .filter((c) => itemMatchesSpecialty(c, mat.specialty))
            .filter(
              (c) =>
                c.focus.toLowerCase().includes(mat.focus.toLowerCase()) ||
                c.theme.toLowerCase() === mat.theme.toLowerCase()
            );
          const cardsToPractice =
            related.length > 0
              ? related
              : allFlashcards.filter((c) => itemMatchesSpecialty(c, mat.specialty));
          setActiveMaterial(null);
          if (cardsToPractice.length > 0) {
            handleStartStudy(cardsToPractice, `Prática: ${mat.title}`);
          }
        }}
      />
    );
  }

  if ((mode as string) === 'flashcards') {
    return (
      <div className="space-y-3 animate-in fade-in duration-200">
        {/* Topo Compacto Estilo Anki */}
        <AnkiCompactHeader
          totalCards={allFlashcards.length}
          newCardsCount={stats.newCards}
          learningCardsCount={stats.learning}
          dueTodayCount={stats.dueToday}
          errorCardsCount={errorCards.length}
          filterErrorsOnly={filterErrorsOnly}
          onToggleFilterErrorsOnly={() => setFilterErrorsOnly((prev) => !prev)}
          essentialCardsCount={essentialCardsCount}
          filterEssentialOnly={filterEssentialOnly}
          showEssentialFilter={flashcardTab === 'br'}
          onToggleFilterEssentialOnly={() => setFilterEssentialOnly((prev) => !prev)}
          isShuffleEnabled={isShuffleEnabled}
          onToggleShuffle={() => {
            const next = !isShuffleEnabled;
            setIsShuffleEnabled(next);
            try {
              localStorage.setItem('bancoresidencia_flashcards_shuffle', String(next));
            } catch { }
          }}
          onOpenAddCard={() => {
            setActiveDeckIdForNewCard('deck-padrao');
            setIsAddCardDrawerOpen(true);
          }}
          lastSessionTitle={lastFlashcardSession?.deckTitle}
          onContinueLastSession={lastFlashcardSession ? handleContinueLastSession : undefined}
        />

        {/* Seletor de Modo: Cartões do HR vs. Cartões Autorais vs. Personalizados */}
        <div className="flex items-start sm:items-center justify-between border-b border-zinc-200/80 dark:border-zinc-800/80 pb-2 pt-1 gap-2 min-w-0">
          <div className="flex flex-wrap items-center gap-1.5 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => setFlashcardTab('br')}
              className={`shrink-0 whitespace-nowrap px-3 sm:px-3.5 py-2 sm:py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer touch-manipulation inline-flex items-center gap-1.5 sm:gap-2 ${flashcardTab === 'br'
                ? 'bg-[var(--primary-color)] text-[var(--primary-contrast,#ffffff)] shadow-xs'
                : 'bg-zinc-100/80 dark:bg-zinc-800/60 text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                }`}
            >
              <span>Oficiais</span>
              <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-zinc-200/70 dark:bg-zinc-700/70 font-mono">
                {platformFlashcards.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setFlashcardTab('originais')}
              className={`shrink-0 whitespace-nowrap px-3 sm:px-3.5 py-2 sm:py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer touch-manipulation inline-flex items-center gap-1.5 sm:gap-2 ${flashcardTab === 'originais'
                ? 'bg-[var(--primary-color)] text-[var(--primary-contrast,#ffffff)] shadow-xs'
                : 'bg-zinc-100/80 dark:bg-zinc-800/60 text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                }`}
            >
              <span>Cartões Autorais</span>
              <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-zinc-200/70 dark:bg-zinc-700/70 font-mono">
                {userFlashcardsCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setFlashcardTab('personalizados')}
              className={`shrink-0 whitespace-nowrap px-3 sm:px-3.5 py-2 sm:py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer touch-manipulation inline-flex items-center gap-1.5 sm:gap-2 ${flashcardTab === 'personalizados'
                ? 'bg-[var(--primary-color)] text-[var(--primary-contrast,#ffffff)] shadow-xs'
                : 'bg-zinc-100/80 dark:bg-zinc-800/60 text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                }`}
            >
              <span>Baralhos Personalizados</span>
              <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-zinc-200/70 dark:bg-zinc-700/70 font-mono">
                {personalizedDecksCount}
              </span>
            </button>
          </div>

          {/* Botão de Configurações à direita: Apenas o ícone de engrenagem */}
          <button
            type="button"
            onClick={() => setIsSettingsModalOpen(true)}
            title="Configurações do algoritmo de repetição espaçada (FSRS-5 & Modelo Anki)"
            aria-label="Abrir configurações de repetição espaçada"
            className="p-2 rounded-xl text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-100 bg-zinc-100/80 dark:bg-zinc-800/60 hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-all cursor-pointer touch-manipulation shrink-0 border border-zinc-200/60 dark:border-zinc-800"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>

        {/* Conteúdo da Aba Selecionada (Filtros e Baralhos de Estudo) */}
        {flashcardTab === 'br' && (
          <AnkiDeckTree
            allFlashcards={platformFlashcards}
            hierarchy={clinicalHierarchy}
            filterEssentialOnly={filterEssentialOnly}
            onStartStudy={(cards, title, overridePriorityOnly, allCardsMode) => {
              handleStartStudy(cards, title, overridePriorityOnly, allCardsMode);
            }}
            onOpenCustomStudy={(cards, title) => {
              handleOpenCustomStudy(cards, title);
            }}
          />
        )}

        {flashcardTab === 'originais' && (
          <OriginalCardsSection
            onStartStudy={(cards, title, overridePriorityOnly, allCardsMode) => {
              handleStartStudy(cards, title, overridePriorityOnly, allCardsMode);
            }}
            onOpenCustomStudy={(cards, title) => {
              handleOpenCustomStudy(cards, title);
            }}
            onOpenAddCardForDeck={(deckId: string) => {
              setActiveDeckIdForNewCard(deckId);
              setIsAddCardDrawerOpen(true);
            }}
            onCardsChange={() => {
              setAllFlashcards(flashcardsService.getFlashcards({ userId: user?.id }));
              setHeatmapRefreshKey((k) => k + 1);
            }}
            openBrowserNonce={openOriginalBrowserNonce}
          />
        )}

        {flashcardTab === 'personalizados' && (
          <CustomDecksSection
            allFlashcards={allFlashcards}
            onStartStudy={(cards, title, overridePriorityOnly, allCardsMode) => {
              handleStartStudy(cards, title, overridePriorityOnly, allCardsMode);
            }}
            onOpenCustomStudy={(cards, title) => {
              handleOpenCustomStudy(cards, title);
            }}
            onDeckCountChange={(count) => setPersonalizedDecksCount(count)}
            onCardsChange={() => {
              setAllFlashcards(flashcardsService.getFlashcards({ userId: user?.id }));
              setHeatmapRefreshKey((k) => k + 1);
            }}
          />
        )}

        {/* Modal Central de Configurações FSRS-5 & Modelo Anki */}
        {isSettingsModalOpen && (
          <div
            className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-150"
            onClick={() => setIsSettingsModalOpen(false)}
          >
            <div
              className="w-full max-w-5xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white dark:bg-[#121215] border border-zinc-200 dark:border-zinc-800 p-5 sm:p-6 shadow-2xl space-y-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between pb-3 border-b border-zinc-200/80 dark:border-zinc-800/80">
                <div className="flex items-center gap-2.5">
                  <div
                    className="w-8 h-8 rounded-xl flex items-center justify-center text-white shrink-0 shadow-2xs"
                    style={{ backgroundColor: accentConfig.primaryHex }}
                  >
                    <Settings className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="font-heading font-black text-sm sm:text-base text-zinc-900 dark:text-zinc-100">
                      Configurações de Repetição Espaçada
                    </h3>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      Escolha um perfil pronto ou ajuste cada parâmetro do algoritmo no modo avançado do Anki.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setIsSettingsModalOpen(false)}
                  className="p-1.5 rounded-xl text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                  title="Fechar configurações"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <AnkiSettingsSection
                onSettingsChanged={(next) => {
                  setSchedulerSettings(next);
                }}
              />
            </div>
          </div>
        )}

        {/* Heatmap Anki de Revisões Anuais (Posicionado ABAIXO dos filtros de baralhos) */}
        <AnkiReviewHeatmap
          userId={user?.id}
          key={`heatmap-${heatmapRefreshKey}`}
        />

        {/* Drawer Central de Adicionar Flashcard */}
        <AddFlashcardDrawer
          isOpen={isAddCardDrawerOpen}
          initialDeckId={activeDeckIdForNewCard}
          onClose={() => setIsAddCardDrawerOpen(false)}
          onCardSaved={(_saved, deckName) => {
            setAllFlashcards(flashcardsService.getFlashcards({ userId: user?.id }));
            setHeatmapRefreshKey((k) => k + 1);
            showCreationToast(deckName);
          }}
        />

        {/* Modal Estilo Anki quando não há cartões vencidos hoje no baralho clicado */}
        {emptyDuePrompt && (
          <div
            className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150"
            onClick={() => setEmptyDuePrompt(null)}
          >
            <div
              className="w-full max-w-md rounded-2xl bg-white dark:bg-[#121215] border border-zinc-200 dark:border-zinc-800 p-6 shadow-2xl space-y-4 text-center"
              onClick={(e) => e.stopPropagation()}
            >
              <div
                className="w-12 h-12 rounded-2xl mx-auto flex items-center justify-center text-white shadow-xs"
                style={{ backgroundColor: accentConfig.primaryHex }}
              >
                <CheckCircle2 className="w-6 h-6" />
              </div>

              <div className="space-y-1.5">
                <h3 className="font-heading font-black text-base text-zinc-900 dark:text-zinc-100">
                  Parabéns! Você concluiu este baralho por hoje
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                  <strong>{emptyDuePrompt.title}</strong> possui {emptyDuePrompt.totalCount}{' '}
                  {emptyDuePrompt.totalCount === 1 ? 'cartão' : 'cartões'}:{' '}
                  {emptyDuePrompt.limitBlockedCount > 0
                    ? `${emptyDuePrompt.limitBlockedCount} aguardando limite diário (${schedulerSettings.newCardsPerDay} novos/dia) e ${emptyDuePrompt.futureCount} agendados para dias futuros.`
                    : `todos os ${emptyDuePrompt.futureCount} já foram agendados para os próximos dias.`}
                </p>
              </div>

              <div className="flex flex-col sm:flex-row gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEmptyDuePrompt(null)}
                  className="py-2.5 px-3 rounded-xl border border-zinc-200 dark:border-zinc-800 text-xs font-bold text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900 cursor-pointer transition-colors"
                >
                  Fechar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const promptData = emptyDuePrompt;
                    setEmptyDuePrompt(null);
                    handleOpenCustomStudy(promptData.cards, promptData.title, 'all');
                  }}
                  className="py-2.5 px-3 rounded-xl border border-zinc-200 dark:border-zinc-800 text-xs font-bold text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-900 cursor-pointer transition-colors"
                >
                  Personalizar...
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const promptData = emptyDuePrompt;
                    setEmptyDuePrompt(null);
                    handleStartStudy(
                      promptData.cards,
                      `Estudo Livre: ${promptData.title}`,
                      false,
                      true,
                      'custom_no_reschedule'
                    );
                  }}
                  className="flex-1 py-2.5 px-4 rounded-xl text-xs font-bold text-white shadow-xs cursor-pointer hover:opacity-95 transition-all"
                  style={{ backgroundColor: accentConfig.primaryHex }}
                >
                  Estudar Sem Alterar FSRS
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Modal Configurador de Estudo Personalizado (Modelo Anki) */}
        {customStudyRequest && (
          <CustomStudyModal
            isOpen={true}
            title={customStudyRequest.title}
            cards={customStudyRequest.cards}
            errorCardIds={errorCardIds}
            defaultFilterType={customStudyRequest.defaultFilterType}
            onClose={() => setCustomStudyRequest(null)}
            onLaunch={handleLaunchCustomStudy}
          />
        )}

        {creationToast && (
          <div className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] md:bottom-6 right-4 sm:right-6 z-50 flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-zinc-950 text-white dark:bg-zinc-100 dark:text-zinc-950 shadow-2xl text-xs font-bold animate-in fade-in slide-in-from-bottom-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 dark:text-emerald-600 shrink-0" />
            <span>{creationToast}</span>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* 1. CONTAINER UNIFICADO (HEADER + CONTINUAÇÃO + BUSCA + KPIS FUNDIDOS EM 1 SÓ CARD) */}
      <div className="bg-white dark:bg-[#121215] border border-zinc-200 dark:border-zinc-800/80 p-5 sm:p-6 rounded-2xl shadow-xs space-y-4">
        {/* Topo: Identificação do Módulo + Ação Primária */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
          <div className="flex items-center gap-3.5">
            <div
              className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl flex items-center justify-center shrink-0 shadow-xs"
              style={{
                backgroundColor: accentConfig.bgRgba,
                color: accentConfig.primaryHex,
                border: `1px solid ${accentConfig.borderRgba}`
              }}
            >
              {mode === 'flashcards' ? (
                <Brain className="w-6 h-6 stroke-[2]" />
              ) : (
                <BookOpen className="w-6 h-6 stroke-[2]" />
              )}
            </div>

            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-heading text-lg sm:text-xl font-black text-zinc-900 dark:text-zinc-100 tracking-tight">
                  {mode === 'flashcards' ? 'Flashcards' : 'Resumos Clínicos'}
                </h1>
                <Badge variant="destructive" size="sm" className="uppercase tracking-wider">
                  {mode === 'flashcards' ? 'Repetição Espaçada' : 'Diretrizes & Condutas'}
                </Badge>
              </div>
            </div>
          </div>

          {/* Ações Rápidas de Estudo no Topo */}
          {mode === 'flashcards' && (
            <div className="flex items-center gap-2 flex-wrap w-full sm:w-auto">
              {/* Botão Resolver Só Essenciais */}
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleStartEssentialStudy}
                title={`Iniciar sessão apenas com os ${essentialCardsCount} flashcards essenciais mais cobrados em prova`}
                className="bg-gradient-to-r from-amber-500/10 to-orange-500/10 hover:from-amber-500/20 hover:to-orange-500/20 text-amber-700 dark:text-amber-300 border-amber-500/40 text-xs font-bold"
                leftIcon={<Star className="w-4 h-4 fill-amber-500 text-amber-500 shrink-0" />}
              >
                <span>Resolver Só Essenciais</span>
                <span className="px-1.5 py-0.5 rounded-md text-[10px] font-mono bg-amber-500/20 text-amber-900 dark:text-amber-200">
                  {essentialCardsCount}
                </span>
              </Button>

              {/* Botão Embaralhar Flashcards */}
              <Button
                type="button"
                variant={isShuffleEnabled ? 'primary' : 'secondary'}
                size="sm"
                onClick={() => {
                  const next = !isShuffleEnabled;
                  setIsShuffleEnabled(next);
                  try {
                    localStorage.setItem('bancoresidencia_flashcards_shuffle', String(next));
                  } catch { }
                }}
                title={isShuffleEnabled ? 'Embaralhar flashcards está ativado (Clique para ordem fixa)' : 'Ordem fixa dos flashcards (Clique para embaralhar)'}
                className="text-xs font-bold"
                leftIcon={<Shuffle className="w-3.5 h-3.5 shrink-0" />}
              >
                <span className="hidden sm:inline">{isShuffleEnabled ? 'Embaralhar: ON' : 'Embaralhar: OFF'}</span>
              </Button>

              {/* Botão de Adicionar Flashcard */}
              <Button
                type="button"
                size="sm"
                onClick={() => setIsAddCardDrawerOpen(true)}
                className="text-white text-xs font-bold shadow-md"
                style={{
                  backgroundColor: accentConfig.primaryHex,
                  boxShadow: `0 6px 16px -4px ${accentConfig.bgRgba}`
                }}
                leftIcon={<Plus className="w-4 h-4 stroke-[2.5]" />}
              >
                <span className="hidden sm:inline">Adicionar Flashcard</span>
                <span className="sm:hidden">Criar</span>
              </Button>
            </div>
          )}
        </div>

        {/* Faixa Integrada de Continuação (Card 2 Fundido com Altíssima Densidade UX) */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 sm:p-3.5 rounded-2xl bg-zinc-50 dark:bg-zinc-900/60 border border-zinc-200/70 dark:border-zinc-800/60 transition-all hover:border-zinc-300 dark:hover:border-zinc-700">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="w-8 h-8 rounded-xl flex items-center justify-center text-white shrink-0 shadow-2xs"
              style={{ backgroundColor: accentConfig.primaryHex }}
            >
              {mode === 'flashcards' ? (
                <History className="w-4 h-4" />
              ) : (
                <Bookmark className="w-4 h-4" />
              )}
            </div>
            <div className="min-w-0">
              <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 dark:text-zinc-500 block leading-tight">
                {mode === 'flashcards' ? 'Continuar Estudo' : 'Continuar Leitura'}
              </span>
              <span className="font-heading font-bold text-xs sm:text-sm text-zinc-800 dark:text-zinc-200 truncate block">
                {continuationTitle}
              </span>
            </div>
          </div>

          <Button
            type="button"
            size="sm"
            onClick={mode === 'flashcards' ? handleContinueLastSession : handleContinueLastSummary}
            className="w-full sm:w-auto text-xs font-bold text-white shadow-2xs"
            style={{ backgroundColor: accentConfig.primaryHex }}
            leftIcon={
              mode === 'flashcards' ? (
                <Play className="w-3.5 h-3.5 fill-current" />
              ) : (
                <BookOpen className="w-3.5 h-3.5" />
              )
            }
          >
            Continuar
          </Button>
        </div>

        {/* Mini-KPIs embutidos no mesmo card conjunto (quando em Flashcards) */}
        {mode === 'flashcards' && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-zinc-100 dark:border-zinc-800/80">
            <div className="bg-zinc-50 dark:bg-zinc-900/60 p-3.5 rounded-2xl border border-zinc-200/70 dark:border-zinc-800/60">
              <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 block">
                Para Hoje
              </span>
              <div className="text-2xl font-black font-mono text-zinc-900 dark:text-zinc-100 mt-0.5">
                {stats.dueToday}
              </div>
              <span className="text-[10px] text-zinc-400 dark:text-zinc-500">
                revisões pendentes
              </span>
            </div>

            <div className="bg-zinc-50 dark:bg-zinc-900/60 p-3.5 rounded-2xl border border-zinc-200/70 dark:border-zinc-800/60">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--primary-color)] block flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-[var(--primary-color)] animate-pulse" />
                Novos Cards
              </span>
              <div className="text-2xl font-black font-mono text-[var(--primary-color)] mt-0.5">
                {stats.newCards}
              </div>
              <span className="text-[10px] text-zinc-400 dark:text-zinc-500">
                aguardando estudo
              </span>
            </div>

            <div className="bg-zinc-50 dark:bg-zinc-900/60 p-3.5 rounded-2xl border border-zinc-200/70 dark:border-zinc-800/60">
              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 block flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3 text-emerald-500" />
                Em Revisão
              </span>
              <div className="text-2xl font-black font-mono text-emerald-600 dark:text-emerald-400 mt-0.5">
                {stats.review}
              </div>
              <span className="text-[10px] text-zinc-400 dark:text-zinc-500">
                consolidados no FSRS
              </span>
            </div>

            <div className="bg-zinc-50 dark:bg-zinc-900/60 p-3.5 rounded-2xl border border-zinc-200/70 dark:border-zinc-800/60">
              <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 block">
                Meta Retenção
              </span>
              <div
                className="text-2xl font-black font-mono mt-0.5"
                style={{ color: accentConfig.primaryHex }}
              >
                {stats.desiredRetention}%
              </div>
              <span className="text-[10px] text-zinc-400 dark:text-zinc-500">
                precisão esperada
              </span>
            </div>
          </div>
        )}

        {/* Mini-KPIs embutidos no mesmo card conjunto (quando em Resumos) */}
        {mode === 'resumos' && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-zinc-100 dark:border-zinc-800/80">
            <div className="bg-zinc-50 dark:bg-zinc-900/60 p-3.5 rounded-2xl border border-zinc-200/70 dark:border-zinc-800/60">
              <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 block">
                Resumos Clínicos
              </span>
              <div className="text-2xl font-black font-mono text-zinc-900 dark:text-zinc-100 mt-0.5">
                {totalFocosCount}
              </div>
              <span className="text-[10px] text-zinc-400 dark:text-zinc-500">
                focos mapeados
              </span>
            </div>

            <div className="bg-zinc-50 dark:bg-zinc-900/60 p-3.5 rounded-2xl border border-zinc-200/70 dark:border-zinc-800/60">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--primary-color)] block flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-[var(--primary-color)] animate-pulse" />
                Temas Oficiais
              </span>
              <div className="text-2xl font-black font-mono text-[var(--primary-color)] mt-0.5">
                {totalTemasCount}
              </div>
              <span className="text-[10px] text-zinc-400 dark:text-zinc-500">
                em 6 especialidades
              </span>
            </div>

            <div className="bg-zinc-50 dark:bg-zinc-900/60 p-3.5 rounded-2xl border border-zinc-200/70 dark:border-zinc-800/60">
              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 block flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3 text-emerald-500" />
                Evidências Oficiais
              </span>
              <div className="text-2xl font-black font-mono text-emerald-600 dark:text-emerald-400 mt-0.5">
                100%
              </div>
              <span className="text-[10px] text-zinc-400 dark:text-zinc-500">
                diretrizes atualizadas
              </span>
            </div>

            <div className="bg-zinc-50 dark:bg-zinc-900/60 p-3.5 rounded-2xl border border-zinc-200/70 dark:border-zinc-800/60">
              <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 block">
                Tempo Médio
              </span>
              <div
                className="text-2xl font-black font-mono mt-0.5"
                style={{ color: accentConfig.primaryHex }}
              >
                5 min
              </div>
              <span className="text-[10px] text-zinc-400 dark:text-zinc-500">
                síntese de alto rendimento
              </span>
            </div>
          </div>
        )}
      </div>

      {/* 2. BARRA DE BUSCA E FILTRO DE ESSENCIAIS LOGO ACIMA DAS ESPECIALIDADES */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-zinc-400 dark:text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              mode === 'flashcards'
                ? 'Buscar flashcards por foco clínico, tema ou pergunta...'
                : 'Buscar resumos clínicos por tema, diretriz ou foco...'
            }
            className="w-full pl-10 pr-24 py-3 rounded-2xl bg-white dark:bg-[#121215] border border-zinc-200 dark:border-zinc-800/80 text-xs sm:text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-zinc-300 dark:focus:ring-zinc-700 shadow-xs transition-all"
          />
          <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-2">
            {searchQuery && (
              <>
                <span className="text-[11px] font-bold text-zinc-500 dark:text-zinc-400 hidden sm:inline">
                  {totalMatchingFocosCount ?? 0} {totalMatchingFocosCount === 1 ? 'resultado' : 'resultados'}
                </span>
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="p-1 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 transition-colors cursor-pointer"
                  title="Limpar busca"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </>
            )}
          </div>
        </div>

        {mode === 'flashcards' && (
          <button
            type="button"
            onClick={() => setFilterEssentialOnly((prev) => !prev)}
            className={`px-4 py-3 rounded-2xl text-xs font-bold transition-all border flex items-center justify-center gap-2 cursor-pointer shadow-xs whitespace-nowrap shrink-0 active:scale-98 ${filterEssentialOnly
              ? 'bg-amber-500/15 border-amber-500/40 text-amber-700 dark:text-amber-300 ring-2 ring-amber-500/20'
              : 'bg-white dark:bg-[#121215] border-zinc-200 dark:border-zinc-800/80 text-zinc-600 dark:text-zinc-400 hover:border-zinc-300 dark:hover:border-zinc-700'
              }`}
            title="Alternar entre ver todos os flashcards ou apenas os essenciais de alta incidência"
          >
            <Star className={`w-4 h-4 ${filterEssentialOnly ? 'fill-amber-500 text-amber-500' : 'text-zinc-400'}`} />
            <span>{filterEssentialOnly ? 'Filtro: Só Essenciais Ativo' : 'Filtrar Só Essenciais'}</span>
            <span className="px-1.5 py-0.5 rounded-md text-[10px] font-mono bg-amber-500/20 text-amber-900 dark:text-amber-200">
              {essentialCardsCount}
            </span>
          </button>
        )}
      </div>

      {/* 3. ESPECIALIDADES MÉDICAS EM CARDS (UM EMBAIXO DO OUTRO) */}
      {normalizedQuery && totalMatchingFocosCount === 0 ? (
        <div className="p-8 text-center rounded-2xl bg-white dark:bg-[#121215] border border-zinc-200 dark:border-zinc-800/80 space-y-3">
          <Search className="w-8 h-8 text-zinc-400 mx-auto" />
          <p className="text-sm font-bold text-zinc-800 dark:text-zinc-200">
            Nenhum {mode === 'flashcards' ? 'flashcard' : 'resumo'} encontrado para &ldquo;{searchQuery}&rdquo;
          </p>
          <p className="text-xs text-zinc-500">
            Tente buscar por outro termo médico, foco clínico ou especialidade.
          </p>
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            className="px-4 py-2 rounded-xl text-xs font-bold text-white shadow-xs cursor-pointer hover:opacity-95 transition-all"
            style={{ backgroundColor: accentConfig.primaryHex }}
          >
            Limpar busca
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {SPECIALTY_CONFIGS.map((spec) => {
            const hNode = clinicalHierarchy.find(
              (h) =>
                h.especialidade.toLowerCase() === spec.name.toLowerCase() ||
                (spec.name === 'Cirurgia Geral' && h.especialidade === 'Cirurgia') ||
                (spec.name === 'Cirurgia' && h.especialidade === 'Cirurgia')
            );

            const temasList = hNode?.temas || [];

            // Filtra temas que possuem focos correspondentes ou cujo tema dá match
            const filteredTemas = temasList
              .map((tem) => {
                const matchingFocos = tem.focos.filter((foc) =>
                  focoMatchesSearch(spec.name, tem.tema, foc.foco)
                );
                const isTemaMatch =
                  !normalizedQuery ||
                  normalizeText(tem.tema).includes(normalizedQuery) ||
                  matchingFocos.length > 0;
                return {
                  ...tem,
                  matchingFocos:
                    !normalizedQuery || normalizeText(tem.tema).includes(normalizedQuery)
                      ? tem.focos
                      : matchingFocos,
                  isTemaMatch
                };
              })
              .filter((tem) => tem.isTemaMatch && tem.matchingFocos.length > 0);

            if (normalizedQuery && filteredTemas.length === 0) {
              return null;
            }

            const isExpanded = normalizedQuery
              ? true
              : Boolean(expandedSpecialties[spec.name]);
            const isSpecSelected = selectedSpecialties.has(spec.name);
            const Icon = spec.icon;

            return (
              <div
                key={spec.id}
                className={`rounded-2xl border transition-all overflow-hidden ${isExpanded
                  ? 'bg-white dark:bg-[#121215] border-zinc-300 dark:border-zinc-700 shadow-sm'
                  : 'bg-white dark:bg-[#121215] border-zinc-200 dark:border-zinc-800/80 hover:border-zinc-300 dark:hover:border-zinc-700'
                  }`}
              >
                {/* Linha da Especialidade: Apenas Ícone + Nome (Sem texto embaixo, sem badge de contagem) */}
                <div
                  onClick={() => toggleSpecialtyExpand(spec.name)}
                  className="p-4 sm:p-5 flex items-center justify-between gap-4 cursor-pointer select-none transition-colors hover:bg-zinc-50/60 dark:hover:bg-zinc-900/40"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    {/* Checkbox para selecionar especialidade inteira (multi-seleção) */}
                    {mode === 'flashcards' && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleSpecialtySelection(spec.name);
                        }}
                        className={`w-5 h-5 rounded-md border flex items-center justify-center transition-all cursor-pointer shrink-0 ${isSpecSelected
                          ? 'text-white shadow-2xs'
                          : 'border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:border-zinc-400'
                          }`}
                        style={{
                          backgroundColor: isSpecSelected ? accentConfig.primaryHex : undefined,
                          borderColor: isSpecSelected ? accentConfig.primaryHex : undefined
                        }}
                      >
                        {isSpecSelected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                      </button>
                    )}

                    <div
                      className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${spec.bgLight} ${spec.bgDark} ${spec.borderLight} ${spec.borderDark} border`}
                    >
                      <Icon className={`w-5 h-5 ${spec.accentText}`} />
                    </div>

                    <h3 className="font-heading font-black text-base sm:text-lg text-zinc-900 dark:text-zinc-100 leading-tight truncate">
                      {spec.name}
                    </h3>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <div className="p-1 rounded-lg text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200">
                      {isExpanded ? (
                        <ChevronDown className="w-5 h-5" />
                      ) : (
                        <ChevronRight className="w-5 h-5" />
                      )}
                    </div>
                  </div>
                </div>

                {/* Conteúdo Expandido da Especialidade: Temas e Focos */}
                {isExpanded && (
                  <div className="border-t border-zinc-100 dark:border-zinc-800 p-4 sm:p-5 bg-zinc-50/50 dark:bg-[#15151a]/50 space-y-2">
                    {filteredTemas.map((tem) => {
                      const temaKey = `${spec.name}:::${tem.tema}`;
                      const isTemaExpanded = normalizedQuery
                        ? true
                        : Boolean(expandedTemas[temaKey]);
                      const isTemaSelected = selectedTemas.has(temaKey);
                      const temaCards = getCardsForTema(spec.name, tem.tema);

                      return (
                        <div
                          key={tem.tema}
                          className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#121215] overflow-hidden"
                        >
                          {/* Linha do Tema */}
                          <div
                            onClick={() => toggleTemaExpand(spec.name, tem.tema)}
                            className={`p-3 flex items-center justify-between gap-3 transition-colors cursor-pointer select-none ${isTemaSelected
                              ? 'bg-zinc-100/90 dark:bg-zinc-800/80'
                              : 'hover:bg-zinc-50 dark:hover:bg-zinc-900/60'
                              }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              {/* Checkbox para selecionar o Tema (Multi-seleção como nas questões) */}
                              {mode === 'flashcards' && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    toggleTemaSelection(spec.name, tem.tema);
                                  }}
                                  className={`w-4 h-4 rounded-md border flex items-center justify-center transition-all cursor-pointer shrink-0 ${isTemaSelected
                                    ? 'text-white shadow-2xs'
                                    : 'border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:border-zinc-400'
                                    }`}
                                  style={{
                                    backgroundColor: isTemaSelected
                                      ? accentConfig.primaryHex
                                      : undefined,
                                    borderColor: isTemaSelected
                                      ? accentConfig.primaryHex
                                      : undefined
                                  }}
                                >
                                  {isTemaSelected && <Check className="w-3 h-3 stroke-[3]" />}
                                </button>
                              )}

                              {/* Chevron para expandir Focos */}
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  toggleTemaExpand(spec.name, tem.tema);
                                }}
                                className="p-1 rounded text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
                              >
                                {isTemaExpanded ? (
                                  <ChevronDown className="w-3.5 h-3.5" />
                                ) : (
                                  <ChevronRight className="w-3.5 h-3.5" />
                                )}
                              </button>

                              <span className="font-heading font-bold text-xs sm:text-sm text-zinc-900 dark:text-zinc-100 truncate">
                                {tem.tema}
                              </span>
                            </div>

                            {/* Lado Direito do Tema: Apenas o Número (sem a palavra 'cards', sem botão play) */}
                            <div className="flex items-center gap-2 shrink-0">
                              <span className="px-2 py-0.5 rounded-md text-xs font-mono font-semibold text-zinc-600 dark:text-zinc-400 bg-zinc-100 dark:bg-zinc-800">
                                {mode === 'flashcards' ? temaCards.length : tem.matchingFocos.length}
                              </span>
                            </div>
                          </div>

                          {/* Focos do Tema (Em Resumos: 2 Colunas com Cards ricos como estava antes; Em Flashcards: checklist compacta) */}
                          {isTemaExpanded && tem.matchingFocos.length > 0 && (
                            mode === 'resumos' ? (
                              <div className="p-3 sm:p-5 border-t border-zinc-100 dark:border-zinc-800/80 bg-zinc-50/50 dark:bg-zinc-900/25">
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 sm:gap-4">
                                  {tem.matchingFocos.map((foc) => {
                                    const existingMat =
                                      allStudyMaterials.find(
                                        (m) =>
                                          normalizeText(m.focus) === normalizeText(foc.foco) ||
                                          normalizeText(m.focus).includes(normalizeText(foc.foco)) ||
                                          normalizeText(foc.foco).includes(normalizeText(m.focus))
                                      ) ||
                                      allStudyMaterials.find(
                                        (m) => m.theme && normalizeText(m.theme) === normalizeText(tem.tema) && !m.focus
                                      );

                                    const focoCards = getCardsForFoco(
                                      spec.name,
                                      tem.tema,
                                      foc.foco
                                    );

                                    const snippet =
                                      existingMat?.summarySnippet ||
                                      `Síntese clínica e condutas padrão-ouro para ${foc.foco} nas principais bancas de residência médica.`;

                                    const keyPoints =
                                      existingMat?.keyPoints && existingMat.keyPoints.length > 0
                                        ? existingMat.keyPoints
                                        : [
                                          `Critérios diagnósticos, estratificação de gravidade e triagem.`,
                                          `Protocolos de conduta imediata e armadilhas de prova.`
                                        ];

                                    const readTime = existingMat?.readTimeMinutes || 5;
                                    const badgeText = existingMat?.guidelineBadge || 'Diretriz Oficial';

                                    return (
                                      <div
                                        key={foc.foco}
                                        className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#121215] border border-zinc-200/90 dark:border-zinc-800/90 shadow-xs flex flex-col justify-between space-y-3.5 hover:border-zinc-300 dark:hover:border-zinc-700 hover:shadow-md transition-all group"
                                      >
                                        <div className="space-y-2.5">
                                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                                            <span className="px-2 py-0.5 rounded-md font-semibold bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 text-[11px] truncate max-w-[180px]">
                                              {tem.tema}
                                            </span>
                                            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600 dark:text-emerald-400 shrink-0">
                                              <CheckCircle2 className="w-3 h-3" />
                                              <span>{badgeText}</span>
                                            </span>
                                          </div>

                                          <h4 className="text-sm sm:text-base font-heading font-black text-zinc-900 dark:text-zinc-100 leading-snug group-hover:text-[var(--primary-color)] transition-colors">
                                            {foc.foco}
                                          </h4>

                                          <p className="text-xs text-zinc-600 dark:text-zinc-400 line-clamp-2 leading-relaxed">
                                            {snippet}
                                          </p>

                                          {keyPoints && keyPoints.length > 0 && (
                                            <div className="pt-0.5 space-y-1">
                                              {keyPoints.slice(0, 2).map((kp, idx) => (
                                                <div
                                                  key={idx}
                                                  className="flex items-start gap-1.5 text-[11px] text-zinc-500 dark:text-zinc-400"
                                                >
                                                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0 mt-1" />
                                                  <span className="truncate">{kp}</span>
                                                </div>
                                              ))}
                                            </div>
                                          )}
                                        </div>

                                        <div className="pt-3 border-t border-zinc-100 dark:border-zinc-800/80 flex items-center justify-between text-xs gap-2">
                                          <span className="flex items-center gap-1 text-zinc-400 text-[11px] shrink-0">
                                            <Clock className="w-3 h-3" />
                                            <span>{readTime} min de leitura</span>
                                          </span>

                                          <div className="flex items-center gap-2">
                                            <button
                                              type="button"
                                              onClick={() =>
                                                handleOpenFocoSummary(
                                                  spec.name,
                                                  tem.tema,
                                                  foc.foco
                                                )
                                              }
                                              className="px-3 py-1.5 rounded-xl text-xs font-bold text-zinc-700 dark:text-zinc-300 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors cursor-pointer inline-flex items-center gap-1.5 shadow-2xs"
                                            >
                                              <BookOpen className="w-3.5 h-3.5 text-[var(--primary-color)]" />
                                              <span>Ler Resumo</span>
                                            </button>

                                            {focoCards.length > 0 && (
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  handleStartStudy(
                                                    focoCards,
                                                    `Prática: ${foc.foco}`
                                                  )
                                                }
                                                className="px-3 py-1.5 rounded-xl text-xs font-bold text-white shadow-xs cursor-pointer hover:opacity-95 transition-all inline-flex items-center gap-1.5"
                                                style={{ backgroundColor: accentConfig.primaryHex }}
                                                title={`Praticar ${focoCards.length} flashcards deste foco`}
                                              >
                                                <Play className="w-3 h-3 fill-current" />
                                                <span>Cards ({focoCards.length})</span>
                                              </button>
                                            )}
                                          </div>
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            ) : (
                              <div className="pl-6 sm:pl-8 pr-3 py-2 space-y-1.5 border-t border-zinc-100 dark:border-zinc-800/80 bg-zinc-50/50 dark:bg-zinc-900/30">
                                {tem.matchingFocos.map((foc) => {
                                  const focoKey = `${spec.name}:::${tem.tema}:::${foc.foco}`;
                                  const isFocoSelected = selectedFocos.has(focoKey);
                                  const focoCards = getCardsForFoco(
                                    spec.name,
                                    tem.tema,
                                    foc.foco
                                  );

                                  return (
                                    <div
                                      key={foc.foco}
                                      className={`p-2.5 rounded-lg border border-zinc-200/60 dark:border-zinc-800/60 bg-white dark:bg-[#121215] flex items-center justify-between gap-3 transition-colors ${isFocoSelected
                                        ? 'bg-zinc-100/90 dark:bg-zinc-800'
                                        : 'hover:bg-zinc-50 dark:hover:bg-zinc-900/40'
                                        }`}
                                    >
                                      <div className="flex items-center gap-2 flex-1 min-w-0">
                                        <button
                                          type="button"
                                          onClick={() =>
                                            toggleFocoSelection(
                                              spec.name,
                                              tem.tema,
                                              foc.foco
                                            )
                                          }
                                          className={`w-4 h-4 rounded-md border flex items-center justify-center transition-all cursor-pointer shrink-0 ${isFocoSelected
                                            ? 'text-white shadow-2xs'
                                            : 'border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:border-zinc-400'
                                            }`}
                                          style={{
                                            backgroundColor: isFocoSelected
                                              ? accentConfig.primaryHex
                                              : undefined,
                                            borderColor: isFocoSelected
                                              ? accentConfig.primaryHex
                                              : undefined
                                          }}
                                        >
                                          {isFocoSelected && (
                                            <Check className="w-3 h-3 stroke-[3]" />
                                          )}
                                        </button>

                                        <span className="font-medium text-xs text-zinc-800 dark:text-zinc-200 truncate">
                                          {foc.foco}
                                        </span>
                                      </div>

                                      {/* No modo Flashcards: apenas o número de cards deste foco */}
                                      <div className="flex items-center gap-2 shrink-0">
                                        <span className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400 px-1.5 py-0.2 rounded bg-zinc-100 dark:bg-zinc-800">
                                          {focoCards.length}
                                        </span>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            )
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* 4. BARRA FLUTUANTE DE ESTUDO MULTI-SELEÇÃO (QUANDO ITENS SÃO SELECIONADOS) */}
      {mode === 'flashcards' && totalSelectionCount > 0 && (
        <div className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] md:bottom-6 left-1/2 -translate-x-1/2 z-45 bg-zinc-900/95 dark:bg-zinc-800/95 text-white backdrop-blur-md px-3.5 sm:px-5 py-2.5 sm:py-3 rounded-2xl shadow-2xl border border-zinc-700/60 flex flex-wrap items-center justify-between sm:justify-center gap-2.5 sm:gap-4 animate-in slide-in-from-bottom-5 duration-200 w-[calc(100vw-24px)] sm:w-auto max-w-xl">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
            <span className="text-xs sm:text-sm font-bold whitespace-nowrap">
              {totalSelectionCount}{' '}
              {totalSelectionCount === 1 ? 'item selecionado' : 'itens selecionados'} •{' '}
              {selectedCardsList.length} flashcards
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleClearSelections}
              className="px-3 py-1.5 rounded-xl text-xs font-semibold text-zinc-400 hover:text-white transition-colors cursor-pointer"
            >
              Limpar
            </button>

            {selectedCardsList.some((c) => c.priority === 'essential') && (
              <button
                type="button"
                onClick={() =>
                  handleStartStudy(
                    selectedCardsList.filter((c) => c.priority === 'essential'),
                    `Essenciais Selecionados (${selectedCardsList.filter((c) => c.priority === 'essential').length} cards)`,
                    true
                  )
                }
                className="px-3 py-2 rounded-xl text-xs font-bold bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 transition-all inline-flex items-center gap-1.5 cursor-pointer shadow-xs active:scale-95"
                title="Estudar somente os cards essenciais dos itens selecionados"
              >
                <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                <span className="hidden sm:inline">Só Essenciais</span>
                <span>({selectedCardsList.filter((c) => c.priority === 'essential').length})</span>
              </button>
            )}

            <button
              type="button"
              disabled={selectedCardsList.length === 0}
              onClick={() =>
                handleStartStudy(
                  selectedCardsList,
                  `Estudo Selecionado (${selectedCardsList.length} cards)`
                )
              }
              className="px-4 py-2 rounded-xl text-xs sm:text-sm font-bold text-white shadow-md cursor-pointer hover:opacity-95 transition-all inline-flex items-center gap-2 disabled:opacity-50"
              style={{ backgroundColor: accentConfig.primaryHex }}
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Estudar Selecionados ({selectedCardsList.length})</span>
            </button>
          </div>
        </div>
      )}

      <AddFlashcardDrawer
        isOpen={isAddCardDrawerOpen}
        initialDeckId={activeDeckIdForNewCard}
        onClose={() => setIsAddCardDrawerOpen(false)}
        onCardSaved={(_saved, deckName) => {
          setAllFlashcards(flashcardsService.getFlashcards({ userId: user?.id }));
          setHeatmapRefreshKey((k) => k + 1);
          showCreationToast(deckName);
        }}
      />
    </div>
  );
};
