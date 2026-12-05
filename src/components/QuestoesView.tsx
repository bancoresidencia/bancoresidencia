'use client';

import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Clock,
  Timer,
  Play,
  Pause,
  Plus,
  Bookmark,
  CheckCircle2,
  Check,
  AlertCircle,
  Highlighter,
  Strikethrough,
  Type,
  Keyboard,
  SlidersHorizontal,
  ChevronDown,
  Flag,
  EyeOff,
  FileText,
  ListOrdered
} from 'lucide-react';
import {
  Question,
  AdvancedFilterState,
  UserAnswerItem,
  StudyModalidade
} from '@/types';
import { AdvancedQuestionFilters } from '@/components/AdvancedQuestionFilters';
import { HippocampusLoading } from '@/components/HippocampusLoading';
import { QuestionSessionTransition } from '@/components/QuestionSessionTransition';
import { QuestionCard, HighlighterColor, HIGHLIGHTER_COLORS } from '@/components/QuestionCard';
import { SessionPerformanceView } from '@/components/SessionPerformanceView';
import { CreateCadernoModal } from '@/components/CreateCadernoModal';
import { ReportIssueDrawer } from '@/components/ReportIssueDrawer';
import { KeyboardShortcutsModal } from '@/components/KeyboardShortcutsModal';
import { BackArrowButton } from '@/components/ui/BackArrowButton';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/context/ThemeContext';
import { useSubscription } from '@/context/SubscriptionContext';
import { useStudentData } from '@/context/StudentDataContext';
import { useStudyTimer } from '@/context/StudyTimerContext';
import { useImmersiveMode } from '@/context/ImmersiveModeContext';
import { deduceStudyTaxonomy } from '@/utils/taxonomyDeduction';
import {
  fetchQuestionsFromSupabase,
  fetchQuestionIdsForListCriteria
} from '@/services/questionService';
import { fetchStudyQuestionsCount } from '@/services/studyQuestionClient';
import {
  prefetchQuestionResolutions,
  registerSessionTicketsFromResult
} from '@/services/resolutionCache';
import { getSupabaseInstitutionName } from '@/utils/institutionResolver';

function createEmptyFilters(): AdvancedFilterState {
  return {
    search: '',
    modalidades: ['Acesso Direto'],
    especialidades: [],
    temas: [],
    focos: [],
    subfocos: [],
    subSubfocos: [],
    instituicoes: [],
    anos: [],
    tipoProva: [],
    status: 'Todas',
    dificuldade: 'Todas',
    tipoQuestao: 'Todas',
    ocultarAnuladasErro: false,
    ocultarRevisadas: false,
    apenasComentadas: true,
    ultimos5Anos: false,
    aleatorizar: false
  };
}

export const QuestoesView: React.FC = () => {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useAuth();
  const { accentConfig } = useTheme();
  const {
    plan,
    isAdmin,
    canSolveQuestion,
    incrementDailyCount,
    openUpgradeModal
  } = useSubscription();

  const {
    userAnswers,
    sessionAnswers,
    recordAnswer,
    lists,
    activeListId,
    setActiveListId,
    folders,
    createFolder,
    ensureSessionsFolder,
    createListWithFilters,
    addQuestionToFolder,
    fontSize,
    setFontSize,
    bookmarkedQuestionIds,
    toggleBookmark
  } = useStudentData();

  // Integração com o Relógio de Estudos (Zero-Touch - Fonte Única da Verdade)
  const {
    startQuestionSession,
    recordQuestionAnswer,
    autoFinishQuestionSession,
    pauseTimer,
    resumeTimer,
    status: timerStatus,
    elapsedSeconds
  } = useStudyTimer();

  // Modo do Banco: 'filtros' | 'resolucao' | 'resultado'
  const initialMode = searchParams.get('mode') === 'resolucao' ? 'resolucao' : 'filtros';
  const [bancoMode, setBancoMode] = useState<'resolucao' | 'filtros' | 'resultado'>(initialMode);
  const { setIsImmersiveSolving } = useImmersiveMode();
  const [isMobileToolbarExpanded, setIsMobileToolbarExpanded] = useState(false);

  // Modo de Exibição de Resolução: Paginado (1 questão por vez) vs Rolamento Contínuo (scroll de prova)
  const [viewLayout, setViewLayout] = useState<'paginated' | 'scroll'>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('hippocampus_study_view_layout');
      if (saved === 'scroll' || saved === 'paginated') return saved;
    }
    return 'paginated';
  });

  const handleToggleViewLayout = useCallback((layout: 'paginated' | 'scroll') => {
    setViewLayout(layout);
    if (typeof window !== 'undefined') {
      localStorage.setItem('hippocampus_study_view_layout', layout);
    }
  }, []);

  // Inicializa filtros a partir de query params (se houver), exceto quando aberto por examId
  const [advancedFilters, setAdvancedFilters] = useState<AdvancedFilterState>(() => {
    const empty = createEmptyFilters();
    if (searchParams.get('examId')) {
      return empty;
    }

    const search = searchParams.get('search') || searchParams.get('q') || '';
    const espParam = searchParams.get('especialidade');
    const temaParam = searchParams.get('tema');
    const focoParam = searchParams.get('foco');
    const subfocoParam = searchParams.get('subfoco');
    const subSubfocoParam = searchParams.get('subSubfoco') || searchParams.get('sub_subfoco');
    const instParam = searchParams.get('instituicao');
    const anoParam = searchParams.get('ano');
    const modParam = searchParams.get('modalidade');

    let initialModalidades: StudyModalidade[] = empty.modalidades;
    if (modParam) {
      if (modParam === 'r_plus' || modParam === 'R+') initialModalidades = ['R+'];
      else if (modParam === 'revalida' || modParam === 'Revalida') initialModalidades = ['Revalida'];
      else if (modParam === 'titulo' || modParam.startsWith('Título')) initialModalidades = ['Título de Especialista'];
      else if (modParam === 'Acesso Direto' || modParam === 'acesso_direto') initialModalidades = ['Acesso Direto'];
    }

    const resolvedInst = instParam ? getSupabaseInstitutionName(instParam) : null;

    return {
      ...empty,
      search,
      modalidades: initialModalidades,
      especialidades: espParam ? [espParam] : [],
      temas: temaParam ? [temaParam] : [],
      focos: focoParam ? [focoParam] : [],
      subfocos: subfocoParam ? [subfocoParam] : [],
      subSubfocos: subSubfocoParam ? [subSubfocoParam] : [],
      instituicoes: resolvedInst ? [resolvedInst] : (instParam ? [instParam] : []),
      anos: anoParam ? [parseInt(anoParam, 10)] : []
    };
  });

  const [sessionQuestionIds, setSessionQuestionIds] = useState<string[] | null>(null);
  const [sessionQuestionLimit, setSessionQuestionLimit] = useState<number | null>(null);
  const [questionsPage, setQuestionsPage] = useState<number>(1);
  const [supabaseQuestions, setSupabaseQuestions] = useState<Question[]>([]);
  const [totalSupabaseCount, setTotalSupabaseCount] = useState<number | null>(null);
  const [questionLoadError, setQuestionLoadError] = useState(false);
  const [questionReload, setQuestionReload] = useState(0);
  const [isLoadingSupabase, setIsLoadingSupabase] = useState<boolean>(true);
  const isFirstLoadRef = useRef(true);
  const lastPrefetchedPageRef = useRef(1);
  const latestSessionTicketRef = useRef<string | undefined>(undefined);
  const isSimulado = searchParams.get('mode') === 'simulado' || searchParams.get('simulado') === 'true' || searchParams.get('tab') === 'simulados';

  // Índice da questão atual
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState<number>(0);

  // Lê lista ativa, IDs explícitos ou caderno de prova oficial dos parâmetros da URL
  useEffect(() => {
    const listIdParam = searchParams.get('listId');
    const idsParam = searchParams.get('ids');
    const examIdParam = searchParams.get('examId');

    if (listIdParam) {
      setSessionQuestionIds(null);
      setActiveListId(listIdParam);
      setCurrentQuestionIndex(0);
      setBancoMode('resolucao');
    } else if (idsParam) {
      const parsedIds = idsParam
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      if (parsedIds.length > 0) {
        setActiveListId(null);
        setSessionQuestionIds(parsedIds);
        setSessionQuestionLimit(parsedIds.length);
        setCurrentQuestionIndex(0);
        setBancoMode('resolucao');
      }
    } else if (examIdParam) {
      // Carregar questões em sequência oficial do caderno certificado
      const controller = new AbortController();
      fetch(`/api/exams/${encodeURIComponent(examIdParam)}`, { signal: controller.signal })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (data?.success && data.exam?.question_ids?.length > 0) {
            setActiveListId(null);
            setSessionQuestionIds(data.exam.question_ids);
            setSessionQuestionLimit(data.exam.question_ids.length);
            setCurrentQuestionIndex(0);
            setBancoMode('resolucao');
          }
        })
        .catch(() => { });
      return () => controller.abort();
    }
  }, [searchParams, setActiveListId]);

  // Sincroniza filtros caso haja mudança em query params (ex: navegação com subfoco ou sub-subfoco)
  useEffect(() => {
    const examIdParam = searchParams.get('examId');
    const espParam = searchParams.get('especialidade');
    const temaParam = searchParams.get('tema');
    const focoParam = searchParams.get('foco');
    const subfocoParam = searchParams.get('subfoco');
    const subSubfocoParam = searchParams.get('subSubfoco') || searchParams.get('sub_subfoco');
    const instParam = searchParams.get('instituicao');
    const anoParam = searchParams.get('ano');
    const modParam = searchParams.get('modalidade');
    const searchParam = searchParams.get('search') || searchParams.get('q');
    const modeParam = searchParams.get('mode');

    let mappedModalidades: StudyModalidade[] | undefined;
    if (modParam) {
      if (modParam === 'r_plus' || modParam === 'R+') mappedModalidades = ['R+'];
      else if (modParam === 'revalida' || modParam === 'Revalida') mappedModalidades = ['Revalida'];
      else if (modParam === 'titulo' || modParam.startsWith('Título')) mappedModalidades = ['Título de Especialista'];
      else if (modParam === 'Acesso Direto' || modParam === 'acesso_direto') mappedModalidades = ['Acesso Direto'];
    }

    const resolvedInst = instParam ? getSupabaseInstitutionName(instParam) : null;

    if (!examIdParam && (espParam || temaParam || focoParam || subfocoParam || subSubfocoParam || instParam || anoParam || modParam || searchParam)) {
      setAdvancedFilters((prev) => ({
        ...prev,
        modalidades: mappedModalidades || prev.modalidades,
        especialidades: espParam ? [espParam] : prev.especialidades,
        temas: temaParam ? [temaParam] : prev.temas,
        focos: focoParam ? [focoParam] : prev.focos,
        subfocos: subfocoParam ? [subfocoParam] : prev.subfocos,
        subSubfocos: subSubfocoParam ? [subSubfocoParam] : (prev.subSubfocos || []),
        instituicoes: resolvedInst ? [resolvedInst] : (instParam ? [instParam] : prev.instituicoes),
        anos: anoParam ? [parseInt(anoParam, 10)] : prev.anos,
        search: searchParam !== null && searchParam !== undefined ? searchParam : prev.search
      }));
    }

    if (modeParam === 'resolucao') {
      setBancoMode('resolucao');
    } else if (modeParam === 'filtros') {
      setBancoMode('filtros');
    }
  }, [searchParams]);



  // Temporizador individual da questão ativa
  const [questionTimer, setQuestionTimer] = useState<number>(0);
  const [isTimerVisible, setIsTimerVisible] = useState<boolean>(true);

  // Sincroniza filtros ativos para dedução taxonômica imediata
  const advancedFiltersRef = useRef(advancedFilters);
  useEffect(() => {
    advancedFiltersRef.current = advancedFilters;
  }, [advancedFilters]);

  // Função canônica para iniciar a sessão de estudos com taxonomia deduzida
  const handleStartStudySession = useCallback((overrideFilters?: AdvancedFilterState) => {
    const filtersToUse = overrideFilters || advancedFiltersRef.current;
    const deducedTaxonomy = deduceStudyTaxonomy(filtersToUse);
    startQuestionSession(deducedTaxonomy, isSimulado ? 'simulado' : 'questoes');
    setQuestionTimer(0);
  }, [isSimulado, startQuestionSession]);

  // Transições seguras de saída de resolução com salvamento automático e reset de filtros/URL
  const handleReturnToFilters = useCallback(() => {
    autoFinishQuestionSession();
    const emptyFilters = createEmptyFilters();
    setAdvancedFilters(emptyFilters);
    advancedFiltersRef.current = emptyFilters;
    setTotalSupabaseCount(null);
    setSupabaseQuestions([]);
    setActiveListId(null);
    setSessionQuestionIds(null);
    setSessionQuestionLimit(null);
    lastPrefetchedPageRef.current = 1;
    setQuestionsPage(1);
    setCurrentQuestionIndex(0);
    setBancoMode('filtros');
    if (searchParams.toString().length > 0) {
      router.replace('/questoes', { scroll: false });
    }
  }, [autoFinishQuestionSession, router, searchParams, setActiveListId]);

  const handleFinishToResults = useCallback(() => {
    autoFinishQuestionSession();
    setBancoMode('resultado');
  }, [autoFinishQuestionSession]);

  // Se o aluno entrou direto pela URL em modo de resolução e o relógio está parado
  useEffect(() => {
    if (initialMode === 'resolucao' && timerStatus === 'idle') {
      handleStartStudySession();
    }
  }, [initialMode, timerStatus, handleStartStudySession]);

  // Encerramento garantido e resiliente exclusivamente na desmontagem do componente (saída da tela/rota)
  const autoFinishRef = useRef(autoFinishQuestionSession);
  useEffect(() => {
    autoFinishRef.current = autoFinishQuestionSession;
  }, [autoFinishQuestionSession]);

  useEffect(() => {
    return () => {
      // Disparo estrito apenas quando o QuestoesView for desmontado da árvore de componentes
      autoFinishRef.current();
    };
  }, []); // Array estritamente vazio para não disparar limpezas fantasmas em renders intermediários

  // Contagem do tempo exclusivamente na questão individual (enquanto bancoMode === 'resolucao' e sessão 'running')
  useEffect(() => {
    if (bancoMode !== 'resolucao' || timerStatus !== 'running') return;

    let interval: NodeJS.Timeout | null = null;
    let lastTick = Date.now();

    const handleVisibility = () => {
      lastTick = Date.now();
    };
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibility);
    }

    interval = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      const now = Date.now();
      const delta = Math.round((now - lastTick) / 1000);
      lastTick = now;
      const inc = delta > 0 && delta <= 5 ? delta : 1;
      setQuestionTimer((prev) => prev + inc);
    }, 1000);

    return () => {
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibility);
      }
      if (interval) clearInterval(interval);
    };
  }, [bancoMode, timerStatus]);

  // Ferramentas de leitura e marca-texto (6 cores)
  const [activeHighlighterColor, setActiveHighlighterColor] = useState<HighlighterColor>('yellow');
  const [isTopHighlighterMenuOpen, setIsTopHighlighterMenuOpen] = useState<boolean>(false);
  const topHighlighterMenuRef = useRef<HTMLDivElement>(null);

  // Menu retrátil de tamanho de fonte na barra superior
  const [isTopFontSizeMenuOpen, setIsTopFontSizeMenuOpen] = useState<boolean>(false);
  const topFontSizeMenuRef = useRef<HTMLDivElement>(null);

  // Tachador / Riscar texto e Régua de questões
  const [isStrikethroughActive, setIsStrikethroughActive] = useState<boolean>(false);
  const [isQuestionSequenceOpen, setIsQuestionSequenceOpen] = useState<boolean>(false);

  // Referências para acompanhamento suave da régua de questões
  const questionScrollContainerRef = useRef<HTMLDivElement>(null);
  const questionButtonRefs = useRef<(HTMLButtonElement | null)[]>([]);

  // Fecha o dropdown de cores do marca-texto da barra superior ao clicar fora
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-highlighter-menu="true"]')) return;
      if (topHighlighterMenuRef.current && !topHighlighterMenuRef.current.contains(e.target as Node)) {
        setIsTopHighlighterMenuOpen(false);
      }
    };
    if (isTopHighlighterMenuOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isTopHighlighterMenuOpen]);

  // Fecha o dropdown de tamanho de fonte da barra superior ao clicar fora
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-fontsize-menu="true"]')) return;
      if (topFontSizeMenuRef.current && !topFontSizeMenuRef.current.contains(e.target as Node)) {
        setIsTopFontSizeMenuOpen(false);
      }
    };
    if (isTopFontSizeMenuOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isTopFontSizeMenuOpen]);

  // Efeito para a barra de questões acompanhar suavemente a questão atual selecionada
  useEffect(() => {
    if (bancoMode !== 'resolucao') return;
    const targetBtn = questionButtonRefs.current[currentQuestionIndex];
    if (targetBtn) {
      targetBtn.scrollIntoView({
        behavior: 'smooth',
        block: 'nearest',
        inline: 'center'
      });
    }
  }, [bancoMode, currentQuestionIndex]);



  // Reporte de questões e modal de atalhos
  const [reportedQuestionIds, setReportedQuestionIds] = useState<Record<string, boolean>>({});
  const [isReportDrawerOpen, setIsReportDrawerOpen] = useState(false);
  const [questionToReport, setQuestionToReport] = useState<Question | null>(null);
  const [isShortcutsModalOpen, setIsShortcutsModalOpen] = useState(false);

  // Modal de Criação de Caderno
  const [isCreateCadernoModalOpen, setIsCreateCadernoModalOpen] = useState(false);
  const [isCreatingListLoading, setIsCreatingListLoading] = useState(false);
  const [listCreatedToast, setListCreatedToast] = useState<{ title: string; location: string } | null>(null);

  // Transição com Tela de Carregamento para Iniciar Sessão de Questões
  const [sessionTransition, setSessionTransition] = useState<{
    isActive: boolean;
    isFadingOut: boolean;
    questionCount: number;
    filterBadges: string[];
    stepMessage: string;
    progress: number;
    error: string | null;
  }>({
    isActive: false,
    isFadingOut: false,
    questionCount: 0,
    filterBadges: [],
    stepMessage: 'Preparando caderno de questões...',
    progress: 10,
    error: null
  });
  const skipNextQuestionsFetchRef = useRef<boolean>(false);
  const listsRef = useRef(lists);
  useEffect(() => {
    listsRef.current = lists;
  }, [lists]);

  const filteredAnswerRevision = bancoMode === 'filtros'
    && (advancedFilters.status !== 'Todas' || advancedFilters.ocultarRevisadas) ? userAnswers : undefined;

  // Na tela de filtros busca apenas a contagem leve; busca enunciados completos apenas em resolução
  useEffect(() => {
    if (bancoMode === 'resultado') return;

    const controller = new AbortController();
    let isCancelled = false;

    const load = async () => {
      if (skipNextQuestionsFetchRef.current) {
        skipNextQuestionsFetchRef.current = false;
        return;
      }
      setIsLoadingSupabase(true);
      setQuestionLoadError(false);
      try {
        const isExplicitQuestionSet = Boolean(activeListId || (sessionQuestionIds && sessionQuestionIds.length > 0));
        if (bancoMode === 'filtros' && !isExplicitQuestionSet) {
          const total = await fetchStudyQuestionsCount(advancedFilters, controller.signal);
          if (!isCancelled) {
            setTotalSupabaseCount(total);
          }
          return;
        }

        let questionIds: string[] | undefined;
        let effectivePageSize = sessionQuestionLimit ? Math.min(200, sessionQuestionLimit) : 20;

        let activeListFilters: Partial<AdvancedFilterState> | undefined;
        if (activeListId) {
          const currentList = listsRef.current.find((l) => l.id === activeListId);
          if (currentList) {
            if (currentList.questionIds.length > 0) {
              questionIds = currentList.questionIds;
              effectivePageSize = Math.min(200, currentList.questionIds.length);
            } else {
              effectivePageSize = Math.min(200, Math.max(1, currentList.totalQuestions || 20));
              activeListFilters = currentList.filters;
            }
          }
        } else if (sessionQuestionIds && sessionQuestionIds.length > 0) {
          questionIds = sessionQuestionIds;
          effectivePageSize = Math.min(200, sessionQuestionIds.length);
        }

        const res = await fetchQuestionsFromSupabase(
          isExplicitQuestionSet && questionIds ? {} : { ...advancedFilters, ...(activeListFilters || {}) },
          activeListId ? 1 : questionsPage,
          effectivePageSize,
          questionIds,
          controller.signal
        );

        if (!isCancelled) {
          registerSessionTicketsFromResult(res);
          if (res.sessionTicket) {
            latestSessionTicketRef.current = res.sessionTicket;
          }
          if (questionsPage === 1) {
            setSupabaseQuestions(res.questions);
          } else {
            setSupabaseQuestions((prev) => {
              const existing = new Set(prev.map((q) => q.id));
              const additions = res.questions.filter((q) => !existing.has(q.id));
              return [...prev, ...additions];
            });
          }
          setTotalSupabaseCount(res.total);
        }
      } catch (err) {
        if (!isCancelled) {
          setQuestionLoadError(true);
          if (questionsPage === 1 && bancoMode === 'resolucao') {
            setSupabaseQuestions([]);
            setTotalSupabaseCount(0);
          }
          console.error('Erro ao buscar questões:', err);
        }
      } finally {
        if (!isCancelled) setIsLoadingSupabase(false);
      }
    };

    // Carga inicial instantânea (0ms de atraso); debounce apenas na digitação de busca textual
    if (isFirstLoadRef.current) {
      isFirstLoadRef.current = false;
      load();
      return () => {
        isCancelled = true;
        controller.abort();
      };
    }

    const delayMs = advancedFilters.search ? 350 : 50;
    const timer = setTimeout(load, delayMs);
    return () => {
      isCancelled = true;
      controller.abort();
      clearTimeout(timer);
    };
  }, [
    bancoMode,
    advancedFilters,
    activeListId,
    questionsPage,
    sessionQuestionLimit,
    sessionQuestionIds,
    filteredAnswerRevision,
    questionReload
  ]);

  const visibleQuestions = useMemo(() => {
    return supabaseQuestions;
  }, [supabaseQuestions]);

  // Ativa o modo imersivo (oculta a barra superior do AppShell) apenas durante a resolução ativa
  useEffect(() => {
    const isSolving = bancoMode === 'resolucao' && visibleQuestions.length > 0;
    setIsImmersiveSolving(isSolving);
    if (!isSolving) {
      setIsMobileToolbarExpanded(false);
    }
    return () => {
      setIsImmersiveSolving(false);
    };
  }, [bancoMode, visibleQuestions.length, setIsImmersiveSolving]);

  // Auto-Prefetch da próxima página em segundo plano (Pilar 1 da Arquitetura Híbrida)
  // Quando o aluno estiver na questão 14 de 20 (a 6 questões do fim do buffer atual),
  // dispara silenciosamente o carregamento da próxima página para transição em 0ms
  useEffect(() => {
    if (
      !isLoadingSupabase &&
      visibleQuestions.length > 0 &&
      visibleQuestions.length < (totalSupabaseCount ?? 0) &&
      currentQuestionIndex >= visibleQuestions.length - 6 &&
      lastPrefetchedPageRef.current === questionsPage
    ) {
      lastPrefetchedPageRef.current = questionsPage + 1;
      const timer = setTimeout(() => {
        setQuestionsPage((prev) => prev + 1);
      }, 50);
      return () => clearTimeout(timer);
    }
  }, [currentQuestionIndex, visibleQuestions.length, totalSupabaseCount, isLoadingSupabase, questionsPage]);

  // Disparo Imediato em Lote (Abordagem A): pré-carrega gabaritos, justificativas e comentários da lista ativa
  // Blindagem de Segurança (Fase 1 e Fase 2):
  // 1. Desativado em Simulados e Provas Oficiais para impedir consulta de respostas no DevTools antes de responder.
  // 2. Desativado para visitantes e contas Free (apenas Pro/Premium/Admin elegíveis ao lote).
  // 3. Envia o sessionTicket assinado correspondente a cada questão.
  const isEligibleForBatchPrefetch = Boolean(user && (isAdmin || plan === 'pro' || plan === 'premium'));
  useEffect(() => {
    if (bancoMode !== 'resolucao') return;
    if (isSimulado) return;
    if (!isEligibleForBatchPrefetch) return;
    if (supabaseQuestions.length > 0) {
      const ids = supabaseQuestions.map((q) => q.id).filter(Boolean);
      prefetchQuestionResolutions(ids, latestSessionTicketRef.current).catch((err) => {
        console.warn('[QuestoesView] Falha silenciosa no prefetch de resoluções:', err);
      });
    }
  }, [supabaseQuestions, isSimulado, isEligibleForBatchPrefetch, bancoMode]);

  const currentQuestion = visibleQuestions[Math.min(currentQuestionIndex, visibleQuestions.length - 1)];

  // Resposta da questão com verificação de limites
  const handleAnswer = (
    questionId: string,
    selectedLetter: 'A' | 'B' | 'C' | 'D' | 'E' | '',
    isCorrect: boolean,
    extraMetadata?: Partial<UserAnswerItem>
  ) => {
    const isAlreadyAnsweredInSession = Boolean(sessionAnswers[questionId]);
    if (!isAlreadyAnsweredInSession) {
      if (!canSolveQuestion()) {
        openUpgradeModal(null, true);
        return;
      }
      incrementDailyCount();
    }

    const q = supabaseQuestions.find((item) => item.id === questionId);
    const isAnulada = Boolean(q?.isAnulada || q?.correctAnswer === 'ANULADA');
    const finalIsCorrect = isAnulada ? true : isCorrect;

    // Registra acerto/erro na sessão de estudo do relógio em tempo real (apenas na primeira submissão da sessão ou autoavaliação objetiva)
    if (!isAlreadyAnsweredInSession) {
      recordQuestionAnswer(finalIsCorrect);
    }

    recordAnswer(questionId, selectedLetter, finalIsCorrect, {
      difficulty: q?.difficulty || 'Médio',
      specialty: q?.especialidade,
      tema: q?.tema,
      foco: q?.foco,
      subfoco: q?.subfoco,
      sub_subfoco: q?.sub_subfoco || q?.subSubfoco,
      subSubfoco: q?.subSubfoco || q?.sub_subfoco,
      banca: q?.banca,
      year: q?.year,
      code: q?.code,
      ...extraMetadata
    });
  };

  const handleResetFilters = () => {
    const emptyFilters = createEmptyFilters();
    setAdvancedFilters(emptyFilters);
    advancedFiltersRef.current = emptyFilters;
    setTotalSupabaseCount(null);
    setSessionQuestionIds(null);
    lastPrefetchedPageRef.current = 1;
    setQuestionsPage(1);
    setCurrentQuestionIndex(0);
  };

  const formatTimer = (secs: number) => {
    const mins = Math.floor(secs / 60);
    const remaining = secs % 60;
    return `${mins.toString().padStart(2, '0')}:${remaining.toString().padStart(2, '0')}`;
  };

  // Contagem de filtros ativos para exibir badge no botão de Filtros
  const activeFiltersCount = useMemo(() => {
    let count = 0;
    if (advancedFilters.search.trim()) count++;
    if (
      advancedFilters.modalidades.length > 0 &&
      !(
        advancedFilters.modalidades.length === 1 &&
        (advancedFilters.modalidades[0] === 'Acesso Direto' || advancedFilters.modalidades[0] === 'Residência Médica')
      )
    ) {
      count++;
    }
    if (advancedFilters.especialidades.length > 0) count += advancedFilters.especialidades.length;
    if (advancedFilters.temas.length > 0) count += advancedFilters.temas.length;
    if (advancedFilters.focos.length > 0) count += advancedFilters.focos.length;
    if (advancedFilters.subfocos.length > 0) count += advancedFilters.subfocos.length;
    if (advancedFilters.subSubfocos && advancedFilters.subSubfocos.length > 0) count += advancedFilters.subSubfocos.length;
    if (advancedFilters.instituicoes.length > 0) count += advancedFilters.instituicoes.length;
    if (advancedFilters.anos.length > 0) count += advancedFilters.anos.length;
    if (advancedFilters.tipoProva.length > 0) count += advancedFilters.tipoProva.length;
    if (advancedFilters.status !== 'Todas') count++;
    if (advancedFilters.dificuldade !== 'Todas') count++;
    if (advancedFilters.tipoQuestao !== 'Todas') count++;
    if (advancedFilters.ocultarAnuladasErro) count++;
    if (advancedFilters.ocultarRevisadas) count++;
    if (advancedFilters.ultimos5Anos) count++;
    return count;
  }, [advancedFilters]);

  // Navegação e atalhos globais de questões pelo teclado
  useEffect(() => {
    if (bancoMode !== 'resolucao') return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }

      // Modal de criação de flashcards aberto: não dispara atalhos da página por trás
      if (document.querySelector('[data-flashcard-modal="true"]')) return;

      // Atalho Esc ou Alt + ArrowLeft: fecha menus abertos primeiro antes de retornar aos filtros
      if (e.key === 'Escape' || (e.altKey && e.key === 'ArrowLeft')) {
        if (isTopHighlighterMenuOpen) {
          e.preventDefault();
          setIsTopHighlighterMenuOpen(false);
          return;
        }
        if (isTopFontSizeMenuOpen) {
          e.preventDefault();
          setIsTopFontSizeMenuOpen(false);
          return;
        }
        if (isQuestionSequenceOpen) {
          e.preventDefault();
          setIsQuestionSequenceOpen(false);
          return;
        }
        if (!isShortcutsModalOpen && !isReportDrawerOpen && !isCreateCadernoModalOpen) {
          e.preventDefault();
          handleReturnToFilters();
          return;
        }
      }

      // Atalho ? para abrir o modal de atalhos de teclado
      if (e.key === '?' || (e.key === '/' && e.shiftKey)) {
        e.preventDefault();
        setIsShortcutsModalOpen((prev) => !prev);
        return;
      }

      // Atalho Q ou P para alternar a exibição da régua de questões
      if (e.key === 'q' || e.key === 'Q' || e.key === 'p' || e.key === 'P') {
        e.preventDefault();
        setIsQuestionSequenceOpen((prev) => !prev);
        return;
      }

      // Atalho M para menu de marca-texto
      if (e.key === 'm' || e.key === 'M') {
        e.preventDefault();
        setIsTopHighlighterMenuOpen((prev) => !prev);
        return;
      }

      // Atalho S para alternar modo riscar texto (tachado)
      if (e.key === 's' || e.key === 'S') {
        e.preventDefault();
        setIsStrikethroughActive((prev) => !prev);
        window.dispatchEvent(new CustomEvent('apply-strikethrough-selection'));
        return;
      }

      // Atalho B para favoritar a questão atual
      if (e.key === 'b' || e.key === 'B') {
        const currQ = visibleQuestions[Math.min(currentQuestionIndex, visibleQuestions.length - 1)];
        if (currQ) {
          e.preventDefault();
          toggleBookmark(currQ.id);
        }
        return;
      }

      // Atalho R para reportar erro na questão atual
      if (e.key === 'r' || e.key === 'R') {
        const currQ = visibleQuestions[Math.min(currentQuestionIndex, visibleQuestions.length - 1)];
        if (currQ) {
          e.preventDefault();
          setQuestionToReport(currQ);
          setIsReportDrawerOpen(true);
        }
        return;
      }

      // Atalho + ou = para aumentar fonte
      if (e.key === '+' || e.key === '=' || e.key === ']') {
        e.preventDefault();
        setFontSize(fontSize === 'xs' ? 'sm' : fontSize === 'sm' ? 'base' : fontSize === 'base' ? 'lg' : 'xl');
        return;
      }
      // Atalho - ou _ para diminuir fonte
      if (e.key === '-' || e.key === '_' || e.key === '[') {
        e.preventDefault();
        setFontSize(fontSize === 'xl' ? 'lg' : fontSize === 'lg' ? 'base' : fontSize === 'base' ? 'sm' : 'xs');
        return;
      }

      // Navegação anterior: ArrowLeft ou K
      if (e.key === 'ArrowLeft' || e.key === 'k' || e.key === 'K') {
        e.preventDefault();
        setCurrentQuestionIndex((prev) => Math.max(0, prev - 1));
        setQuestionTimer(0);
        return;
      }

      // Navegação próxima: ArrowRight ou J
      if (e.key === 'ArrowRight' || e.key === 'j' || e.key === 'J') {
        e.preventDefault();
        setCurrentQuestionIndex((prev) => {
          if (prev + 1 < visibleQuestions.length) {
            setQuestionTimer(0);
            return prev + 1;
          } else if (visibleQuestions.length < (totalSupabaseCount ?? 0)) {
            setQuestionsPage((p) => p + 1);
            setQuestionTimer(0);
            return prev + 1;
          }
          return prev;
        });
        return;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    bancoMode,
    visibleQuestions,
    totalSupabaseCount,
    currentQuestionIndex,
    fontSize,
    setFontSize,
    isShortcutsModalOpen,
    isReportDrawerOpen,
    isCreateCadernoModalOpen,
    handleReturnToFilters,
    toggleBookmark
  ]);

  const createAutoSession = useCallback(
    async (filters: AdvancedFilterState, questionIds: string[]) => {
      if (!questionIds || questionIds.length === 0) return null;
      try {
        const sessionsFolder = await ensureSessionsFolder();
        const now = new Date();
        const dateStr = now.toLocaleDateString('pt-BR');
        const timeStr = now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
        const title = `Sessão · ${dateStr} ${timeStr}`;
        return await createListWithFilters(
          title,
          sessionsFolder.id,
          questionIds.length,
          filters,
          questionIds
        );
      } catch (err) {
        console.warn('[QuestoesView] Falha ao criar sessão automática:', err);
        return null;
      }
    },
    [ensureSessionsFolder, createListWithFilters]
  );

  // Transição de Alta Performance com Tela de Carregamento para Iniciar Questões
  const handleStartSequentialSolving = async (
    limit?: number,
    quotas?: Record<string, number>,
    explicitFilters?: AdvancedFilterState,
    createListOptions?: { title: string; folderId: string | null }
  ) => {
    const finalLimit = limit ? Math.min(200, Math.max(1, limit)) : 200;
    const activeFilters = explicitFilters || advancedFilters;
    skipNextQuestionsFetchRef.current = true;
    setAdvancedFilters(activeFilters);
    advancedFiltersRef.current = activeFilters;
    setActiveListId(null);
    setSessionQuestionLimit(finalLimit);
    setCurrentQuestionIndex(0);
    setQuestionTimer(0);
    handleStartStudySession(activeFilters);

    // Constrói badges de contexto para a tela de transição
    const badges: string[] = [];
    if (activeFilters.modalidades?.length) badges.push(...activeFilters.modalidades);
    if (activeFilters.especialidades?.length) badges.push(...activeFilters.especialidades);
    if (activeFilters.temas?.length) badges.push(...activeFilters.temas);
    if (activeFilters.instituicoes?.length) badges.push(...activeFilters.instituicoes);
    if (badges.length === 0) badges.push('Geral');

    // Abre imediatamente a tela de carregamento de transição
    setSessionTransition({
      isActive: true,
      isFadingOut: false,
      questionCount: finalLimit,
      filterBadges: badges.slice(0, 4),
      stepMessage: 'Selecionando questões e aplicando cotas...',
      progress: 25,
      error: null
    });

    const startTime = Date.now();
    const MIN_TRANSITION_MS = 280;

    try {
      setIsLoadingSupabase(true);
      const balancedIds = await fetchQuestionIdsForListCriteria(quotas || {}, activeFilters, finalLimit);

      setSessionTransition((prev) => ({
        ...prev,
        stepMessage: 'Carregando enunciados e alternativas...',
        progress: 65
      }));

      // Passo 2: Busca lote de questões completas
      const targetIds = balancedIds;
      const fullRes = await fetchQuestionsFromSupabase(
        activeFilters,
        1,
        finalLimit,
        targetIds
      );

      if (!fullRes.questions || fullRes.questions.length === 0) {
        skipNextQuestionsFetchRef.current = false;
        setSessionTransition((prev) => ({
          ...prev,
          stepMessage: 'Nenhuma questão encontrada.',
          progress: 100,
          error: 'Não encontramos questões para a combinação de filtros selecionada. Tente ampliar as bancas ou temas.'
        }));
        setIsLoadingSupabase(false);
        return;
      }

      // Atualiza o estado das questões e registra os tickets desta sessão
      registerSessionTicketsFromResult(fullRes);
      if (fullRes.sessionTicket) {
        latestSessionTicketRef.current = fullRes.sessionTicket;
      }

      const resolvedIds = fullRes.questions.map((q) => q.id);
      let createdListId: string | null = null;
      if (createListOptions) {
        setSessionTransition((prev) => ({
          ...prev,
          stepMessage: 'Salvando lista em Cadernos...',
          progress: 85
        }));
        const createdList = await createListWithFilters(
          createListOptions.title,
          createListOptions.folderId,
          finalLimit,
          activeFilters,
          resolvedIds
        );
        if (createdList) {
          createdListId = createdList.id;
        }
        const folderLabel = createListOptions.folderId
          ? folders.find((f) => f.id === createListOptions.folderId)?.name || 'Pasta selecionada'
          : 'Raiz de Listas';
        setListCreatedToast({ title: createListOptions.title, location: folderLabel });
        setTimeout(() => setListCreatedToast(null), 4500);
      } else {
        const autoSession = await createAutoSession(activeFilters, resolvedIds);
        if (autoSession) {
          createdListId = autoSession.id;
        }
      }

      skipNextQuestionsFetchRef.current = true;
      if (createdListId) {
        setSessionQuestionIds(resolvedIds);
      } else if (balancedIds && balancedIds.length > 0) {
        setSessionQuestionIds(balancedIds);
      }
      setSupabaseQuestions(fullRes.questions);
      setTotalSupabaseCount(
        createListOptions ? fullRes.questions.length : (fullRes.total || fullRes.questions.length)
      );

      setSessionTransition((prev) => ({
        ...prev,
        stepMessage: 'Tudo pronto! Iniciando...',
        progress: 100
      }));

      // Mantém tempo de exibição mínimo para transição fluida e perceptível
      const elapsed = Date.now() - startTime;
      if (elapsed < MIN_TRANSITION_MS) {
        await new Promise((resolve) => setTimeout(resolve, MIN_TRANSITION_MS - elapsed));
      }

      // Entra no modo de resolução em background sem refazer o fetch já concluído
      skipNextQuestionsFetchRef.current = true;
      if (createdListId) {
        setActiveListId(createdListId);
      }
      setBancoMode('resolucao');

      // Dispara fade-out da tela de transição
      setSessionTransition((prev) => ({
        ...prev,
        isFadingOut: true
      }));

      await new Promise((resolve) => setTimeout(resolve, 240));

      setSessionTransition((prev) => ({
        ...prev,
        isActive: false,
        isFadingOut: false
      }));
    } catch (err) {
      skipNextQuestionsFetchRef.current = false;
      console.error('[QuestoesView] Erro na transição de questões:', err);
      setSessionTransition((prev) => ({
        ...prev,
        stepMessage: 'Erro ao carregar.',
        progress: 100,
        error: 'Ocorreu uma falha ao conectar com o banco de questões. Verifique sua conexão e tente novamente.'
      }));
    } finally {
      setIsLoadingSupabase(false);
    }
  };

  return (
    <div
      className={`max-w-7xl mx-auto animate-in fade-in duration-200 px-2.5 sm:px-6 lg:px-8 ${bancoMode === 'filtros'
        ? 'pt-2.5 sm:pt-3 pb-44 sm:pb-32 lg:pb-[74px] lg:h-[calc(100dvh-4rem)] lg:overflow-hidden flex flex-col'
        : 'py-3 sm:py-6 lg:py-8 space-y-3.5 sm:space-y-4'
        }`}
    >
      {/* Transição Elegante com Tela de Carregamento para Sessão de Questões */}
      <QuestionSessionTransition
        isOpen={sessionTransition.isActive}
        isFadingOut={sessionTransition.isFadingOut}
        questionCount={sessionTransition.questionCount}
        stepMessage={sessionTransition.stepMessage}
        progress={sessionTransition.progress}
        filterBadges={sessionTransition.filterBadges}
        error={sessionTransition.error}
        onCancel={() => {
          setSessionTransition((prev) => ({ ...prev, isActive: false, isFadingOut: false, error: null }));
          handleReturnToFilters();
        }}
      />
      {/* Caderno Ativo (se houver) */}
      {activeListId && (
        <div className="bg-[var(--accent-subtle)] border border-[var(--accent-border)] p-3.5 sm:p-5 rounded-2xl sm:rounded-2xl flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5 sm:gap-3 text-xs text-[var(--primary-color)] shadow-sm shrink-0">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <span className="font-bold text-[var(--primary-color)] shrink-0">Caderno:</span>
            <strong className="text-zinc-900 dark:text-white font-heading text-xs sm:text-sm truncate">
              {lists.find((l) => l.id === activeListId)?.title || 'Caderno de Questões'}
            </strong>
          </div>
          <BackArrowButton
            onClick={() => {
              setActiveListId(null);
              handleReturnToFilters();
            }}
            title="Sair do Caderno"
            ariaLabel="Voltar"
          />
        </div>
      )}

      {/* MODO 1: FILTROS SEPARADOS DAS QUESTÕES */}
      {bancoMode === 'filtros' ? (
        <div className="flex-1 min-h-0 flex flex-col">
          <AdvancedQuestionFilters
            filters={advancedFilters}
            userAnswers={userAnswers}
            onChange={(newFilters) => {
              setAdvancedFilters(newFilters);
              setSessionQuestionIds(null);
              setQuestionsPage(1);
              setCurrentQuestionIndex(0);
            }}
            onReset={handleResetFilters}
            loadError={questionLoadError}
            onRetry={() => setQuestionReload((current) => current + 1)}
            totalFiltered={totalSupabaseCount}
            isLoading={isLoadingSupabase}
            onCreateListFromFilter={() => setIsCreateCadernoModalOpen(true)}
            folders={folders}
            onCreateFolder={async (name, parentId) => {
              await createFolder(name, parentId);
            }}
            onSelectDirectQuestion={(questionId) => {
              const idx = visibleQuestions.findIndex((q) => q.id === questionId);
              if (idx !== -1) {
                setCurrentQuestionIndex(idx);
              }
              if (!activeListId && visibleQuestions.length > 0) {
                const ids = visibleQuestions.map((q) => q.id);
                setSessionQuestionIds(ids);
                void createAutoSession(advancedFilters, ids).then((session) => {
                  if (session) setActiveListId(session.id);
                });
              }
              handleStartStudySession(advancedFilters);
              setBancoMode('resolucao');
            }}
            onStartSequentialSolving={handleStartSequentialSolving}
          />
        </div>
      ) : bancoMode === 'resultado' ? (
        /* MODO 3: TELA DE RESULTADOS */
        <SessionPerformanceView
          questions={visibleQuestions}
          userAnswers={userAnswers}
          onReturnToFilters={handleReturnToFilters}
          onReviewAll={() => {
            setBancoMode('resolucao');
            setCurrentQuestionIndex(0);
            setQuestionTimer(0);
          }}
          onNavigateToQuestion={(questionId) => {
            const qIdx = visibleQuestions.findIndex((itemQ) => itemQ.id === questionId);
            if (qIdx !== -1) {
              setCurrentQuestionIndex(qIdx);
              setBancoMode('resolucao');
              setQuestionTimer(0);
            }
          }}
        />
      ) : (
        /* MODO 2: RESOLUÇÃO SEQUENCIAL QUESTÃO A QUESTÃO */
        <div className="space-y-5 animate-in fade-in duration-200">
          {visibleQuestions.length > 0 ? (
            <>
              {/* BARRA SUPERIOR SEQUENCIAL (MODO IMERSIVO: RECOLHIDA POR PADRÃO NO MOBILE + CRONÔMETRO DESTACADO NO PC) */}
              <div className="relative sticky top-[max(0.5rem,env(safe-area-inset-top,0px))] z-20 bg-white/95 dark:bg-[#121215]/95 backdrop-blur-md border border-zinc-200/90 dark:border-zinc-800/80 rounded-2xl px-2.5 sm:px-4 py-1.5 sm:py-2.5 shadow-sm flex flex-col gap-2 transition-colors touch-manipulation">
                {/* Micro-barra compacta exclusiva para Mobile (< md): Voltar + Resumo/Cronômetro + Expandir Ferramentas */}
                <div className="flex md:hidden items-center justify-between gap-2 min-w-0">
                  <button
                    type="button"
                    onClick={handleReturnToFilters}
                    className="w-9 h-9 flex items-center justify-center rounded-xl bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-800/80 dark:hover:bg-zinc-700/80 border border-zinc-200/80 dark:border-zinc-700/60 text-zinc-700 dark:text-zinc-200 transition-all cursor-pointer shadow-xs group shrink-0 active:scale-95 touch-manipulation"
                    title="Voltar aos Filtros (Esc)"
                    aria-label="Voltar"
                  >
                    <ArrowLeft className="w-4 h-4 text-zinc-600 dark:text-zinc-300 group-hover:-translate-x-0.5 transition-transform" />
                  </button>

                  {(() => {
                    const answeredCount = visibleQuestions.filter((q) => !!sessionAnswers[q.id]).length;
                    return (
                      <button
                        type="button"
                        onClick={() => setIsMobileToolbarExpanded((prev) => !prev)}
                        className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 text-xs font-bold text-zinc-800 dark:text-zinc-100 min-w-0 truncate cursor-pointer active:scale-98 touch-manipulation"
                        title="Expandir ou recolher barra de progresso e ferramentas"
                      >
                        <span className="tabular-nums font-extrabold">
                          {answeredCount}/{visibleQuestions.length}
                        </span>
                        {isTimerVisible && (
                          <>
                            <span className="text-zinc-300 dark:text-zinc-700">•</span>
                            <span className="inline-flex items-center gap-1 font-mono tabular-nums text-emerald-600 dark:text-emerald-400 font-extrabold">
                              {timerStatus === 'running' && (
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                              )}
                              {formatTimer(elapsedSeconds)}
                            </span>
                          </>
                        )}
                      </button>
                    );
                  })()}

                  <button
                    type="button"
                    onClick={() => setIsMobileToolbarExpanded((prev) => !prev)}
                    aria-expanded={isMobileToolbarExpanded}
                    className={`flex items-center gap-1.5 px-2.5 h-9 rounded-xl border text-xs font-bold transition-all cursor-pointer shrink-0 active:scale-95 touch-manipulation ${isMobileToolbarExpanded
                        ? 'bg-[var(--accent-subtle)] border-[var(--accent-border)] text-[var(--primary-color)]'
                        : 'bg-zinc-100 dark:bg-zinc-800/80 border-zinc-200/80 dark:border-zinc-700/60 text-zinc-700 dark:text-zinc-200'
                      }`}
                    title={isMobileToolbarExpanded ? 'Ocultar barra de ferramentas' : 'Mostrar barra de ferramentas e progresso'}
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    <span>{isMobileToolbarExpanded ? 'Ocultar' : 'Barra'}</span>
                    <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-200 ${isMobileToolbarExpanded ? 'rotate-180' : ''}`} />
                  </button>
                </div>

                <div className={`${isMobileToolbarExpanded ? 'flex border-t border-zinc-100 dark:border-zinc-800 pt-2' : 'hidden md:flex'} flex-col lg:flex-row lg:items-center justify-between gap-2 lg:gap-3`}>
                  {/* Esquerda: Botão Voltar (Desktop) + Progresso Circular Retrátil + Botão Finalizar rápido no Mobile */}
                  <div className="flex items-center justify-between lg:justify-start gap-2 sm:gap-3">
                    <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                      {/* Botão de Retorno à Página Anterior (Desktop md+, pois mobile já tem na micro-barra) */}
                      <button
                        type="button"
                        onClick={handleReturnToFilters}
                        className="hidden md:flex w-9 h-9 items-center justify-center rounded-xl bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-800/80 dark:hover:bg-zinc-700/80 border border-zinc-200/80 dark:border-zinc-700/60 text-zinc-700 dark:text-zinc-200 transition-all cursor-pointer shadow-xs group shrink-0 active:scale-95 touch-manipulation"
                        title="Voltar aos Filtros (Esc)"
                        aria-label="Voltar"
                      >
                        <ArrowLeft className="w-4 h-4 text-zinc-600 dark:text-zinc-300 group-hover:-translate-x-0.5 transition-transform" />
                      </button>

                      {(() => {
                        const answeredCount = visibleQuestions.filter((q) => !!sessionAnswers[q.id]).length;
                        const progressPercent = visibleQuestions.length > 0
                          ? Math.round((answeredCount / visibleQuestions.length) * 100)
                          : 0;

                        return (
                          <button
                            type="button"
                            onClick={() => setIsQuestionSequenceOpen((prev) => !prev)}
                            className="flex items-center gap-2.5 sm:gap-3 p-0.5 sm:px-2.5 sm:py-1 rounded-2xl hover:bg-zinc-50 dark:hover:bg-zinc-900 border border-transparent hover:border-zinc-200 dark:hover:border-zinc-800 transition-all cursor-pointer group text-left touch-manipulation"
                            title={
                              isQuestionSequenceOpen
                                ? 'Ocultar régua de questões (Q)'
                                : 'Ver régua de questões na íntegra (Q)'
                            }
                          >
                            {/* Círculo de Progresso com Porcentagem */}
                            <div className="relative w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center shrink-0">
                              <svg className="w-full h-full -rotate-90" viewBox="0 0 36 36">
                                <path
                                  className="text-zinc-200 dark:text-zinc-800"
                                  strokeWidth="3.2"
                                  stroke="currentColor"
                                  fill="none"
                                  d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                                />
                                <path
                                  strokeDasharray={`${progressPercent}, 100`}
                                  strokeWidth="3.2"
                                  strokeLinecap="round"
                                  stroke="currentColor"
                                  fill="none"
                                  style={{ color: accentConfig.primaryHex }}
                                  d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                                />
                              </svg>
                              <span className="absolute text-[10px] sm:text-[11px] font-black font-sans tabular-nums text-zinc-800 dark:text-zinc-100 tracking-tighter">
                                {progressPercent}%
                              </span>
                            </div>

                            {/* Posição e Rótulo Progresso */}
                            <div className="flex flex-col">
                              <div className="flex items-center gap-1">
                                <span className="text-xs sm:text-base font-black font-sans tabular-nums text-[#0f274a] dark:text-white leading-tight tracking-tight">
                                  {answeredCount}/{visibleQuestions.length}
                                </span>
                                <ChevronDown
                                  className={`w-3.5 h-3.5 text-zinc-400 group-hover:text-[var(--primary-color)] transition-transform duration-200 ${isQuestionSequenceOpen ? 'rotate-180 text-[var(--primary-color)]' : ''
                                    }`}
                                />
                              </div>
                              <span className="text-[10px] sm:text-[11px] font-medium text-zinc-400 dark:text-zinc-500">
                                Progresso
                              </span>
                            </div>
                          </button>
                        );
                      })()}
                    </div>

                    {/* Botão Finalizar visível na linha superior em telas mobile/tablet para acesso de 1 toque */}
                    <button
                      type="button"
                      onClick={handleFinishToResults}
                      className="lg:hidden flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-xl text-xs font-extrabold text-white shadow-xs active:scale-95 transition-transform cursor-pointer touch-manipulation shrink-0"
                      style={{ backgroundColor: accentConfig.primaryHex }}
                      title="Finalizar treino e ver resultado"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Finalizar</span>
                    </button>
                  </div>

                  {/* Direita: Ferramentas de Estudo (Quebra de linha limpa no mobile, sem corte lateral) */}
                  <div className="flex flex-wrap items-center justify-between sm:justify-end gap-1.5 sm:gap-2 shrink-0 border-t lg:border-t-0 pt-1.5 lg:pt-0 border-zinc-100 dark:border-zinc-800 max-w-full">
                    {/* Relógios de Performance em Destaque (substitui o cronômetro do header no modo imersivo) */}
                    <div
                      className={`flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3 py-1.5 rounded-xl border shadow-xs shrink-0 transition-colors ${!isTimerVisible
                          ? 'bg-zinc-50 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800'
                          : timerStatus === 'running'
                            ? 'bg-emerald-500/10 border-emerald-500/35'
                            : timerStatus === 'paused'
                              ? 'bg-amber-500/10 border-amber-500/35'
                              : 'bg-zinc-50 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800'
                        }`}
                    >
                      {isTimerVisible ? (
                        <>
                          {/* Tempo na Questão Atual */}
                          <div
                            className="flex items-center gap-1 text-xs font-bold text-zinc-700 dark:text-zinc-200"
                            title="Tempo gasto na questão atual (reinicia a cada avanço/retrocesso)"
                          >
                            <Timer className="w-3.5 h-3.5 text-[var(--primary-color)] shrink-0" />
                            <span className="font-mono tabular-nums font-extrabold">{formatTimer(questionTimer)}</span>
                            <span className="text-[9px] uppercase font-bold text-zinc-400 dark:text-zinc-500">Q</span>
                          </div>

                          <span className="text-zinc-300 dark:text-zinc-700 font-light">|</span>

                          {/* Tempo Total Acumulado (Destaque Principal) */}
                          <div
                            className="flex items-center gap-1.5 text-xs sm:text-sm font-black text-emerald-700 dark:text-emerald-300"
                            title="Tempo total acumulado nesta sessão de estudos"
                          >
                            {timerStatus === 'running' ? (
                              <span className="relative flex h-2 w-2 shrink-0">
                                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                              </span>
                            ) : (
                              <Clock className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                            )}
                            <span className="font-mono tabular-nums tracking-tight">{formatTimer(elapsedSeconds)}</span>
                            <span className="hidden xs:inline text-[9px] uppercase font-bold text-emerald-600/80 dark:text-emerald-400/80">Total</span>
                          </div>

                          {/* Botão Pausar / Retomar (Sincronizado com a Navbar) */}
                          <button
                            type="button"
                            onClick={() => {
                              if (timerStatus === 'running') {
                                pauseTimer();
                              } else {
                                resumeTimer();
                              }
                            }}
                            title={timerStatus === 'running' ? 'Pausar contagem' : 'Retomar contagem'}
                            className="p-0.5 rounded-md hover:bg-zinc-200 dark:hover:bg-zinc-800 text-zinc-500 hover:text-zinc-900 dark:hover:text-white transition-colors cursor-pointer"
                          >
                            {timerStatus === 'running' ? (
                              <Pause className="w-3 h-3 text-zinc-600 dark:text-zinc-300" />
                            ) : (
                              <Play className="w-3 h-3 fill-current text-emerald-500" />
                            )}
                          </button>

                          {/* Botão Ocultar Relógio */}
                          <button
                            type="button"
                            onClick={() => setIsTimerVisible(false)}
                            title="Ocultar relógio (modo sem pressão de tempo)"
                            className="p-0.5 rounded-md hover:bg-zinc-200 dark:hover:bg-zinc-800 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300 transition-colors cursor-pointer"
                          >
                            <EyeOff className="w-3 h-3" />
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setIsTimerVisible(true)}
                          title="Exibir tempo por questão e tempo total"
                          className="flex items-center justify-center p-0.5 text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 transition-colors cursor-pointer"
                        >
                          <Timer className="w-3.5 h-3.5 text-[var(--primary-color)]" />
                        </button>
                      )}
                    </div>

                    {/* Botão Marca-texto compacto (abre paleta sem clipping fora do overflow-x-auto) */}
                    <div ref={topHighlighterMenuRef} className="inline-flex items-center shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setIsTopFontSizeMenuOpen(false);
                          setIsTopHighlighterMenuOpen((prev) => !prev);
                        }}
                        title={`Marca-texto ativo: ${HIGHLIGHTER_COLORS[activeHighlighterColor].name}. Clique para alternar cor (M).`}
                        className="flex items-center gap-1.5 px-2.5 py-1.5 min-h-[34px] bg-zinc-50 dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-800 rounded-xl transition-all cursor-pointer shadow-xs group touch-manipulation"
                      >
                        <Highlighter className="w-3.5 h-3.5 text-zinc-700 dark:text-zinc-300 group-hover:scale-110 transition-transform" />
                        <span
                          className="w-3.5 h-3.5 rounded-full border border-black/15 dark:border-white/20 shadow-xs transition-transform"
                          style={{ backgroundColor: HIGHLIGHTER_COLORS[activeHighlighterColor].hex }}
                        />
                        <ChevronDown
                          className={`w-3 h-3 text-zinc-400 transition-transform duration-200 ${isTopHighlighterMenuOpen ? 'rotate-180' : ''
                            }`}
                        />
                      </button>
                    </div>

                    {/* Botão de Riscar / Tachado de Texto Selecionado */}
                    <button
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                      }}
                      onClick={() => {
                        setIsStrikethroughActive((prev) => !prev);
                        window.dispatchEvent(new CustomEvent('apply-strikethrough-selection'));
                      }}
                      title={
                        isStrikethroughActive
                          ? 'Modo Riscar Texto (Tachado) ATIVO [S]. Clique para desativar ou selecione texto para riscar.'
                          : 'Riscar texto selecionado (Tachado) [S]. Clique para ativar modo risco.'
                      }
                      className={`flex items-center gap-1.5 px-2.5 py-1.5 min-h-[34px] border rounded-xl transition-all cursor-pointer shadow-xs group shrink-0 touch-manipulation ${isStrikethroughActive
                        ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-300 dark:border-rose-700/60 text-rose-600 dark:text-rose-400 font-bold ring-2 ring-rose-400/40'
                        : 'bg-zinc-50 dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300'
                        }`}
                    >
                      <Strikethrough className="w-3.5 h-3.5 group-hover:scale-110 transition-transform" />
                      <span className="text-[11px] font-bold hidden sm:inline">
                        {isStrikethroughActive ? 'Riscando' : 'Riscar'}
                      </span>
                    </button>

                    {/* Seletor de Tamanho de Fonte Retrátil */}
                    <div ref={topFontSizeMenuRef} className="inline-flex items-center shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setIsTopHighlighterMenuOpen(false);
                          setIsTopFontSizeMenuOpen((prev) => !prev);
                        }}
                        title={`Tamanho da fonte: ${fontSize === 'xs'
                          ? 'Muito Compacta (A--)'
                          : fontSize === 'sm'
                            ? 'Compacta (A-)'
                            : fontSize === 'base'
                              ? 'Padrão (A)'
                              : fontSize === 'lg'
                                ? 'Grande (A+)'
                                : 'Muito Grande (A++)'
                          }. Clique para alternar.`}
                        className="flex items-center gap-1 px-2.5 py-1.5 min-h-[34px] bg-zinc-50 dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-800 rounded-xl transition-all cursor-pointer shadow-xs group touch-manipulation"
                      >
                        <Type className="w-3.5 h-3.5 text-zinc-700 dark:text-zinc-300 group-hover:scale-110 transition-transform" />
                        <span className="text-[11px] font-black text-[var(--primary-color)]">
                          {fontSize === 'xs' ? 'A--' : fontSize === 'sm' ? 'A-' : fontSize === 'base' ? 'A' : fontSize === 'lg' ? 'A+' : 'A++'}
                        </span>
                        <ChevronDown
                          className={`w-3 h-3 text-zinc-400 transition-transform duration-200 ${isTopFontSizeMenuOpen ? 'rotate-180' : ''
                            }`}
                        />
                      </button>
                    </div>

                    {/* Ações de Questão: Favoritar e Reportar */}
                    <div className="flex items-center gap-0.5 sm:gap-1 text-zinc-500 dark:text-zinc-400 shrink-0">
                      {/* Favoritar */}
                      {currentQuestion && (
                        <button
                          type="button"
                          onClick={() => {
                            toggleBookmark(currentQuestion.id);
                          }}
                          className={`p-2 sm:p-1.5 rounded-xl border border-transparent hover:border-zinc-200 dark:hover:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer touch-manipulation ${bookmarkedQuestionIds[currentQuestion.id]
                            ? 'text-amber-500'
                            : 'text-zinc-400 hover:text-amber-500'
                            }`}
                          title={
                            bookmarkedQuestionIds[currentQuestion.id]
                              ? 'Remover dos favoritos (B)'
                              : 'Favoritar questão (B)'
                          }
                        >
                          <Bookmark
                            className={`w-4 h-4 transition-transform ${bookmarkedQuestionIds[currentQuestion.id]
                              ? 'fill-amber-500 text-amber-500 scale-110'
                              : ''
                              }`}
                          />
                        </button>
                      )}

                      {/* Reportar */}
                      {currentQuestion && (
                        <button
                          type="button"
                          onClick={() => {
                            setQuestionToReport(currentQuestion);
                            setIsReportDrawerOpen(true);
                          }}
                          className={`p-2 sm:p-1.5 rounded-xl border border-transparent hover:border-zinc-200 dark:hover:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer touch-manipulation ${reportedQuestionIds[currentQuestion.id]
                            ? 'text-amber-500 fill-amber-500'
                            : 'text-zinc-400 hover:text-amber-500'
                            }`}
                          title="Reportar erro na questão (R)"
                        >
                          <Flag
                            className={`w-4 h-4 ${reportedQuestionIds[currentQuestion.id]
                              ? 'fill-amber-500'
                              : ''
                              }`}
                          />
                        </button>
                      )}
                    </div>

                    {/* Seletor de Modo de Visualização: Paginado vs Rolamento Contínuo */}
                    <div className="flex items-center bg-zinc-100 dark:bg-zinc-800/80 p-0.5 rounded-xl border border-zinc-200 dark:border-zinc-700/60 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleToggleViewLayout('paginated')}
                        title="Modo Paginado (1 questão por vez)"
                        className={`flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${viewLayout === 'paginated'
                          ? 'bg-white dark:bg-zinc-700 text-zinc-900 dark:text-white shadow-2xs'
                          : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                          }`}
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Paginado</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleViewLayout('scroll')}
                        title="Modo Rolamento Contínuo (Scroll da lista completa)"
                        className={`flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${viewLayout === 'scroll'
                          ? 'bg-white dark:bg-zinc-700 text-zinc-900 dark:text-white shadow-2xs'
                          : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                          }`}
                      >
                        <ListOrdered className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Rolamento</span>
                      </button>
                    </div>

                    {/* Botão de Atalhos do Teclado (Oculto em smartphones touch) */}
                    <button
                      type="button"
                      onClick={() => setIsShortcutsModalOpen(true)}
                      className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:text-[var(--primary-color)] hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-all cursor-pointer shadow-xs group shrink-0"
                      title="Atalhos do Teclado (?)"
                    >
                      <Keyboard className="w-4 h-4 text-[var(--primary-color)] group-hover:scale-110 transition-transform" />
                      <span className="hidden md:inline text-xs font-bold">Atalhos</span>
                    </button>

                    {/* Botão de Filtros */}
                    <button
                      type="button"
                      onClick={handleReturnToFilters}
                      className="flex items-center gap-1 px-2.5 py-1.5 min-h-[34px] rounded-xl border border-zinc-200 dark:border-zinc-800 text-xs font-bold text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-all cursor-pointer shadow-xs shrink-0 touch-manipulation"
                      title="Filtros de questões"
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5" />
                      {activeFiltersCount > 0 && (
                        <span
                          className="px-1.5 py-0.2 rounded-full text-[10px] font-mono text-white font-extrabold"
                          style={{ backgroundColor: accentConfig.primaryHex }}
                        >
                          {activeFiltersCount}
                        </span>
                      )}
                    </button>

                    {/* Botão Finalizar Treino (Desktop >= lg) */}
                    <button
                      type="button"
                      onClick={handleFinishToResults}
                      className="hidden lg:flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-extrabold text-white shadow-xs transition-transform hover:scale-105 cursor-pointer shrink-0"
                      style={{ backgroundColor: accentConfig.primaryHex }}
                      title="Finalizar treino e ver resultado"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Finalizar</span>
                    </button>
                  </div>
                </div>

                {/* Pílula Flutuante Horizontal com as 6 Cores do Marca-Texto (Fora do overflow-x-auto: zero clipping!) */}
                {isTopHighlighterMenuOpen && (
                  <div
                    data-highlighter-menu="true"
                    className="absolute top-full right-2 sm:right-24 mt-2 z-50 flex items-center gap-2.5 px-3.5 py-2 bg-white dark:bg-[#18181b] border border-zinc-200 dark:border-zinc-800 rounded-full shadow-2xl animate-in fade-in zoom-in-95 duration-150"
                  >
                    {(['yellow', 'green', 'pink', 'blue', 'orange', 'purple'] as HighlighterColor[]).map((colorKey) => {
                      const c = HIGHLIGHTER_COLORS[colorKey];
                      const isSelected = activeHighlighterColor === colorKey && !isStrikethroughActive;
                      return (
                        <button
                          key={colorKey}
                          type="button"
                          onClick={() => {
                            setActiveHighlighterColor(colorKey);
                            setIsStrikethroughActive(false);
                            setIsTopHighlighterMenuOpen(false);
                          }}
                          title={`Marca-texto ${c.name}`}
                          style={{
                            backgroundColor: c.hex,
                            borderColor: isSelected ? c.borderHex : 'transparent'
                          }}
                          className={`w-7 h-7 sm:w-6 sm:h-6 rounded-full transition-all cursor-pointer flex items-center justify-center border shrink-0 touch-manipulation ${isSelected
                            ? 'ring-2 ring-[var(--primary-color)]/30 shadow-xs scale-105'
                            : 'opacity-90 hover:opacity-100 hover:scale-110 active:scale-95'
                            }`}
                        >
                          {isSelected && <Check className="w-3.5 h-3.5 text-black stroke-[3]" />}
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Pílula Flutuante com os 5 Níveis de Fonte (Fora do overflow-x-auto: zero clipping!) */}
                {isTopFontSizeMenuOpen && (
                  <div
                    data-fontsize-menu="true"
                    className="absolute top-full right-2 sm:right-12 mt-2 z-50 flex items-center gap-1 p-1.5 bg-white dark:bg-[#18181b] border border-zinc-200 dark:border-zinc-800 rounded-full shadow-2xl animate-in fade-in zoom-in-95 duration-150"
                  >
                    {[
                      { id: 'xs' as const, label: 'A--', title: 'Muito Compacta (--)' },
                      { id: 'sm' as const, label: 'A-', title: 'Compacta (-)' },
                      { id: 'base' as const, label: 'A', title: 'Padrão' },
                      { id: 'lg' as const, label: 'A+', title: 'Grande (+)' },
                      { id: 'xl' as const, label: 'A++', title: 'Muito Grande (++)' }
                    ].map((f) => {
                      const isSelected = fontSize === f.id;
                      return (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => {
                            setFontSize(f.id);
                            setIsTopFontSizeMenuOpen(false);
                          }}
                          title={f.title}
                          className={`px-3 py-1.5 rounded-full text-xs font-black transition-all cursor-pointer shrink-0 touch-manipulation ${isSelected
                            ? 'bg-[var(--primary-color,#2563eb)] text-[var(--primary-contrast,#ffffff)] shadow-xs scale-105'
                            : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800'
                            }`}
                        >
                          {f.label}
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Régua Sequencial Retrátil de Questões na Íntegra */}
                {isQuestionSequenceOpen && (
                  <div className="pt-2.5 border-t border-zinc-100 dark:border-zinc-800/80 flex items-center gap-1.5 overflow-hidden min-w-0 animate-in fade-in slide-in-from-top-1 duration-150">
                    {/* Seta Anterior */}
                    <button
                      type="button"
                      disabled={Math.min(currentQuestionIndex, visibleQuestions.length - 1) === 0}
                      onClick={() => {
                        setCurrentQuestionIndex((prev) => Math.max(0, prev - 1));
                        setQuestionTimer(0);
                      }}
                      className="w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-30 disabled:cursor-not-allowed shrink-0 transition-colors cursor-pointer"
                      title="Questão anterior (← ou K)"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>

                    {/* Pílulas de Questão (1, 2, 3...) com indicador de acerto/erro e acompanhamento suave */}
                    <div
                      ref={questionScrollContainerRef}
                      className="flex items-center gap-1 overflow-x-auto no-scrollbar py-0.5 px-0.5 scroll-smooth flex-1"
                    >
                      {visibleQuestions.map((q, idx) => {
                        const isCurrent = idx === Math.min(currentQuestionIndex, visibleQuestions.length - 1);
                        const sessionAns = sessionAnswers[q.id];
                        const isAnsweredInSession = Boolean(sessionAns);
                        const isCorrectInSession = sessionAns?.isCorrect;
                        const hasHistoricalAnswer = Boolean(userAnswers[q.id]);

                        return (
                          <button
                            key={q.id}
                            ref={(el) => {
                              questionButtonRefs.current[idx] = el;
                            }}
                            type="button"
                            onClick={() => {
                              setCurrentQuestionIndex(idx);
                              setQuestionTimer(0);
                              if (viewLayout === 'scroll') {
                                const targetEl = document.getElementById(`questao-item-${idx + 1}`);
                                if (targetEl) targetEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
                              }
                            }}
                            className={`relative w-8 h-8 sm:w-9 sm:h-9 rounded-full font-sans font-black text-sm sm:text-[15px] flex items-center justify-center shrink-0 transition-all cursor-pointer ${isCurrent
                              ? 'text-white shadow-md ring-2 ring-offset-1 ring-[var(--primary-color)]/30'
                              : isAnsweredInSession
                                ? sessionAns?.isWritten && !sessionAns?.selfEvaluated
                                  ? 'bg-[var(--accent-subtle)] text-[var(--primary-color)] border border-[var(--accent-border)]'
                                  : isCorrectInSession
                                    ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 border border-emerald-300 dark:border-emerald-700/60'
                                    : 'bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 border border-rose-300 dark:border-rose-700/60'
                                : hasHistoricalAnswer
                                  ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/30 hover:bg-amber-500/20'
                                  : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                              }`}
                            style={isCurrent ? { backgroundColor: accentConfig.primaryHex } : undefined}
                            title={`Questão ${idx + 1}${isAnsweredInSession
                              ? isCorrectInSession ? ' (Correta nesta sessão)' : ' (Incorreta nesta sessão)'
                              : hasHistoricalAnswer ? ' (Já resolvida anteriormente - clique para refazer)' : ''
                              }`}
                          >
                            <span>{idx + 1}</span>
                            {hasHistoricalAnswer && !isAnsweredInSession && !isCurrent && (
                              <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-amber-500 ring-1 ring-white dark:ring-zinc-900" />
                            )}
                          </button>
                        );
                      })}

                      {/* Ícone para adicionar questão pelo filtro */}
                      <button
                        type="button"
                        onClick={() => setBancoMode('filtros')}
                        className="w-8 h-8 sm:w-9 sm:h-9 rounded-full border border-dashed border-zinc-300 dark:border-zinc-700 hover:border-[var(--accent-border)] text-zinc-400 hover:text-[var(--primary-color)] hover:bg-[var(--accent-subtle)] flex items-center justify-center shrink-0 transition-all cursor-pointer shadow-xs ml-0.5"
                        title="Adicionar questões pelo filtro"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* Seta Próxima */}
                    <button
                      type="button"
                      disabled={currentQuestionIndex >= visibleQuestions.length - 1 && visibleQuestions.length >= (totalSupabaseCount ?? 0)}
                      onClick={() => {
                        if (currentQuestionIndex + 1 < visibleQuestions.length) {
                          setCurrentQuestionIndex((prev) => prev + 1);
                          setQuestionTimer(0);
                        } else if (visibleQuestions.length < (totalSupabaseCount ?? 0)) {
                          setQuestionsPage((prev) => prev + 1);
                          setCurrentQuestionIndex((prev) => prev + 1);
                          setQuestionTimer(0);
                        }
                      }}
                      className="w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-30 disabled:cursor-not-allowed shrink-0 transition-colors cursor-pointer"
                      title="Próxima questão (→ ou J)"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>

              {/* EXIBIÇÃO DE QUESTÕES: PAGINADO VS ROLAMENTO CONTÍNUO */}
              {viewLayout === 'scroll' ? (
                <div className="space-y-6">
                  {visibleQuestions.map((q, qIdx) => (
                    <div key={q.id} id={`questao-item-${qIdx + 1}`} className="scroll-mt-6">
                      <QuestionCard
                        question={q}
                        index={qIdx}
                        total={visibleQuestions.length}
                        onAnswer={handleAnswer}
                        userAnswer={sessionAnswers[q.id]?.letter}
                        historicalAnswer={
                          userAnswers[q.id]
                            ? {
                              letter: userAnswers[q.id].letter,
                              isCorrect: userAnswers[q.id].isCorrect,
                              timestamp: userAnswers[q.id].timestamp,
                              isWritten: userAnswers[q.id].isWritten,
                              writtenAnswer: userAnswers[q.id].writtenAnswer,
                              selfEvaluated: userAnswers[q.id].selfEvaluated
                            }
                            : undefined
                        }
                        isBookmarked={Boolean(bookmarkedQuestionIds[q.id])}
                        onToggleBookmark={() => toggleBookmark(q.id)}
                        fontSize={fontSize}
                        onChangeFontSize={setFontSize}
                        folders={folders}
                        onCreateFolder={createFolder}
                        onSaveToFolder={async (qId, fId) => {
                          const f = folders.find((item) => item.id === fId);
                          if (f) await addQuestionToFolder(qId, fId, f.name);
                        }}
                        activeHighlighterColor={activeHighlighterColor}
                        onSelectHighlighterColor={setActiveHighlighterColor}
                        isStrikethroughActive={isStrikethroughActive}
                        onToggleStrikethrough={() => setIsStrikethroughActive((prev) => !prev)}
                      />
                    </div>
                  ))}
                </div>
              ) : (
                currentQuestion && (
                  <QuestionCard
                    key={currentQuestion.id}
                    question={currentQuestion}
                    index={currentQuestionIndex}
                    total={visibleQuestions.length}
                    onAnswer={handleAnswer}
                    userAnswer={sessionAnswers[currentQuestion.id]?.letter}
                    historicalAnswer={
                      userAnswers[currentQuestion.id]
                        ? {
                          letter: userAnswers[currentQuestion.id].letter,
                          isCorrect: userAnswers[currentQuestion.id].isCorrect,
                          timestamp: userAnswers[currentQuestion.id].timestamp,
                          isWritten: userAnswers[currentQuestion.id].isWritten,
                          writtenAnswer: userAnswers[currentQuestion.id].writtenAnswer,
                          selfEvaluated: userAnswers[currentQuestion.id].selfEvaluated
                        }
                        : undefined
                    }
                    isBookmarked={Boolean(bookmarkedQuestionIds[currentQuestion.id])}
                    onToggleBookmark={() => toggleBookmark(currentQuestion.id)}
                    fontSize={fontSize}
                    onChangeFontSize={setFontSize}
                    folders={folders}
                    onCreateFolder={createFolder}
                    onSaveToFolder={async (qId, fId) => {
                      const f = folders.find((item) => item.id === fId);
                      if (f) await addQuestionToFolder(qId, fId, f.name);
                    }}
                    activeHighlighterColor={activeHighlighterColor}
                    onSelectHighlighterColor={setActiveHighlighterColor}
                    isStrikethroughActive={isStrikethroughActive}
                    onToggleStrikethrough={() => setIsStrikethroughActive((prev) => !prev)}
                    onNextQuestion={
                      currentQuestionIndex < visibleQuestions.length - 1 || visibleQuestions.length < (totalSupabaseCount ?? 0)
                        ? () => {
                          if (currentQuestionIndex + 1 < visibleQuestions.length) {
                            setCurrentQuestionIndex((prev) => prev + 1);
                            setQuestionTimer(0);
                          } else if (visibleQuestions.length < (totalSupabaseCount ?? 0)) {
                            setQuestionsPage((prev) => prev + 1);
                            setCurrentQuestionIndex((prev) => prev + 1);
                            setQuestionTimer(0);
                          }
                        }
                        : undefined
                    }
                  />
                )
              )}

              {/* BARRA INFERIOR DE NAVEGAÇÃO ENTRE QUESTÕES (THUMB-FRIENDLY 44PX NO MOBILE) */}
              <div className="flex items-center justify-between gap-2.5 sm:gap-3 pt-1 sm:pt-2 touch-manipulation">
                <button
                  type="button"
                  disabled={currentQuestionIndex === 0}
                  onClick={() => {
                    setCurrentQuestionIndex((prev) => Math.max(0, prev - 1));
                    setQuestionTimer(0);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[44px] rounded-2xl border border-zinc-200 dark:border-zinc-800 text-xs font-bold text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed transition-all cursor-pointer shadow-xs touch-manipulation"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>Anterior</span>
                </button>

                <div className="text-xs text-zinc-500 dark:text-zinc-400 font-semibold text-center tabular-nums">
                  <span className="hidden xs:inline">Questão </span>
                  <strong className="text-zinc-900 dark:text-white font-black text-sm">{currentQuestionIndex + 1}</strong>
                  <span> / </span>
                  <strong className="text-zinc-900 dark:text-white font-black text-sm">{visibleQuestions.length}</strong>
                </div>

                {currentQuestionIndex >= visibleQuestions.length - 1 ? (
                  <button
                    type="button"
                    onClick={handleFinishToResults}
                    className="flex items-center justify-center gap-1.5 px-5 py-2.5 min-h-[44px] rounded-2xl text-xs font-black text-white shadow-md hover:scale-102 active:scale-[0.98] transition-transform cursor-pointer touch-manipulation"
                    style={{ backgroundColor: accentConfig.primaryHex }}
                  >
                    <span>Ver Resultado</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setCurrentQuestionIndex((prev) => Math.min(visibleQuestions.length - 1, prev + 1));
                      setQuestionTimer(0);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[44px] rounded-2xl text-xs font-black text-white shadow-md hover:scale-102 active:scale-[0.98] transition-transform cursor-pointer touch-manipulation"
                    style={{ backgroundColor: accentConfig.primaryHex }}
                  >
                    <span>Próxima</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                )}
              </div>
            </>
          ) : isLoadingSupabase ? (
            <div className="min-h-[60vh] flex items-center justify-center p-8">
              <HippocampusLoading size="md" message="Carregando caderno de questões..." fullScreen={false} />
            </div>
          ) : (
            <div className="p-12 text-center bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 space-y-3">
              <AlertCircle className="w-10 h-10 mx-auto text-amber-500" />
              <h3 className="font-heading font-black text-lg text-zinc-900 dark:text-white">
                {questionLoadError ? 'Não foi possível carregar as questões' : 'Nenhuma questão encontrada'}
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-sm mx-auto">
                {questionLoadError ? 'Tente novamente para consultar o banco de questões.' : 'Não encontramos questões para a combinação de filtros selecionada. Tente ampliar as bancas ou especialidades.'}
              </p>
              <button
                type="button"
                onClick={questionLoadError ? () => setQuestionReload((current) => current + 1) : handleReturnToFilters}
                className="mt-3 px-4 py-2 rounded-xl text-xs font-bold bg-[var(--primary-color,#2563eb)] hover:bg-[var(--primary-hover,#1d4ed8)] text-[var(--primary-contrast,#ffffff)] transition-colors cursor-pointer"
              >
                {questionLoadError ? 'Tentar novamente' : 'Ajustar Filtros'}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Modal de Criação de Caderno */}
      <CreateCadernoModal
        isOpen={isCreateCadernoModalOpen}
        onClose={() => setIsCreateCadernoModalOpen(false)}
        filters={advancedFilters}
        folders={folders}
        onCreateFolder={async (name, parentId) => {
          await createFolder(name, parentId);
        }}
        onConfirmCreate={async (config) => {
          setIsCreatingListLoading(true);
          try {
            const newList = await createListWithFilters(
              config.title,
              config.folderId,
              config.totalQuestions,
              advancedFilters
            );
            setIsCreateCadernoModalOpen(false);
            if (config.startSolvingImmediately && newList) {
              setActiveListId(newList.id);
              setBancoMode('resolucao');
            }
          } finally {
            setIsCreatingListLoading(false);
          }
        }}
        availableQuestionsCount={totalSupabaseCount ?? 0}
        isGenerating={isCreatingListLoading}
      />

      {/* Toast de Confirmação de Lista Criada */}
      {listCreatedToast && (
        <div className="fixed top-20 right-4 z-50 flex items-center gap-2.5 px-4 py-3 rounded-2xl bg-emerald-600 text-white text-xs font-bold shadow-xl animate-in fade-in slide-in-from-top-2 duration-200">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <div className="min-w-0">
            <p className="truncate">Lista &ldquo;{listCreatedToast.title}&rdquo; criada!</p>
            <p className="text-[11px] font-medium text-emerald-100 truncate">
              Local: {listCreatedToast.location}
            </p>
          </div>
        </div>
      )}

      {/* Modal de Atalhos do Teclado */}
      <KeyboardShortcutsModal
        isOpen={isShortcutsModalOpen}
        onClose={() => setIsShortcutsModalOpen(false)}
      />

      {/* Drawer de Reporte de Problemas */}
      {questionToReport && (
        <ReportIssueDrawer
          isOpen={isReportDrawerOpen}
          onClose={() => {
            setIsReportDrawerOpen(false);
            setQuestionToReport(null);
          }}
          question={questionToReport}
          user={user}
          onReportSuccess={(qId) => {
            setReportedQuestionIds((prev) => ({
              ...prev,
              [qId]: true
            }));
          }}
        />
      )}
    </div>
  );
};

