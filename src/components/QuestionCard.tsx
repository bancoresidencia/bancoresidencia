'use client';

import { useAuth } from '@/context/AuthContext';
import { StudyInkLayer } from '@/components/StudyInkLayer';
import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import { Question } from '@/types';
import {
  CheckCircle2,
  XCircle,
  BookOpen,
  ChevronDown,
  ChevronUp,
  ChevronRight,
  Building,
  Layers,
  Eraser,
  Strikethrough,
  Send,
  HelpCircle,
  Eye,
  EyeOff,
  AlertTriangle,
  Lightbulb,
  Library,
  History,
  FolderPlus,
  RotateCcw,
  AlertCircle,
  Loader2,
  Zap,
  ZoomIn,
  StickyNote,
  X
} from 'lucide-react';
import { useTheme } from '@/context/ThemeContext';
import { useStudentData } from '@/context/StudentDataContext';
import { studyAnnotationsService } from '@/services/studyAnnotationsService';
import { useSubscription } from '@/hooks/useSubscription';
import { QuestionComments } from './QuestionComments';
import { SendQuestionToFolderModal } from './SendQuestionToFolderModal';
import { QuestionFlashcardModal } from './flashcards/QuestionFlashcardModal';
import { Folder } from '@/types';
import { renderFormattedMedicalText, sanitizeMedicalText, unpackStructuredCommentary } from '@/utils/textSanitizer';
import { isDiscursiveQuestionType, normalizeOfficialAnswerKey } from '@/utils/discursiveResolution';
import { Button, Badge } from '@/components/ui';
import {
  getQuestionResolution,
  subscribeToResolutions,
  setQuestionResolution,
  getClientAuthHeaders
} from '@/services/resolutionCache';

interface QuestionCardProps {
  question: Question;
  index: number;
  total: number;
  onAnswer: (
    questionId: string,
    selectedLetter: 'A' | 'B' | 'C' | 'D' | 'E' | '',
    isCorrect: boolean,
    metadata?: {
      syncedRemotely?: boolean;
      serverAnsweredAt?: string;
      isWritten?: boolean;
      writtenAnswer?: string;
      selfEvaluated?: boolean;
    }
  ) => void;
  userAnswer?: 'A' | 'B' | 'C' | 'D' | 'E' | '';
  historicalAnswer?: {
    letter: 'A' | 'B' | 'C' | 'D' | 'E' | '';
    isCorrect: boolean;
    timestamp?: number;
    isWritten?: boolean;
    writtenAnswer?: string;
    selfEvaluated?: boolean;
  };
  fontSize?: 'xs' | 'sm' | 'base' | 'lg' | 'xl';
  onChangeFontSize?: (size: 'xs' | 'sm' | 'base' | 'lg' | 'xl') => void;
  isBookmarked?: boolean;
  onToggleBookmark?: (questionId: string) => void;
  folders?: Folder[];
  onCreateFolder?: (name: string, parentId: string | null) => void;
  onSaveToFolder?: (questionId: string, folderId: string, folderName: string) => void;
  savedFolderIds?: string[];
  activeHighlighterColor?: HighlighterColor;
  onSelectHighlighterColor?: (color: HighlighterColor) => void;
  isStrikethroughActive?: boolean;
  onToggleStrikethrough?: () => void;
  onNextQuestion?: () => void;
  hidePlanBadge?: boolean;
  inkContext?: string;
}

export type HighlighterColor = 'yellow' | 'green' | 'pink' | 'blue' | 'orange' | 'purple';

export const HIGHLIGHTER_COLORS: Record<
  HighlighterColor,
  {
    name: string;
    bg: string;
    border: string;
    ring: string;
    markClass: string;
    hex: string;
    borderHex: string;
  }
> = {
  yellow: {
    name: 'Amarelo',
    bg: 'bg-amber-300',
    border: 'border-amber-500',
    ring: 'ring-amber-400/50',
    markClass: 'bg-amber-300 dark:bg-amber-400 text-black dark:text-black font-semibold border-b-2 border-amber-500',
    hex: '#fcd34d',
    borderHex: '#f59e0b'
  },
  green: {
    name: 'Verde',
    bg: 'bg-emerald-300',
    border: 'border-emerald-500',
    ring: 'ring-emerald-400/50',
    markClass: 'bg-emerald-300 dark:bg-emerald-400 text-black dark:text-black font-semibold border-b-2 border-emerald-500',
    hex: '#6ee7b7',
    borderHex: '#10b981'
  },
  pink: {
    name: 'Rosa',
    bg: 'bg-pink-300',
    border: 'border-pink-500',
    ring: 'ring-pink-400/50',
    markClass: 'bg-pink-300 dark:bg-pink-400 text-black dark:text-black font-semibold border-b-2 border-pink-500',
    hex: '#f9a8d4',
    borderHex: '#ec4899'
  },
  blue: {
    name: 'Azul',
    bg: 'bg-sky-300',
    border: 'border-sky-500',
    ring: 'ring-sky-400/50',
    markClass: 'bg-sky-300 dark:bg-sky-400 text-black dark:text-black font-semibold border-b-2 border-sky-500',
    hex: '#7dd3fc',
    borderHex: '#0ea5e9'
  },
  orange: {
    name: 'Laranja',
    bg: 'bg-orange-300',
    border: 'border-orange-500',
    ring: 'ring-orange-400/50',
    markClass: 'bg-orange-300 dark:bg-orange-400 text-black dark:text-black font-semibold border-b-2 border-orange-500',
    hex: '#fdba74',
    borderHex: '#f97316'
  },
  purple: {
    name: 'Roxo',
    bg: 'bg-purple-300',
    border: 'border-purple-500',
    ring: 'ring-purple-400/50',
    markClass: 'bg-purple-300 dark:bg-purple-400 text-black dark:text-black font-semibold border-b-2 border-purple-500',
    hex: '#d8b4fe',
    borderHex: '#a855f7'
  }
};

export type TextMarkStyle = 'highlight' | 'strike';

interface TextHighlight {
  id: string;
  text: string;
  color: HighlighterColor;
  style?: TextMarkStyle;
  block?: string;
  prefix?: string;
  suffix?: string;
}

// Verifica se o texto da alternativa é uma imagem (URL ou caminho local)
const isOptionImage = (text?: string): boolean => {
  if (!text) return false;
  const t = text.trim();
  return (
    (t.startsWith('http://') || t.startsWith('https://') || t.startsWith('/images/') || t.startsWith('/storage/questoes/')) &&
    (/\.(webp|png|jpe?g|gif|svg)(\?.*)?$/i.test(t) ||
      t.includes('/storage/v1/object/public/') ||
      t.includes('/alternativas/'))
  );
};

// Localiza a melhor ocorrencia de um termo baseando-se no contexto imediato (prefixo e sufixo)
const findBestOccurrenceIndex = (
  haystack: string,
  needle: string,
  prefix?: string,
  suffix?: string
): number => {
  if (!haystack || !needle) return -1;
  const lowerHaystack = haystack.toLowerCase();
  const lowerNeedle = needle.toLowerCase();
  let bestIdx = -1;
  let bestScore = -1;

  let pos = lowerHaystack.indexOf(lowerNeedle);
  while (pos !== -1) {
    let score = 1;

    if (prefix) {
      const pLen = Math.min(prefix.length, 30);
      const expectedPrefix = prefix.slice(-pLen).toLowerCase();
      const actualPrefix = haystack.substring(Math.max(0, pos - pLen), pos).toLowerCase();
      if (actualPrefix === expectedPrefix) {
        score += 20;
      } else if (actualPrefix.endsWith(expectedPrefix) || expectedPrefix.endsWith(actualPrefix)) {
        score += 10;
      } else if (actualPrefix.slice(-5) === expectedPrefix.slice(-5)) {
        score += 5;
      }
    }

    if (suffix) {
      const sLen = Math.min(suffix.length, 30);
      const expectedSuffix = suffix.slice(0, sLen).toLowerCase();
      const actualSuffix = haystack.substring(pos + needle.length, pos + needle.length + sLen).toLowerCase();
      if (actualSuffix === expectedSuffix) {
        score += 20;
      } else if (actualSuffix.startsWith(expectedSuffix) || expectedSuffix.startsWith(actualSuffix)) {
        score += 10;
      } else if (actualSuffix.slice(0, 5) === expectedSuffix.slice(0, 5)) {
        score += 5;
      }
    }

    if (score > bestScore) {
      bestScore = score;
      bestIdx = pos;
    }

    pos = lowerHaystack.indexOf(lowerNeedle, pos + 1);
  }

  return bestIdx;
};

// Aplica marcacoes em uma string simples, garantindo que cada destaque seja aplicado EXATAMENTE UMA VEZ
const applyHighlightsToString = (
  text: string,
  activeHighlights: TextHighlight[],
  onRemove: (id: string) => void,
  keyPrefix: string,
  consumedIds: Set<string>
): React.ReactNode => {
  interface MatchItem {
    hl: TextHighlight;
    start: number;
    end: number;
  }
  const matches: MatchItem[] = [];

  const sorted = [...activeHighlights].sort((a, b) => b.text.length - a.text.length);

  for (const hl of sorted) {
    if (consumedIds.has(hl.id) || !hl.text) continue;
    const idx = findBestOccurrenceIndex(text, hl.text, hl.prefix, hl.suffix);
    if (idx !== -1) {
      const end = idx + hl.text.length;
      const overlaps = matches.some((m) => Math.max(idx, m.start) < Math.min(end, m.end));
      if (!overlaps) {
        matches.push({ hl, start: idx, end });
        consumedIds.add(hl.id);
      }
    } else if (text.trim().length >= 2 && hl.text.toLowerCase().includes(text.trim().toLowerCase())) {
      // Destaque que abrange nós adjacentes (ex: texto que cruza tags de negrito/itálico)
      const start = text.indexOf(text.trim());
      const end = start + text.trim().length;
      const overlaps = matches.some((m) => Math.max(start, m.start) < Math.min(end, m.end));
      if (!overlaps) {
        matches.push({ hl, start, end });
      }
    }
  }

  if (matches.length === 0) {
    return text;
  }

  matches.sort((a, b) => a.start - b.start);

  const parts: React.ReactNode[] = [];
  let lastIndex = 0;

  matches.forEach((m, i) => {
    if (m.start > lastIndex) {
      parts.push(text.slice(lastIndex, m.start));
    }

    const matchedText = text.slice(m.start, m.end);
    const hl = m.hl;

    if (hl.style === 'strike') {
      parts.push(
        <span
          key={`${keyPrefix}-strike-${hl.id}-${i}`}
          onClick={(e) => {
            e.stopPropagation();
            onRemove(hl.id);
          }}
          title="Clique para remover o tachado (risco)"
          className="cursor-pointer line-through decoration-rose-500/80 dark:decoration-rose-400 decoration-[2.5px] text-zinc-400 dark:text-zinc-500 hover:text-zinc-600 dark:hover:text-zinc-300 font-medium px-0.5 rounded transition-all hover:bg-rose-500/10"
        >
          {matchedText}
        </span>
      );
    } else {
      const colorConfig = HIGHLIGHTER_COLORS[hl.color] || HIGHLIGHTER_COLORS.yellow;
      parts.push(
        <mark
          key={`${keyPrefix}-mark-${hl.id}-${i}`}
          onClick={(e) => {
            e.stopPropagation();
            onRemove(hl.id);
          }}
          title="Clique para remover este destaque"
          style={{
            backgroundColor: colorConfig.hex,
            borderBottomColor: colorConfig.borderHex
          }}
          className="cursor-pointer px-1 py-0.5 rounded-md transition-all hover:opacity-85 text-black font-semibold border-b-2"
        >
          {matchedText}
        </mark>
      );
    }

    lastIndex = m.end;
  });

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }

  return parts;
};

// Aplica marcacoes de texto recursivamente a nos do React
const applyHighlightsToNode = (
  node: React.ReactNode,
  activeHighlights: TextHighlight[],
  onRemove: (id: string) => void,
  keyPrefix = 'hl',
  consumedIds: Set<string> = new Set()
): React.ReactNode => {
  if (activeHighlights.length === 0 || node === null || node === undefined) {
    return node;
  }

  if (typeof node === 'string') {
    if (!node.trim()) return node;
    return applyHighlightsToString(node, activeHighlights, onRemove, keyPrefix, consumedIds);
  }

  if (Array.isArray(node)) {
    return node.map((child, idx) =>
      applyHighlightsToNode(child, activeHighlights, onRemove, `${keyPrefix}-${idx}`, consumedIds)
    );
  }

  if (React.isValidElement(node)) {
    const element = node as React.ReactElement<{ children?: React.ReactNode }>;
    if (element.props && element.props.children) {
      return React.cloneElement(
        element,
        { key: element.key ?? `${keyPrefix}-el` },
        applyHighlightsToNode(element.props.children, activeHighlights, onRemove, `${keyPrefix}-c`, consumedIds)
      );
    }
    return node;
  }

  return node;
};

export const QuestionCard: React.FC<QuestionCardProps> = React.memo(({
  question,
  index,
  total,
  onAnswer,
  userAnswer,
  historicalAnswer,
  fontSize = 'sm',
  onChangeFontSize: _onChangeFontSize,
  isBookmarked: _isBookmarked,
  onToggleBookmark: _onToggleBookmark,
  folders,
  onCreateFolder,
  onSaveToFolder,
  savedFolderIds = [],
  activeHighlighterColor: propHighlighterColor,
  onSelectHighlighterColor: _onSelectHighlighterColor,
  isStrikethroughActive = false,
  onToggleStrikethrough: _onToggleStrikethrough,
  onNextQuestion,
  inkContext = 'question',
  hidePlanBadge = false
}) => {
  const { accentConfig } = useTheme();
  const { user: inkOwner, isLoading: inkOwnerLoading } = useAuth();
  const { userAnswers, updateAnswerMeta } = useStudentData();
  const highlightKey = JSON.stringify(['question-highlights', inkOwner?.id ?? 'guest', inkContext, question.id]);
  const { plan: userPlan, dailyResolvedCount, openUpgradeModal } = useSubscription();

  // Modal para salvar em pastas de 3 níveis
  const [isFolderModalOpen, setIsFolderModalOpen] = useState(false);
  // Modal de zoom / lightbox para imagens médicas
  const [activeZoomImage, setActiveZoomImage] = useState<string | null>(null);

  // Estados de resolução da questão (seleção prévia vs confirmação no botão Resolver)
  const [pendingSelected, setPendingSelected] = useState<'A' | 'B' | 'C' | 'D' | 'E' | null>(
    userAnswer ? (userAnswer as 'A' | 'B' | 'C' | 'D' | 'E') : null
  );
  const [isAnswered, setIsAnswered] = useState<boolean>(userAnswer !== undefined);
  const [showCommentary, setShowCommentary] = useState<boolean>(userAnswer !== undefined);

  // Overrides dinâmicos obtidos sob demanda via endpoint seguro /api/questions/solve
  const [resolvedOverrides, setResolvedOverrides] = useState<Partial<Question>>({});
  const [isSubmittingAnswer, setIsSubmittingAnswer] = useState<boolean>(false);
  const [solveError, setSolveError] = useState<string | null>(null);
  const [pendingRetryAnswer, setPendingRetryAnswer] = useState<{ selectedOption: 'A' | 'B' | 'C' | 'D' | 'E' } | null>(null);
  const [writtenAnswer, setWrittenAnswer] = useState<string>(historicalAnswer?.writtenAnswer || '');
  const [writtenSelfEval, setWrittenSelfEval] = useState<'correct' | 'review' | null>(
    historicalAnswer?.isWritten && historicalAnswer?.selfEvaluated
      ? (historicalAnswer.isCorrect ? 'correct' : 'review')
      : null
  );
  const [isSavingSelfEval, setIsSavingSelfEval] = useState<boolean>(false);
  const attemptRef = useRef<{ key: string; id: string } | null>(null);
  const activeQuestionIdRef = useRef(question.id);
  activeQuestionIdRef.current = question.id;
  const lastResetQuestionIdRef = useRef<string | null>(null);
  const isWrittenQuestion = isDiscursiveQuestionType(question.type);

  // Tentativa atual de resolução da questão (para isolar rascunhos limpos por tentativa)
  const _attemptStorageKey = inkOwner?.id ? `question_attempt_${inkOwner.id}_${question.id}` : `question_attempt_${question.id}`;
  const [solveAttempt, setSolveAttempt] = useState<number>(() => {
    if (typeof window === 'undefined') return 1;
    try {
      const userKey = inkOwner?.id ? `question_attempt_${inkOwner.id}_${question.id}` : null;
      const genericKey = `question_attempt_${question.id}`;
      const saved = (userKey && localStorage.getItem(userKey)) || localStorage.getItem(genericKey);
      return saved ? Math.max(1, parseInt(saved, 10)) : 1;
    } catch {
      return 1;
    }
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const userKey = inkOwner?.id ? `question_attempt_${inkOwner.id}_${question.id}` : null;
      const genericKey = `question_attempt_${question.id}`;
      const saved = (userKey && localStorage.getItem(userKey)) || localStorage.getItem(genericKey);
      if (saved) {
        const num = Math.max(1, parseInt(saved, 10));
        setSolveAttempt(prev => (prev !== num ? num : prev));
      }
    } catch { }
  }, [inkOwner?.id, question.id]);

  // Visualização de rascunhos da tentativa anterior (controlado no cabeçalho)
  const [showPreviousDraft, setShowPreviousDraft] = useState(false);
  useEffect(() => {
    setShowPreviousDraft(false);
  }, [question.id, solveAttempt]);

  // Modal de criação de flashcards a partir da questão
  const [isFlashcardModalOpen, setIsFlashcardModalOpen] = useState(false);
  const [createdFlashcardsCount, setCreatedFlashcardsCount] = useState(0);
  useEffect(() => {
    setIsFlashcardModalOpen(false);
    setCreatedFlashcardsCount(0);
  }, [question.id]);

  // Anotações clínicas pessoais da questão (Modo Normal de Estudo)
  const [isNoteOpen, setIsNoteOpen] = useState(false);
  const [studentNote, setStudentNote] = useState('');
  const noteStorageKey = `hipocampus_note_${inkOwner?.id || 'guest'}_${question.id}`;

  const remoteNote = userAnswers[question.id]?.studentNotes;
  useEffect(() => {
    try {
      const saved = localStorage.getItem(noteStorageKey);
      if (saved) {
        setStudentNote(saved);
      } else if (remoteNote) {
        setStudentNote(remoteNote);
        localStorage.setItem(noteStorageKey, remoteNote);
      }
    } catch { }
  }, [noteStorageKey, remoteNote]);

  const handleSaveNote = useCallback((text: string) => {
    setStudentNote(text);
    try {
      localStorage.setItem(noteStorageKey, text);
    } catch { }
    if (userAnswers[question.id]) {
      updateAnswerMeta(question.id, { studentNotes: text });
    }
  }, [noteStorageKey, userAnswers, question.id, updateAnswerMeta]);

  // Rastreia se a resolução de uma questão previamente respondida ainda está sendo carregada via API
  const [isLoadingResolution, setIsLoadingResolution] = useState<boolean>(
    Boolean(userAnswer && !(question.correctAnswer || (question as { correct_answer?: string }).correct_answer))
  );

  const activeQuestion = useMemo<Question>(() => {
    const baseOptions =
      resolvedOverrides.options && resolvedOverrides.options.length > 0
        ? resolvedOverrides.options
        : question.options;
    const rawComm = resolvedOverrides.commentary ?? question.commentary;
    const unpacked = unpackStructuredCommentary(rawComm, baseOptions);
    return {
      ...question,
      ...resolvedOverrides,
      commentary: unpacked.commentary || rawComm,
      options: unpacked.options as Question['options']
    };
  }, [question, resolvedOverrides]);

  // Estado de alternativas riscadas/cortadas pelo aluno
  const [eliminatedOptions, setEliminatedOptions] = useState<Record<string, boolean>>({});

  // Estado de justificativas das alternativas expandidas pelo aluno
  const [expandedOptions, setExpandedOptions] = useState<Record<string, boolean>>({});

  // Estado dos tópicos auxiliares do comentário (motivo de erro, take-home, diretrizes, referências)
  const [openTopics, setOpenTopics] = useState<Record<string, boolean>>({});
  const toggleTopic = (key: string) => {
    setOpenTopics((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  // Estados de Marcador de Texto (Highlight) persistentes por questão
  const [highlights, setHighlights] = useState<TextHighlight[]>([]);
  const [legacyPreview, setLegacyPreview] = useState<TextHighlight[]>([]);
  const [loadedHighlightsKey, setLoadedHighlightsKey] = useState('');
  useEffect(() => {
    if (inkOwnerLoading) return;
    let active = true;
    try {
      const raw = localStorage.getItem(highlightKey);
      const entries = raw ? JSON.parse(raw) : [];
      const legacy = raw === null ? localStorage.getItem(`hipocampus_hl_${question.id}`) : null;
      const old = legacy ? JSON.parse(legacy) : [];
      setLegacyPreview(Array.isArray(old) ? old.filter(h => h && typeof h.text === 'string' && typeof h.id === 'string') : []);
      const localList: TextHighlight[] = Array.isArray(entries) ? entries : [];
      setHighlights(localList);
      setLoadedHighlightsKey(highlightKey);

      if (inkOwner?.id && inkOwner.id !== 'demo-student') {
        const materialId = `question_${inkContext}_${question.id}`;
        const localMapped = localList.map((h) => ({
          id: h.id,
          materialId,
          userId: inkOwner.id,
          textQuote: h.text,
          color: h.color,
          style: 'highlight' as const,
          createdAt: new Date().toISOString()
        }));
        studyAnnotationsService
          .syncRemoteHighlights(materialId, inkOwner.id, localMapped)
          .then((merged) => {
            if (!active || merged.length === 0) return;
            const mappedBack: TextHighlight[] = merged.map((m) => ({
              id: m.id,
              text: m.textQuote,
              color: m.color
            }));
            setHighlights(mappedBack);
            try { localStorage.setItem(highlightKey, JSON.stringify(mappedBack)); } catch { }
          })
          .catch(() => { });
      }
    } catch { setLoadedHighlightsKey(''); setHighlights([]); }
    return () => { active = false; };
  }, [highlightKey, inkOwnerLoading, inkOwner?.id, inkContext, question.id]);
  useEffect(() => {
    if (!inkOwnerLoading && (!legacyPreview.length || highlights.length > 0) && loadedHighlightsKey === highlightKey) {
      try { localStorage.setItem(highlightKey, JSON.stringify(highlights)); }
      catch { setSolveError('Não foi possível salvar os grifos neste dispositivo.'); }
      if (inkOwner?.id && inkOwner.id !== 'demo-student' && highlights.length > 0) {
        const materialId = `question_${inkContext}_${question.id}`;
        const mapped = highlights.map((h) => ({
          id: h.id,
          materialId,
          userId: inkOwner.id,
          textQuote: h.text,
          color: h.color,
          style: 'highlight' as const,
          createdAt: new Date().toISOString()
        }));
        void studyAnnotationsService.saveMaterialHighlights(materialId, mapped, inkOwner.id);
      }
    }
  }, [highlights, highlightKey, inkOwnerLoading, inkOwner?.id, inkContext, question.id, loadedHighlightsKey, legacyPreview]);
  // Listener para limpar todos os destaques desta questão disparado pelo cabeçalho
  useEffect(() => {
    const handleClearAll = () => {
      setHighlights([]);
      if (typeof window !== 'undefined') {
        try {

          localStorage.removeItem(highlightKey);
        } catch {
          // ignore
        }
      }
    };
    window.addEventListener('clear-all-highlights', handleClearAll);
    return () => window.removeEventListener('clear-all-highlights', handleClearAll);
  }, [highlightKey]);

  const activeHighlighterColor = propHighlighterColor || 'yellow';
  const isTextSelectionRef = useRef(false);

  const removeHighlight = useCallback((id: string) => {
    setHighlights((prev) => prev.filter((h) => h.id !== id));
    if (inkOwner?.id && inkOwner.id !== 'demo-student') {
      studyAnnotationsService.removeHighlight(`question_${inkContext}_${question.id}`, id, inkOwner.id);
    }
  }, [inkOwner?.id, inkContext, question.id]);

  const clearAllHighlights = useCallback(() => {
    setHighlights([]);
  }, []);

  const addHighlight = useCallback((
    text: string,
    color: HighlighterColor,
    style: TextMarkStyle = 'highlight',
    prefix?: string,
    suffix?: string
  ) => {
    if (!text.trim()) return;
    const node = window.getSelection()?.anchorNode;
    const block = node?.parentElement?.closest<HTMLElement>('[data-ink-block]')?.dataset.inkBlock;
    setHighlights((prev) => {
      // Se ja houver marcacao exatamente no mesmo texto e posicao, substitui
      const filtered = prev.filter((h) =>
        !(h.text.toLowerCase() === text.toLowerCase() && h.prefix === prefix && h.suffix === suffix && h.block === block)
      );
      const newHighlight: TextHighlight = {
        id: "hl-" + Date.now() + "-" + Math.random().toString(36).slice(2, 6),
        text,
        color,
        style,
        block,
        prefix,
        suffix
      };
      return [...filtered, newHighlight];
    });
    if (typeof window !== 'undefined') {
      window.getSelection()?.removeAllRanges();
    }
  }, []);

  // Renderizador unificado com suporte a formatação médica (negrito/itálico) e destaques de marca-texto
  const renderHighlightedText = useCallback((text: string | null | undefined, block?: string) => {
    if (!text) return null;
    const formatted = renderFormattedMedicalText(text);
    if (highlights.length === 0) {
      return formatted;
    }
    return applyHighlightsToNode(formatted, highlights.filter(h => !h.block || h.block === block), removeHighlight);
  }, [highlights, removeHighlight]);

  // Helper para renderizar texto com marcações em negrito/itálico, destaques e sanitização médica completa
  const renderFormattedText = useCallback((text: string | null | undefined) => {
    return renderHighlightedText(text);
  }, [renderHighlightedText]);

  // Detecção abrangente de gabarito sob suspeita/possível erro ou divergência médica da banca
  const isSuspectKey = useMemo(() => {
    const comm = (activeQuestion.commentary || '').toUpperCase();
    return (
      comm.includes('[POSSÍVEL ERRO DE GABARITO') ||
      comm.includes('POSSIVEL ERRO DE GABARITO') ||
      comm.includes('GABARITO DA BANCA DIVERGENTE') ||
      comm.includes('QUESTÃO PASSÍVEL DE ANULAÇÃO') ||
      comm.includes('QUESTAO PASSIVEL DE ANULACAO') ||
      comm.includes('GABARITO OFICIAL DIVERGE') ||
      comm.includes('GABARITO EQUIVOCADO') ||
      comm.includes('ERRO DA BANCA')
    );
  }, [activeQuestion.commentary]);

  // Rastreamento da alternativa em hover para atalho de corte/risco (Backspace/Delete)
  const [hoveredOptionLetter, setHoveredOptionLetter] = useState<string | null>(null);

  const statementRef = useRef<HTMLDivElement>(null);

  // Visibilidade dos detalhes extras da questão (Banca e Ano aparecem por padrão; demais detalhes apenas se o aluno apertar)
  const [showDetails, setShowDetails] = useState<boolean>(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem('bancoresidencia_question_show_details');
      if (saved !== null) {
        setShowDetails(saved === 'true');
      }
    } catch {
      // ignore
    }
  }, []);

  const toggleShowDetails = () => {
    setShowDetails((prev) => {
      const next = !prev;
      if (typeof window !== 'undefined') {
        localStorage.setItem('bancoresidencia_question_show_details', String(next));
      }
      return next;
    });
  };

  // Sincroniza estado de forma limpa quando a questão ou a resposta mudam
  useEffect(() => {
    const isNewQuestion = lastResetQuestionIdRef.current !== question.id;
    lastResetQuestionIdRef.current = question.id;
    const hasSessionAnswer = userAnswer !== undefined;

    const cachedRes = getQuestionResolution(question.id);
    if (cachedRes) {
      setResolvedOverrides({
        correctAnswer: cachedRes.correctAnswer,
        commentary: cachedRes.commentary,
        options: cachedRes.options && cachedRes.options.length > 0 ? cachedRes.options : question.options,
        isAnulada: cachedRes.isAnulada
      });
      setIsLoadingResolution(false);
    } else if (isNewQuestion) {
      setResolvedOverrides({});
    }
    if (isNewQuestion) {
      setIsSubmittingAnswer(false);
      setSolveError(null);
      setPendingRetryAnswer(null);
      let initialWritten = historicalAnswer?.writtenAnswer || '';
      if (!initialWritten && isWrittenQuestion && typeof window !== 'undefined') {
        try {
          const draftKey = `hippocampus_written_draft_${inkOwner?.id || 'guest'}_${question.id}`;
          initialWritten = localStorage.getItem(draftKey) || '';
        } catch {
          // ignore
        }
      }
      setWrittenAnswer(initialWritten);
      setWrittenSelfEval(
        historicalAnswer?.isWritten && historicalAnswer?.selfEvaluated
          ? (historicalAnswer.isCorrect ? 'correct' : 'review')
          : null
      );
      setIsSavingSelfEval(false);
      attemptRef.current = null;
      setEliminatedOptions({});
      setExpandedOptions({});
      setOpenTopics({});
      setHoveredOptionLetter(null);
    }
    if (isNewQuestion || hasSessionAnswer) {
      setPendingSelected(userAnswer ? (userAnswer as 'A' | 'B' | 'C' | 'D' | 'E') : null);
      setIsAnswered(hasSessionAnswer);
      setShowCommentary(hasSessionAnswer);
    }
    setIsLoadingResolution(Boolean(hasSessionAnswer && !cachedRes && !(question.correctAnswer || (question as { correct_answer?: string }).correct_answer)));

    // Se inscreve caso a resolução do lote termine enquanto este card estiver ativo
    const unsubscribe = subscribeToResolutions((updatedIds) => {
      if (updatedIds.includes(question.id)) {
        const updated = getQuestionResolution(question.id);
        if (updated) {
          setResolvedOverrides({
            correctAnswer: updated.correctAnswer,
            commentary: updated.commentary,
            options: updated.options && updated.options.length > 0 ? updated.options : question.options,
            isAnulada: updated.isAnulada
          });
          setIsLoadingResolution(false);
        }
      }
    });

    return unsubscribe;
  }, [question.id, question.correctAnswer, userAnswer, isWrittenQuestion, historicalAnswer?.writtenAnswer, historicalAnswer?.isWritten, historicalAnswer?.selfEvaluated, historicalAnswer?.isCorrect, inkOwner?.id]);

  // Carrega sob demanda gabarito e comentários caso a questão tenha sido respondida previamente
  useEffect(() => {
    const hasSessionAnswer = userAnswer !== undefined;
    const cachedRes = getQuestionResolution(question.id);
    if (hasSessionAnswer && !isWrittenQuestion && cachedRes && (cachedRes.correctAnswer || cachedRes.isAnulada)) {
      setResolvedOverrides({
        correctAnswer: cachedRes.correctAnswer,
        commentary: cachedRes.commentary,
        options: cachedRes.options && cachedRes.options.length > 0 ? cachedRes.options : question.options,
        isAnulada: cachedRes.isAnulada
      });
      setIsLoadingResolution(false);
      return;
    }

    const hasCorrectAnswer = Boolean(activeQuestion.correctAnswer || question.correctAnswer);
    const hasSavedWritten = isWrittenQuestion && Boolean(userAnswers[question.id]?.isWritten || historicalAnswer?.isWritten);
    if ((hasSessionAnswer && !hasCorrectAnswer) || (hasSavedWritten && !hasCorrectAnswer)) {
      let isMounted = true;
      setIsLoadingResolution(true);
      getClientAuthHeaders()
        .then((headers) =>
          fetch('/api/questions/solve', {
            method: 'POST',
            headers,
            credentials: 'same-origin',
            body: JSON.stringify({
              questionId: question.id,
              readResolution: true
            })
          })
        )
        .then((res) => res.json())
        .then((data) => {
          if (isMounted) {
            setIsLoadingResolution(false);
            if (data.success) {
              if (isWrittenQuestion && typeof data.writtenAnswer === 'string') {
                setWrittenAnswer(data.writtenAnswer);
                if (typeof data.isCorrect === 'boolean' && (historicalAnswer?.selfEvaluated || data.isCorrect)) {
                  setWrittenSelfEval(data.isCorrect ? 'correct' : 'review');
                }
                setIsAnswered(true);
                setShowCommentary(true);
              }
              const resolvedOptions = data.options && data.options.length > 0 ? data.options : question.options;
              setResolvedOverrides({
                correctAnswer: data.correctAnswer,
                commentary: data.commentary,
                options: resolvedOptions,
                isAnulada: data.isAnulada
              });
              if (data.correctAnswer || data.isAnulada || data.commentary) {
                setQuestionResolution(question.id, {
                  questionId: question.id,
                  code: question.code,
                  correctAnswer: data.correctAnswer || '',
                  isAnulada: Boolean(data.isAnulada),
                  commentary: data.commentary || '',
                  options: resolvedOptions
                });
              }
            }
          }
        })
        .catch((err) => {
          if (isMounted) {
            setIsLoadingResolution(false);
          }
          console.warn('[QuestionCard] Falha ao carregar detalhes da questão resolvida:', err);
        });

      return () => {
        isMounted = false;
      };
    } else {
      setIsLoadingResolution(false);
    }
  }, [userAnswer, question.id, question.code, isWrittenQuestion, activeQuestion.correctAnswer, question.correctAnswer, question.options, userAnswers, historicalAnswer?.isWritten, historicalAnswer?.selfEvaluated]);

  // Alterna expansão da justificativa de uma alternativa específica
  const toggleOptionExplanation = (letter: string) => {
    setExpandedOptions((prev) => ({
      ...prev,
      [letter]: !prev[letter]
    }));
  };

  // Resolução estrita do gabarito oficial: obtido diretamente da coluna homologada do banco de dados
  const resolvedCorrectAnswer = useMemo(() => {
    const rawAnswer = activeQuestion.correctAnswer || question.correctAnswer;
    return normalizeOfficialAnswerKey(rawAnswer, {
      isDiscursive: isWrittenQuestion,
      isAnulada: Boolean(activeQuestion.isAnulada)
    });
  }, [activeQuestion.correctAnswer, question.correctAnswer, activeQuestion.isAnulada, isWrittenQuestion]);

  // Separação inteligente das justificativas das alternativas, comentário final, motivo de erro e take-home message
  const { optionExplanations, finalCommentary, mainErrorReason, takeHomeMessage, guidelineEvolution, references } = useMemo(() => {
    const rawCommentary = activeQuestion.commentary || '';
    const explanations: Record<string, string> = {};

    // 1. Justificativas diretas de activeQuestion.options se existirem
    if (activeQuestion.options) {
      activeQuestion.options.forEach((opt: { letter: string; text: string; explanation?: string }) => {
        if (opt.explanation) {
          explanations[opt.letter] = opt.explanation;
        }
      });
    }

    let cleanedFinal = rawCommentary;
    let extractedError = activeQuestion.mainErrorReason || '';
    let extractedTakeHome = activeQuestion.takeHomeMessage || '';
    let extractedGuideline = activeQuestion.guidelineEvolution || '';
    let extractedRefs: string[] = activeQuestion.references ? [...activeQuestion.references] : [];

    // Sanitização canônica completa (remove resíduos de \u00A0, \u200B, tags HTML e concorrentes)
    const sanitizeText = (txt: string): string => {
      return sanitizeMedicalText(txt);
    };

    // Extração de Evolução de Diretrizes
    if (!extractedGuideline) {
      const gRegex = /(?:^|\n)\s*(?:#{1,4}\s*|\*{1,2})?(?:Evolução de Diretrizes(?:\s*(?:&|e)\s*Contexto Histórico)?|Contexto Histórico(?:\s*da Banca)?|Mudança de Diretriz(?:es)?|Diretrizes Anteriores vs Atuais|Atualização de Conduta)\*{0,2}:?\s*([\s\S]*?)(?=(?:\n\s*\n\s*(?:#{1,4}\s*|\*{1,2})?(?:Take-Home Message|Pérola Prática|Principal Motivo|Motivo de Erro|Referências|Base Teórica|Fontes|Gabarito)|$))/i;
      const gMatch = cleanedFinal.match(gRegex);
      if (gMatch) {
        extractedGuideline = gMatch[1].trim();
        cleanedFinal = cleanedFinal.replace(gMatch[0], '').trim();
      }
    }

    // Extração de Take-Home Message / Pérola Prática do comentário
    if (!extractedTakeHome) {
      const thRegex = /(?:^|\n)\s*(?:#{1,4}\s*|\*{1,2}|💡\s*)*(?:Take[- ]?Home Message(?:\s*\([^)]+\))?|Mensagem-Chave|Pérola Prática(?: para Prova)?|Pérola Clínica|Clinical Pearl|Pérola de Prova)\*{0,2}:?\s*([\s\S]*?)(?=(?:\n\s*\n\s*(?:#{1,4}\s*|\*{1,2}|💡\s*)*(?:Principal Motivo|Principal Erro|Motivo (?:de|do) Erro|Armadilha|Evolução de Diretrizes|Referências|Base Teórica|Fontes|Gabarito)|$))/i;
      const thMatch = cleanedFinal.match(thRegex);
      if (thMatch) {
        extractedTakeHome = thMatch[1].trim();
        cleanedFinal = cleanedFinal.replace(thMatch[0], '').trim();
      }
    }

    // Extração do Principal Motivo de Erro / Armadilha da Questão
    if (!extractedError) {
      const errRegex = /(?:^|\n)\s*(?:#{1,4}\s*|\*{1,2}|⚠️\s*)*(?:Principal Motivo (?:de Erro|do Erro|que Leva ao Erro)(?:\s*\([^)]+\))?|Principal Erro|Motivo (?:de|do) Erro|Armadilha da Questão|Pegadinha de Prova|Onde o Aluno Costuma Errar)\*{0,2}:?\s*([\s\S]*?)(?=(?:\n\s*\n\s*(?:#{1,4}\s*|\*{1,2}|💡\s*)*(?:Take[- ]?Home Message|Pérola Prática|Evolução de Diretrizes|Referências|Base Teórica|Fontes|Gabarito)|$))/i;
      const errMatch = cleanedFinal.match(errRegex);
      if (errMatch) {
        extractedError = errMatch[1].trim();
        cleanedFinal = cleanedFinal.replace(errMatch[0], '').trim();
      }
    }

    // Extração de Referências Teóricas
    if (extractedRefs.length === 0) {
      const refRegex = /(?:^|\n)\s*(?:#{1,4}\s*|\*{1,2})?(?:Referências(?:\s+(?:Bibliográficas|Teóricas))?|Fontes Bibliográficas|Base Teórica(?:\s*(?:Consultada|(?:&|e)\s*Diretrizes(?:\s+Médicas)?|(?:&|e)\s*Referências(?:\s+Bibliográficas)?))?)\*{0,2}:?\s*([\s\S]*?)(?=(?:\n\s*\n\s*(?:#{1,4}\s*|\*{1,2})?(?:Take-Home Message|Pérola Prática|Principal Motivo|Evolução de Diretrizes)|$))/i;
      const refMatch = cleanedFinal.match(refRegex);
      if (refMatch) {
        const lines = refMatch[1]
          .split('\n')
          .map((l) => l.replace(/^[•\-*]\s*/, '').trim())
          .filter(Boolean);
        extractedRefs = lines;
        cleanedFinal = cleanedFinal.replace(refMatch[0], '').trim();
      }
    }

    // Detecta bloco "Análise das Alternativas"
    const altBlockRegex = /(?:^|\n)\s*(?:#{1,4}\s*|\*{1,2})?(?:Análise das Alternativas|Comentário das Alternativas|Justificativa das Alternativas|Alternativas)\*{0,2}:?([\s\S]*?)(?=(?:\n\s*\n\s*(?:#{1,4}\s*|\*{1,2})?(?:Comentário Final|Resumo Clínico|Pérola Prática|Clinical Pearl|Take-Home|Principal Motivo|Evolução|Referências|Base Teórica|Gabarito Oficial)|$))/i;
    const match = cleanedFinal.match(altBlockRegex);

    if (match) {
      const blockText = match[1];
      const itemRegex = /(?:^[•\-*]?\s*(?:Alternativa|Opção)?\s*([A-E])\s*(?:\([^)]+\))?[:.]?\s*)([\s\S]*?)(?=(?:^[•\-*]?\s*(?:Alternativa|Opção)?\s*[A-E]\s*(?:\([^)]+\))?[:.]?\s*)|$)/gim;
      let itemMatch: RegExpExecArray | null;
      while ((itemMatch = itemRegex.exec(blockText)) !== null) {
        const letter = itemMatch[1].toUpperCase();
        const text = sanitizeText(itemMatch[2].trim());
        if (text && !explanations[letter]) {
          explanations[letter] = text;
        }
      }
      cleanedFinal = cleanedFinal.replace(match[0], '').replace(/\n{3,}/g, '\n\n').trim();
    } else {
      const standaloneAltRegex = /(?:^[•\-*]\s*(?:Alternativa|Opção)\s*([A-E])\s*(?:\([^)]+\))?[:.]?\s*)([\s\S]*?)(?=(?:^[•\-*]\s*(?:Alternativa|Opção)\s*[A-E])|\n\n|$)/gim;
      let foundAny = false;
      let itemMatch: RegExpExecArray | null;
      while ((itemMatch = standaloneAltRegex.exec(cleanedFinal)) !== null) {
        const letter = itemMatch[1].toUpperCase();
        const text = sanitizeText(itemMatch[2].trim());
        if (text && !explanations[letter]) {
          explanations[letter] = text;
          foundAny = true;
        }
      }
      if (foundAny) {
        cleanedFinal = cleanedFinal.replace(standaloneAltRegex, '').replace(/\n{3,}/g, '\n\n').trim();
      }
    }

    cleanedFinal = sanitizeText(cleanedFinal)
      .replace(/^Gabarito Oficial:\s*Alternativa\s*[A-E]\.?\s*/im, '')
      .replace(/^Resumo Clínico e Diagnóstico:\s*/im, '')
      .replace(/^Resumo Clínico:\s*/im, '')
      .trim();

    extractedError = sanitizeText(extractedError);

    extractedTakeHome = sanitizeText(extractedTakeHome)
      .replace(/^\(?\s*Pérola Prática\s*[:)]?\s*/i, '')
      .trim();

    extractedGuideline = sanitizeText(extractedGuideline)
      .replace(/^(?:(?:&|e)\s*)?Contexto Histórico(?:\s*da Banca)?[:\s]*/i, '')
      .replace(/^da Banca[:\s]*/i, '')
      .trim();

    extractedRefs = extractedRefs
      .map(sanitizeText)
      .filter((r) => !/^(te[oó]ricas?|base te[oó]rica|refer[eê]ncias?)\b/i.test(r.trim()));

    if (!cleanedFinal.trim() && resolvedCorrectAnswer && !isWrittenQuestion) {
      cleanedFinal = `Gabarito Oficial: Alternativa ${resolvedCorrectAnswer}.`;
    }

    return {
      optionExplanations: explanations,
      finalCommentary: cleanedFinal,
      mainErrorReason: extractedError,
      takeHomeMessage: extractedTakeHome,
      guidelineEvolution: extractedGuideline,
      references: extractedRefs
    };
  }, [
    activeQuestion.commentary,
    activeQuestion.options,
    resolvedCorrectAnswer,
    isWrittenQuestion,
    activeQuestion.mainErrorReason,
    activeQuestion.takeHomeMessage,
    activeQuestion.guidelineEvolution,
    activeQuestion.references
  ]);

  // Helper que verifica se o caractere faz parte de uma palavra (suporte a acentuação e números)
  const _isWordCharacter = (char: string) => /[\p{L}\p{N}_]/u.test(char);

  // Ajusta a selecao sem jamais invadir palavras adjacentes atraves de espacos em branco
  const cleanAndSnapRange = (range: Range): string => {
    try {
      if (range.startContainer === range.endContainer && range.startContainer.nodeType === Node.TEXT_NODE) {
        const text = range.startContainer.textContent || '';
        let start = range.startOffset;
        let end = range.endOffset;

        // Se comecar sobre espaco, avanca para a primeira letra
        while (start < end && /\s/.test(text[start])) {
          start++;
        }

        // Se terminar sobre espaco, recua para a ultima letra
        while (end > start && /\s/.test(text[end - 1])) {
          end--;
        }

        range.setStart(range.startContainer, start);
        range.setEnd(range.endContainer, end);
      }
    } catch {
      // fallback silencioso
    }

    return range.toString().trim();
  };

  const extractContextAroundRange = (range: Range) => {
    let prefix = '';
    let suffix = '';
    try {
      const container = range.commonAncestorContainer.nodeType === Node.TEXT_NODE
        ? range.commonAncestorContainer.parentElement
        : (range.commonAncestorContainer as HTMLElement);

      if (container) {
        const preRange = document.createRange();
        preRange.selectNodeContents(container);
        preRange.setEnd(range.startContainer, range.startOffset);
        prefix = preRange.toString().slice(-30);

        const postRange = document.createRange();
        postRange.selectNodeContents(container);
        postRange.setStart(range.endContainer, range.endOffset);
        suffix = postRange.toString().slice(0, 30);
      }
    } catch {
      // fallback
    }
    return { prefix, suffix };
  };

  // Captura selecao de texto dentro do enunciado, alternativas, justificativas e comentarios
  const handleTextSelectionMouseUp = () => {
    const selection = window.getSelection();
    if (!selection || selection.isCollapsed) {
      return;
    }

    const rawText = selection.toString().trim();
    if (rawText.length < 1) {
      return;
    }

    const anchorNode = selection.anchorNode;
    const focusNode = selection.focusNode;
    if (!anchorNode || !focusNode) return;

    const anchorEl = anchorNode.nodeType === Node.ELEMENT_NODE
      ? (anchorNode as Element)
      : anchorNode.parentElement;
    const focusEl = focusNode.nodeType === Node.ELEMENT_NODE
      ? (focusNode as Element)
      : focusNode.parentElement;

    if (
      anchorEl?.closest('button, input, textarea, [data-no-highlight="true"]') ||
      focusEl?.closest('button, input, textarea, [data-no-highlight="true"]')
    ) {
      return;
    }

    const isAnchorInContent = Boolean(anchorEl?.closest('[data-highlightable="true"]'));
    const isFocusInContent = Boolean(focusEl?.closest('[data-highlightable="true"]'));

    if (!isAnchorInContent && !isFocusInContent) {
      return;
    }

    isTextSelectionRef.current = true;
    setTimeout(() => {
      isTextSelectionRef.current = false;
    }, 200);

    let textToHighlight = rawText;
    let prefix = '';
    let suffix = '';
    try {
      const range = selection.getRangeAt(0);
      const snapped = cleanAndSnapRange(range);
      if (snapped && snapped.length >= 1) {
        textToHighlight = snapped;
      }
      const ctx = extractContextAroundRange(range);
      prefix = ctx.prefix;
      suffix = ctx.suffix;
    } catch {
      // fallback com rawText
    }

    if (textToHighlight.length >= 1) {
      if (isStrikethroughActive) {
        addHighlight(textToHighlight, 'yellow', 'strike', prefix, suffix);
      } else {
        addHighlight(textToHighlight, activeHighlighterColor, 'highlight', prefix, suffix);
      }
    }
  };

  const handleTextSelectionTouchEnd = () => {
    // Aguarda 60ms no mobile para que as alças nativas de seleção do iOS/Android estabilizem o Range
    window.setTimeout(() => {
      handleTextSelectionMouseUp();
    }, 60);
  };

  // Listener para riscar imediatamente caso o usuario tenha texto selecionado e clique na barra superior
  useEffect(() => {
    const handleApplyStrike = () => {
      const selection = window.getSelection();
      if (!selection || selection.isCollapsed) {
        return;
      }
      try {
        const range = selection.getRangeAt(0);
        const snappedText = cleanAndSnapRange(range);
        const ctx = extractContextAroundRange(range);
        if (snappedText.length >= 2) {
          addHighlight(snappedText, 'yellow', 'strike', ctx.prefix, ctx.suffix);
        }
      } catch {
        const raw = selection.toString().trim();
        if (raw.length >= 2) {
          addHighlight(raw, 'yellow', 'strike');
        }
      }
    };

    window.addEventListener('apply-strikethrough-selection', handleApplyStrike);
    return () => window.removeEventListener('apply-strikethrough-selection', handleApplyStrike);
  }, [addHighlight, isStrikethroughActive]);

  // Alterna o corte/risco de uma alternativa (eliminar distrator)
  const toggleEliminateByLetter = (letter: string) => {
    if (isAnswered) return;
    const willEliminate = !eliminatedOptions[letter];
    if (willEliminate && pendingSelected === letter) {
      setPendingSelected(null);
    }
    setEliminatedOptions((prev) => ({
      ...prev,
      [letter]: willEliminate
    }));
  };

  const toggleEliminateOption = (letter: string, e: React.MouseEvent) => {
    e.stopPropagation();
    toggleEliminateByLetter(letter);
  };

  // Seleciona a alternativa ou expande justificativa pós-resolução
  const handleSelectOption = (letter: 'A' | 'B' | 'C' | 'D' | 'E') => {
    // Se o usuário estava apenas selecionando/marcando texto com o mouse, não altera a opção
    if (isTextSelectionRef.current) {
      return;
    }
    const currentSel = typeof window !== 'undefined' ? window.getSelection() : null;
    if (currentSel && !currentSel.isCollapsed && currentSel.toString().trim().length > 0) {
      return;
    }

    if (isAnswered) {
      toggleOptionExplanation(letter);
      return;
    }
    // Se estava riscada, desseleciona o risco ao escolher
    if (eliminatedOptions[letter]) {
      setEliminatedOptions((prev) => ({ ...prev, [letter]: false }));
    }
    setPendingSelected(letter);

    // Pré-carregamento instantâneo em background (enquanto o aluno lê/revisa antes de clicar em Resolver)
  };

  // Permite ao aluno re-resolver a questão já respondida
  const handleStartReSolve = () => {
    setIsAnswered(false);
    setPendingSelected(null);
    setShowCommentary(false);
    setShowPreviousDraft(false);
    setWrittenSelfEval(null);
    attemptRef.current = null;
    setSolveAttempt(prev => {
      const next = prev + 1;
      try {
        if (inkOwner?.id) {
          localStorage.setItem(`question_attempt_${inkOwner.id}_${question.id}`, String(next));
        }
        localStorage.setItem(`question_attempt_${question.id}`, String(next));
      } catch { }
      return next;
    });
  };

  const submitAnswer = async (
    answer: { selectedOption: 'A' | 'B' | 'C' | 'D' | 'E' } | { writtenAnswer: string; selfEvaluatedCorrect?: boolean },
    isRetry = false
  ) => {
    if ((!isRetry && isAnswered && !('selfEvaluatedCorrect' in answer && typeof answer.selfEvaluatedCorrect === 'boolean')) || isSubmittingAnswer) return;
    setSolveError(null);
    setPendingRetryAnswer(null);
    const targetQuestionId = question.id;
    const key = JSON.stringify([targetQuestionId, answer]);
    if (attemptRef.current?.key !== key) attemptRef.current = { key, id: crypto.randomUUID() };

    // Fast-path otimista visual (0 ms) quando a resolução já está no cache seguro (Pro/Premium)
    const cachedRes = 'selectedOption' in answer ? getQuestionResolution(targetQuestionId) : undefined;
    const hasOptimisticResolution = !isRetry && Boolean(
      cachedRes && (cachedRes.correctAnswer || cachedRes.isAnulada || cachedRes.commentary)
    );

    if (hasOptimisticResolution && cachedRes) {
      setResolvedOverrides({
        correctAnswer: cachedRes.correctAnswer,
        commentary: cachedRes.commentary,
        options: cachedRes.options?.length ? cachedRes.options : question.options,
        isAnulada: cachedRes.isAnulada
      });
      setIsAnswered(true);
      setShowCommentary(true);
    } else if ('selfEvaluatedCorrect' in answer && typeof answer.selfEvaluatedCorrect === 'boolean') {
      setIsSavingSelfEval(true);
    } else {
      setIsSubmittingAnswer(true);
    }

    try {
      const headers = await getClientAuthHeaders();
      const response = await fetch('/api/questions/solve', {
        method: 'POST',
        headers,
        credentials: 'same-origin',
        body: JSON.stringify({ questionId: targetQuestionId, ...answer, attemptId: attemptRef.current.id })
      });
      const data = await response.json();
      if (!data.success) {
        if (activeQuestionIdRef.current === targetQuestionId && !hidePlanBadge && data.limitReached) {
          if (hasOptimisticResolution) {
            setIsAnswered(false);
            setShowCommentary(false);
          }
          openUpgradeModal(null, true);
          return;
        }
        throw new Error(data.error || 'Não foi possível salvar a resposta.');
      }

      const resolvedOptions = data.options?.length ? data.options : question.options;
      if (data.correctAnswer || data.isAnulada || data.commentary) {
        setQuestionResolution(targetQuestionId, {
          questionId: targetQuestionId,
          code: question.code,
          correctAnswer: data.correctAnswer || '',
          isAnulada: Boolean(data.isAnulada),
          commentary: data.commentary || '',
          options: resolvedOptions
        });
      }

      if (activeQuestionIdRef.current === targetQuestionId) {
        setResolvedOverrides({
          correctAnswer: data.correctAnswer,
          commentary: data.commentary,
          options: resolvedOptions,
          isAnulada: data.isAnulada
        });
        setIsAnswered(true);
        setShowCommentary(true);
        if ('writtenAnswer' in answer && typeof answer.selfEvaluatedCorrect !== 'boolean') {
          setOpenTopics((prev) => ({ ...prev, error: true, takeHome: true }));
        }
      }

      if ('selectedOption' in answer) {
        onAnswer(targetQuestionId, answer.selectedOption, data.isCorrect, {
          syncedRemotely: true,
          serverAnsweredAt: data.answeredAt
        });
      } else if ('writtenAnswer' in answer) {
        const hasSelfEval = typeof answer.selfEvaluatedCorrect === 'boolean';
        if (hasSelfEval && activeQuestionIdRef.current === targetQuestionId) {
          setWrittenSelfEval(answer.selfEvaluatedCorrect ? 'correct' : 'review');
        }
        if (typeof window !== 'undefined') {
          try {
            localStorage.removeItem(`hippocampus_written_draft_${inkOwner?.id || 'guest'}_${targetQuestionId}`);
          } catch { }
        }
        onAnswer(targetQuestionId, '', Boolean(data.isCorrect), {
          syncedRemotely: true,
          serverAnsweredAt: data.answeredAt,
          isWritten: true,
          writtenAnswer: answer.writtenAnswer,
          selfEvaluated: hasSelfEval
        });
      }
    } catch (error) {
      if (activeQuestionIdRef.current === targetQuestionId) {
        if ((hasOptimisticResolution || isRetry) && 'selectedOption' in answer) {
          setPendingRetryAnswer(answer);
        }
        setSolveError(error instanceof Error ? error.message : 'Falha na comunicação com o servidor.');
      }
    } finally {
      if (activeQuestionIdRef.current === targetQuestionId) {
        setIsSubmittingAnswer(false);
        setIsSavingSelfEval(false);
      }
    }
  };

  const handleWrittenSelfEval = (didPass: boolean) => {
    const trimmed = writtenAnswer.trim();
    if (!trimmed || isSavingSelfEval || isSubmittingAnswer) return;
    void submitAnswer({ writtenAnswer: trimmed, selfEvaluatedCorrect: didPass });
  };

  const handleRetryPersist = async () => {
    if (!pendingRetryAnswer || isSubmittingAnswer) return;
    await submitAnswer(pendingRetryAnswer, true);
  };

  const handleConfirmAnswer = () => {
    if (pendingSelected) return submitAnswer({ selectedOption: pendingSelected });
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Ignora digitação em campos de texto ou elementos editáveis
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (activeZoomImage) {
        if (e.key === 'Escape') setActiveZoomImage(null);
        return;
      }
      if (isFolderModalOpen || isFlashcardModalOpen) return;

      // Tecla Backspace ou Delete: Riscar / Cortar a alternativa selecionada pelo teclado (ou sob o mouse)
      if (e.key === 'Backspace' || e.key === 'Delete') {
        if (!isAnswered) {
          const targetLetter = (pendingSelected || hoveredOptionLetter) as 'A' | 'B' | 'C' | 'D' | 'E' | null;
          if (targetLetter) {
            e.preventDefault();
            const willEliminate = !eliminatedOptions[targetLetter];
            if (willEliminate && pendingSelected === targetLetter) {
              setPendingSelected(null);
            }
            setEliminatedOptions((prev) => ({
              ...prev,
              [targetLetter]: willEliminate
            }));
            return;
          }
        }
      }

      // Se pressionou C ou G e já respondeu, permite usar como atalho para Comentário do Professor / Gabarito
      if ((e.key === 'c' || e.key === 'C' || e.key === 'g' || e.key === 'G') && isAnswered) {
        e.preventDefault();
        setShowCommentary((prev) => !prev);
        return;
      }

      // Se pressionou V e já respondeu, permite alternar justificativa da opção selecionada ou em hover
      if ((e.key === 'v' || e.key === 'V') && isAnswered) {
        const targetLetter = (hoveredOptionLetter || pendingSelected || resolvedCorrectAnswer) as 'A' | 'B' | 'C' | 'D' | 'E' | undefined;
        if (targetLetter) {
          e.preventDefault();
          toggleOptionExplanation(targetLetter);
          return;
        }
      }

      // Teclas 1 a 5 ou A a E para seleção de alternativas
      const keyMap: Record<string, 'A' | 'B' | 'C' | 'D' | 'E'> = {
        '1': 'A',
        '2': 'B',
        '3': 'C',
        '4': 'D',
        '5': 'E',
        Digit1: 'A',
        Digit2: 'B',
        Digit3: 'C',
        Digit4: 'D',
        Digit5: 'E',
        Numpad1: 'A',
        Numpad2: 'B',
        Numpad3: 'C',
        Numpad4: 'D',
        Numpad5: 'E',
        a: 'A',
        b: 'B',
        c: 'C',
        d: 'D',
        e: 'E',
        A: 'A',
        B: 'B',
        C: 'C',
        D: 'D',
        E: 'E',
        KeyA: 'A',
        KeyB: 'B',
        KeyC: 'C',
        KeyD: 'D',
        KeyE: 'E'
      };

      const letter = keyMap[e.key] || keyMap[e.code];
      if (letter) {
        const hasOption = activeQuestion.options?.some((opt) => opt.letter === letter);
        if (hasOption) {
          if (!isAnswered) {
            e.preventDefault();
            handleSelectOption(letter);
          } else {
            e.preventDefault();
            toggleOptionExplanation(letter);
          }
        }
        return;
      }

      // Tecla Enter para finalizar (confirmar resposta da questão)
      if (e.key === 'Enter') {
        if (!isAnswered && pendingSelected && !isSubmittingAnswer) {
          e.preventDefault();
          handleConfirmAnswer();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isAnswered, pendingSelected, question, isFolderModalOpen, isFlashcardModalOpen, hoveredOptionLetter, activeZoomImage]);

  // Mapeamento dinâmico de 5 níveis de fontes ergonômicas com alta visibilidade médica
  const statementSizeClass =
    fontSize === 'xs'
      ? 'text-[14px] sm:text-[14.5px] leading-[1.65]'
      : fontSize === 'sm'
        ? 'text-[15px] sm:text-[15.5px] leading-[1.75]'
        : fontSize === 'base'
          ? 'text-[16.5px] sm:text-[17px] leading-[1.8]'
          : fontSize === 'lg'
            ? 'text-[18px] sm:text-[19px] leading-[1.85]'
            : 'text-[20px] sm:text-[21px] leading-[1.9]';

  const optionSizeClass =
    fontSize === 'xs'
      ? 'text-[12.5px] sm:text-[13px] leading-relaxed'
      : fontSize === 'sm'
        ? 'text-[13.5px] sm:text-[14px] leading-relaxed'
        : fontSize === 'base'
          ? 'text-[14.5px] sm:text-[15px] leading-relaxed'
          : fontSize === 'lg'
            ? 'text-[16px] sm:text-[17px] leading-relaxed'
            : 'text-[17.5px] sm:text-[18.5px] leading-relaxed';

  const optionPaddingClass =
    fontSize === 'xs'
      ? 'p-2 sm:p-3 rounded-xl gap-2 sm:gap-3'
      : fontSize === 'sm'
        ? 'p-2.5 sm:p-4 rounded-xl gap-2.5 sm:gap-3.5'
        : fontSize === 'base'
          ? 'p-3 sm:p-4.5 rounded-xl gap-2.5 sm:gap-4'
          : fontSize === 'lg'
            ? 'p-3.5 sm:p-5.5 rounded-2xl gap-3 sm:gap-4.5'
            : 'p-4 sm:p-6 rounded-2xl gap-3.5 sm:gap-5';

  const badgeSizeClass =
    fontSize === 'xs'
      ? 'w-6 h-6 sm:w-6.5 sm:h-6.5 text-[11px] font-black shrink-0'
      : fontSize === 'sm'
        ? 'w-6.5 h-6.5 sm:w-7 sm:h-7 text-xs font-black shrink-0'
        : fontSize === 'base'
          ? 'w-7 h-7 sm:w-8 sm:h-8 text-xs sm:text-sm font-black shrink-0'
          : fontSize === 'lg'
            ? 'w-8 h-8 sm:w-9 sm:h-9 text-xs sm:text-sm font-black shrink-0'
            : 'w-9 h-9 sm:w-10 sm:h-10 text-sm sm:text-base font-black shrink-0';

  // Tamanho substancialmente ampliado e ergonômico para justificativas e comentários médicos
  const justificationSizeClass =
    fontSize === 'xs'
      ? 'text-[13px] sm:text-[13.5px] leading-relaxed'
      : fontSize === 'sm'
        ? 'text-[14px] sm:text-[14.5px] leading-relaxed'
        : fontSize === 'base'
          ? 'text-[15.5px] sm:text-[16px] leading-relaxed'
          : fontSize === 'lg'
            ? 'text-[17px] sm:text-[17.5px] leading-relaxed'
            : 'text-[18.5px] sm:text-[19px] leading-relaxed';

  // Renderizador do enunciado e textos com suporte a destaques múltiplos do marca-texto e sanitização médica
  const _renderHighlightedStatement = (statement: string) => {
    return renderHighlightedText(statement);
  };

  const isAnuladaQuestion = Boolean(activeQuestion.isAnulada || resolvedCorrectAnswer.toUpperCase() === 'ANULADA');
  const isResolutionLoading = Boolean(isAnswered && isLoadingResolution && !resolvedCorrectAnswer);
  const hasHistoricalAnswer = Boolean(
    historicalAnswer &&
    (historicalAnswer.letter || historicalAnswer.isWritten || (historicalAnswer as { selectedOption?: string }).selectedOption)
  );
  const hasPreviousAnswer = Boolean(userAnswer !== undefined || hasHistoricalAnswer);
  const previousIsCorrect = Boolean(
    historicalAnswer && typeof historicalAnswer.isCorrect === 'boolean'
      ? (isAnuladaQuestion || historicalAnswer.isCorrect)
      : userAnswer
        ? (isAnuladaQuestion || (resolvedCorrectAnswer ? userAnswer === resolvedCorrectAnswer : false))
        : false
  );
  const isUserCorrect = isAnswered && (isAnuladaQuestion || (isWrittenQuestion ? writtenSelfEval === 'correct' : pendingSelected === resolvedCorrectAnswer));
  const isWrittenPendingSelfEval = Boolean(isAnswered && isWrittenQuestion && !isAnuladaQuestion && writtenSelfEval === null);

  const selectionColorClass = isStrikethroughActive
    ? 'selection:bg-rose-200 dark:selection:bg-rose-900 selection:text-rose-950 dark:selection:text-rose-100'
    : activeHighlighterColor === 'green'
      ? 'selection:bg-emerald-300 dark:selection:bg-emerald-400 selection:text-black dark:selection:text-black'
      : activeHighlighterColor === 'pink'
        ? 'selection:bg-pink-300 dark:selection:bg-pink-400 selection:text-black dark:selection:text-black'
        : activeHighlighterColor === 'blue'
          ? 'selection:bg-sky-300 dark:selection:bg-sky-400 selection:text-black dark:selection:text-black'
          : activeHighlighterColor === 'orange'
            ? 'selection:bg-orange-300 dark:selection:bg-orange-400 selection:text-black dark:selection:text-black'
            : activeHighlighterColor === 'purple'
              ? 'selection:bg-purple-300 dark:selection:bg-purple-400 selection:text-black dark:selection:text-black'
              : 'selection:bg-amber-300 dark:selection:bg-amber-400 selection:text-black dark:selection:text-black';

  // Origem robusta da questão: prioriza a sigla da banca e a instituição real, evitando rótulos genéricos
  const displayOrigin = useMemo(() => {
    const rawBanca = (activeQuestion.banca || question.banca || '').trim();
    const rawInst = (activeQuestion.institution || question.institution || '').trim();
    if (rawBanca && rawBanca !== 'Oficial' && rawBanca !== 'Banca Oficial') {
      return rawBanca;
    }
    if (rawInst && rawInst !== 'Oficial' && rawInst !== 'Banca Oficial') {
      return rawInst;
    }
    if (activeQuestion.code || question.code) {
      const code = activeQuestion.code || question.code || '';
      const parts = code.split('-');
      if (parts.length >= 3 && parts[0] && parts[0] !== 'BANCA' && parts[0] !== 'OFICIAL') {
        return parts[0];
      }
    }
    return rawBanca || rawInst || 'Banca Oficial';
  }, [activeQuestion.banca, activeQuestion.institution, activeQuestion.code, question.banca, question.institution, question.code]);

  // Ano robusto: extrai ano histórico do código caso o ano cadastrado seja nulo ou padrão 2024
  const displayYear = useMemo(() => {
    const code = activeQuestion.code || question.code || '';
    if (code) {
      const m = code.match(/-(\d{4})-/);
      if (m) {
        const codeYear = parseInt(m[1], 10);
        if (codeYear >= 2000 && codeYear <= 2030) {
          const currentYear = activeQuestion.year || question.year;
          if (!currentYear || (currentYear === 2024 && codeYear !== 2024)) {
            return codeYear;
          }
        }
      }
    }
    return activeQuestion.year || question.year || 2024;
  }, [activeQuestion.year, activeQuestion.code, question.year, question.code]);

  return (
    <article
      onMouseUp={handleTextSelectionMouseUp}
      onTouchEnd={handleTextSelectionTouchEnd}
      className={`bento-card bg-white dark:bg-[var(--bg-card)] border border-zinc-200 dark:border-zinc-800/80 rounded-2xl sm:rounded-2xl p-4 sm:p-6 lg:p-8 shadow-sm space-y-5 sm:space-y-6 relative isolate overflow-hidden transition-all ${selectionColorClass}`}
    >
      <StudyInkLayer
        content={`${inkContext}:${question.id}`}
        attemptNumber={solveAttempt}
        showPreviousAttempt={showPreviousDraft}
        onTogglePreviousAttempt={() => setShowPreviousDraft(prev => !prev)}
        choose={isAnswered || isWrittenQuestion ? undefined : letter => { const option = activeQuestion.options?.find(item => item.letter === letter); if (option) handleSelectOption(option.letter) }}
        eliminate={isAnswered || isWrittenQuestion ? undefined : letter => { const option = activeQuestion.options?.find(item => item.letter === letter); if (option) toggleEliminateByLetter(option.letter) }}
      />
      {legacyPreview.length > 0 && <details><summary>Recuperar grifos antigos deste navegador ({legacyPreview.length})</summary>
        <ul>{legacyPreview.map(mark => <li key={mark.id}>{mark.text}</li>)}</ul>
        <button onClick={() => { setHighlights(h => [...h, ...legacyPreview]); setLegacyPreview([]) }}>Importar para esta questão</button>
        <button onClick={() => setLegacyPreview([])}>Ignorar</button>
      </details>}
      {/* Header Reorganizado: Origem da Questão (Esquerda) + Ações e Contador (Direita) */}
      <div
        data-no-highlight="true"
        className="flex flex-col gap-3 pb-4 border-b border-zinc-100 dark:border-zinc-800/80 select-none"
      >
        {/* Linha Principal do Topo */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          {/* Canto Superior Esquerdo: Origem da Questão (Banca • Ano) + Status Resolvida */}
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="secondary" size="md" className="gap-1.5 font-bold">
              <Building className="w-3.5 h-3.5" style={{ color: accentConfig.primaryHex }} />
              <span>{displayOrigin}</span>
              <span className="text-zinc-400">•</span>
              <span>{displayYear}</span>
            </Badge>

            {/* Badge de Cota Diária do Plano Free (10 questões/dia) */}
            {userPlan === 'free' && !hidePlanBadge && (
              <Button
                type="button"
                variant="outline"
                size="xs"
                onClick={() => openUpgradeModal(null, dailyResolvedCount >= 10)}
                title="Você tem 10 questões gratuitas por dia. Clique para desbloquear o acesso ilimitado!"
                className="border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400 hover:bg-amber-500/20 shadow-2xs font-bold"
                leftIcon={<Zap className="w-3 h-3 text-amber-500 fill-amber-500" />}
              >
                <span>{dailyResolvedCount}/10 hoje</span>
                <span className="text-[10px] underline ml-0.5 font-extrabold">Liberar Ilimitado</span>
              </Button>
            )}

            {/* Mini-card de Status de Resolução / Tentativas */}
            {isAnswered ? (
              <div
                className={`flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-bold rounded-xl border shadow-xs transition-all ${isAnuladaQuestion
                  ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800/60 text-amber-800 dark:text-amber-300'
                  : isWrittenPendingSelfEval
                    ? 'bg-[var(--accent-subtle)] border-[var(--accent-border)] text-[var(--primary-color)]'
                    : isUserCorrect
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/60 text-emerald-800 dark:text-emerald-300'
                      : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800/60 text-rose-800 dark:text-rose-300'
                  }`}
              >
                {isAnuladaQuestion ? (
                  <AlertCircle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                ) : isWrittenPendingSelfEval ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-[var(--primary-color)] shrink-0" />
                ) : isUserCorrect ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                ) : (
                  <XCircle className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0" />
                )}
                <span>
                  {isWrittenPendingSelfEval
                    ? 'Resposta enviada'
                    : isWrittenQuestion && writtenSelfEval === 'review'
                      ? 'Marcada para revisão'
                      : 'Resolvida nesta sessão'}
                </span>

                {/* Botão Refazer (só após já ter feito a questão) + Indicador de ordinal (2ª vez, etc.) */}
                <div className="inline-flex items-center gap-1">
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    onClick={handleStartReSolve}
                    title="Resolver novamente esta questão (iniciar nova tentativa com rascunho limpo)"
                    className="ml-1 h-5 px-1.5 py-0 text-[10px] font-extrabold bg-white dark:bg-zinc-900 border-current cursor-pointer"
                    leftIcon={<RotateCcw className="w-2.5 h-2.5" />}
                  >
                    Refazer
                  </Button>
                  {solveAttempt > 1 && (
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30">
                      {solveAttempt}ª vez
                    </span>
                  )}
                </div>
              </div>
            ) : solveAttempt > 1 ? (
              /* Em andamento na 2ª vez ou superior: badge informativo, sem botão Refazer repetido */
              <div className="flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-bold rounded-xl border shadow-xs bg-amber-50/80 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800/60 text-amber-800 dark:text-amber-300">
                <RotateCcw className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                <span>{solveAttempt}ª vez</span>
              </div>
            ) : hasPreviousAnswer ? (
              /* Resolvida em sessão anterior histórica */
              <div
                className={`flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-bold rounded-xl border shadow-xs transition-all ${isAnuladaQuestion
                  ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800/60 text-amber-800 dark:text-amber-300'
                  : previousIsCorrect
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/60 text-emerald-800 dark:text-emerald-300'
                    : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800/60 text-rose-800 dark:text-rose-300'
                  }`}
              >
                {isAnuladaQuestion ? (
                  <AlertCircle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                ) : previousIsCorrect ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                ) : (
                  <XCircle className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0" />
                )}
                <span>Resolvida anteriormente</span>
              </div>
            ) : null}

            {/* Borracha rápida de limpar destaques se houver marcações na questão */}
            {highlights.length > 0 && (
              <Button
                type="button"
                variant="outline"
                size="xs"
                onClick={clearAllHighlights}
                title={`Limpar ${highlights.length} marcação(ões) desta questão`}
                className="text-[11px] font-semibold text-rose-600 hover:text-rose-700 dark:text-rose-400 dark:hover:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 border-rose-200 dark:border-rose-900/50"
                leftIcon={<Eraser className="w-3.5 h-3.5" />}
              >
                Limpar ({highlights.length})
              </Button>
            )}
          </div>

          {/* Canto Superior Direito: Ações (Criar Flashcards, Detalhes, Rever Rascunho, Salvar na Pasta, Anotação) + Contador da Questão */}
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 min-w-0 max-w-full">
            {/* Botão Criar Flashcards (simples, ao lado de Visualizar detalhes) */}
            <Button
              type="button"
              variant={createdFlashcardsCount > 0 ? 'secondary' : 'outline'}
              size="xs"
              onClick={() => setIsFlashcardModalOpen(true)}
              className="h-8 px-2.5 text-[11px] font-bold rounded-xl shadow-xs whitespace-nowrap text-zinc-700 dark:text-zinc-200"
              style={createdFlashcardsCount > 0 ? {
                backgroundColor: accentConfig.bgRgba,
                borderColor: accentConfig.borderRgba,
                color: accentConfig.primaryHex
              } : undefined}
              title="Criar flashcards a partir desta questão"
              aria-label="Criar Flashcards"
              leftIcon={
                <Layers
                  className="w-3.5 h-3.5 text-zinc-400"
                  style={createdFlashcardsCount > 0 ? { color: accentConfig.primaryHex } : undefined}
                />
              }
            >
              {createdFlashcardsCount > 0 ? (
                <span className="tabular-nums">Criar Flashcards ({createdFlashcardsCount})</span>
              ) : (
                'Criar Flashcards'
              )}
            </Button>

            {/* Botão para Revelar/Ocultar detalhes da questão (Apenas Ícone) */}
            <Button
              type="button"
              variant={showDetails ? 'secondary' : 'outline'}
              size="icon"
              onClick={toggleShowDetails}
              className="w-8 h-8 rounded-xl shadow-xs"
              style={showDetails ? {
                backgroundColor: accentConfig.bgRgba,
                borderColor: accentConfig.borderRgba,
                color: accentConfig.primaryHex
              } : undefined}
              title={showDetails ? 'Ocultar detalhes extras da questão' : 'Visualizar detalhes extras (especialidade, nível e temas)'}
              aria-label={showDetails ? 'Ocultar detalhes extras' : 'Visualizar detalhes extras'}
            >
              {showDetails ? (
                <EyeOff className="w-3.5 h-3.5" style={{ color: accentConfig.primaryHex }} />
              ) : (
                <Eye className="w-3.5 h-3.5 text-zinc-400" />
              )}
            </Button>

            {/* Botão de Rever Rascunho da Tentativa Anterior (colado ao lado do olho, sem ícone de olho) */}
            {solveAttempt > 1 && (
              <Button
                type="button"
                variant={showPreviousDraft ? 'secondary' : 'outline'}
                size="xs"
                onClick={() => setShowPreviousDraft(prev => !prev)}
                className={`h-8 px-2.5 text-[11px] font-bold rounded-xl shadow-xs cursor-pointer whitespace-nowrap transition-all ${showPreviousDraft
                  ? 'bg-amber-500/20 text-amber-600 dark:text-amber-300 border-amber-500/40 ring-1 ring-amber-500/30'
                  : 'text-zinc-600 dark:text-zinc-300'
                  }`}
                title={showPreviousDraft ? 'Ocultar rascunhos da tentativa anterior' : 'Rever rascunhos da tentativa anterior'}
              >
                {showPreviousDraft ? 'Ocultar rascunho' : 'Rever rascunho'}
              </Button>
            )}

            {/* Botão de Salvar em Pasta Personalizada (Apenas Ícone) */}
            {folders && onSaveToFolder && (
              <Button
                type="button"
                variant={savedFolderIds.length > 0 ? 'secondary' : 'outline'}
                size="icon"
                onClick={() => setIsFolderModalOpen(true)}
                className="w-8 h-8 rounded-xl shadow-xs p-0 justify-center shrink-0"
                style={savedFolderIds.length > 0 ? {
                  backgroundColor: accentConfig.bgRgba,
                  borderColor: accentConfig.borderRgba,
                  color: accentConfig.primaryHex
                } : undefined}
                title={savedFolderIds.length > 0 ? `Salva em ${savedFolderIds.length} pasta(s)` : 'Salvar esta questão em uma pasta de estudos'}
                aria-label={savedFolderIds.length > 0 ? `Salva em ${savedFolderIds.length} pasta(s)` : 'Salvar em pasta'}
              >
                <FolderPlus
                  className="w-3.5 h-3.5 transition-transform"
                  style={{
                    color: savedFolderIds.length > 0 ? accentConfig.primaryHex : undefined
                  }}
                />
              </Button>
            )}

            {/* Botão de Anotação Clínica Pessoal (Apenas Ícone) */}
            <Button
              type="button"
              variant={studentNote.trim() ? 'secondary' : 'outline'}
              size="icon"
              onClick={() => setIsNoteOpen(prev => !prev)}
              className="w-8 h-8 rounded-xl shadow-xs relative p-0 justify-center shrink-0"
              title="Anotações e lembretes pessoais para esta questão"
              aria-label="Anotações pessoais"
            >
              <StickyNote className="w-3.5 h-3.5 text-amber-500" />
              {studentNote.trim() && (
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500 absolute top-1.5 right-1.5 ring-1 ring-white dark:ring-zinc-950" />
              )}
            </Button>

            {/* Contador de Questão (1/50) */}
            <div className="ml-1 pl-2 border-l border-zinc-200 dark:border-zinc-800">
              <span className="text-xs sm:text-sm font-sans font-black text-zinc-700 dark:text-zinc-300 whitespace-nowrap">
                {index + 1}/{total}
              </span>
            </div>
          </div>
        </div>

        {/* Linha 2: Badges Médicos & Hierarquia Temática (Visíveis quando showDetails está ativo) */}
        {showDetails && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-zinc-100 dark:border-zinc-800/60 animate-in fade-in duration-150">
            {/* Badges de Especialidade, Dificuldade e Tipo de Prova */}
            <div className="flex flex-wrap items-center gap-1.5">
              {(question.especialidade || question.specialty) && (
                <Badge variant="theme" size="md">
                  {question.especialidade || question.specialty}
                </Badge>
              )}

              {question.difficulty && (
                <Badge
                  variant={
                    question.difficulty === 'Fácil'
                      ? 'success'
                      : question.difficulty === 'Médio'
                        ? 'warning'
                        : 'destructive'
                  }
                  size="md"
                >
                  {question.difficulty}
                </Badge>
              )}

              {question.tipoProva && (
                <Badge variant="outline" size="md">
                  {question.tipoProva}
                </Badge>
              )}

              {isAnswered && isSuspectKey && (
                <Badge variant="warning" size="md" className="flex items-center gap-1.5 animate-in fade-in duration-200">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>Gabarito Sob Curadoria Médica</span>
                </Badge>
              )}
            </div>

            {/* Tema, Foco e Subfoco Clínico */}
            {(question.subtheme || question.tema) && (
              <div className="flex flex-wrap items-center gap-1.5 text-xs text-zinc-600 dark:text-zinc-400">
                <Layers className="w-3.5 h-3.5" style={{ color: accentConfig.primaryHex }} />
                <span className="font-semibold">Tema:</span>
                <span className="text-zinc-900 dark:text-zinc-200 font-bold">
                  {question.subtheme || question.tema}
                </span>
                {question.foco && (
                  <>
                    <span className="text-zinc-300 dark:text-zinc-700">•</span>
                    <span className="text-purple-600 dark:text-purple-400 font-medium">{question.foco}</span>
                  </>
                )}
                {question.subfoco && (
                  <>
                    <span className="text-zinc-300 dark:text-zinc-700">•</span>
                    <span className="text-zinc-600 dark:text-zinc-400 italic">{question.subfoco}</span>
                  </>
                )}
                {(question.subSubfoco || question.sub_subfoco) && (
                  <>
                    <span className="text-zinc-300 dark:text-zinc-700">•</span>
                    <span className="text-emerald-600 dark:text-emerald-400 font-medium">{question.subSubfoco || question.sub_subfoco}</span>
                  </>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Painel de Anotações Pessoais (Modo Normal de Uso / Teclado) */}
      {isNoteOpen && (
        <div className="p-3.5 rounded-2xl bg-amber-500/5 dark:bg-amber-950/20 border border-amber-500/30 text-zinc-900 dark:text-zinc-100 space-y-2 animate-in fade-in duration-200">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-amber-600 dark:text-amber-400 flex items-center gap-1.5">
              <StickyNote className="w-3.5 h-3.5" />
              Minhas Anotações Clínicas
            </span>
            <div className="flex items-center gap-2 text-[10px] text-zinc-500">
              <span>Salvo automaticamente</span>
              <button
                type="button"
                onClick={() => setIsNoteOpen(false)}
                className="p-1 rounded hover:bg-zinc-200 dark:hover:bg-zinc-800 text-zinc-400 hover:text-zinc-200"
                title="Recolher painel de notas"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          </div>
          <textarea
            rows={3}
            value={studentNote}
            onChange={e => handleSaveNote(e.target.value)}
            placeholder="Digite aqui mnemônicos, pegadinhas da banca ou dúvidas para revisar depois..."
            className="w-full bg-white dark:bg-zinc-900/80 rounded-xl p-2.5 text-xs text-zinc-800 dark:text-zinc-200 border border-amber-500/20 focus:outline-none focus:ring-1 focus:ring-amber-500/50 resize-y font-sans placeholder:text-zinc-400 dark:placeholder:text-zinc-600"
          />
        </div>
      )}

      {/* Enunciado Clínico com Marcador de Texto Ativo - Texto Justificado */}
      <div className="relative z-[2]">
        <div
          ref={statementRef} data-ink-block="statement"
          data-highlightable="true"
          className={`${statementSizeClass} text-zinc-950 dark:text-zinc-100 font-medium whitespace-pre-line tracking-normal select-text text-left sm:text-justify hyphens-auto break-words`}
        >
          {renderHighlightedText(question.statement, 'statement')}
        </div>
      </div>

      {/* Imagens Anexadas */}
      {((question.images && question.images.length > 0) || question.imageUrl) && (
        <div className="pt-2 flex flex-col gap-3">
          {(question.images || (question.imageUrl ? [question.imageUrl] : [])).map((imgUrl, i) => (
            <div
              key={i}
              onClick={() => setActiveZoomImage(imgUrl)}
              className="rounded-2xl overflow-hidden border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/60 p-3 max-w-2xl shadow-inner relative group cursor-zoom-in"
              title="Clique para ampliar a imagem médica"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={imgUrl}
                alt={`Imagem ${i + 1} da questão`}
                className="w-full h-auto object-contain rounded-xl max-h-[480px]"
                loading="lazy"
              />
              <div className="absolute bottom-4 right-4 bg-black/75 hover:bg-black text-white text-[11px] font-bold px-2.5 py-1.5 rounded-full flex items-center gap-1.5 shadow-md transition-all">
                <ZoomIn className="w-3.5 h-3.5" />
                <span>Ampliar</span>
              </div>
            </div>
          ))}
        </div>
      )}



      {/* Alternativas (Múltipla Escolha / Certo ou Errado) com Riscador e Seleção Prévia */}
      {activeQuestion.options && activeQuestion.options.length > 0 && activeQuestion.type !== 'Dissertativa' && activeQuestion.type !== 'Discursiva' ? (
        <div className="space-y-3 pt-2 relative z-[2]">
          {activeQuestion.options.map((option, optIdx) => {
            const optLetter = (option.letter || (['A', 'B', 'C', 'D', 'E'][optIdx] as 'A' | 'B' | 'C' | 'D' | 'E') || 'A') as 'A' | 'B' | 'C' | 'D' | 'E';
            const optionImageUrl = isOptionImage(option.text) ? option.text.trim() : null;
            const isEliminated = !isAnswered && !!eliminatedOptions[optLetter];
            const isPending = !isEliminated && pendingSelected === optLetter;
            const isCorrect = optLetter === resolvedCorrectAnswer;

            // Estilos condicionais (Antes de Responder vs Depois de Responder)
            let optionContainerStyle =
              'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[var(--bg-card)] hover:bg-zinc-50/80 dark:hover:bg-zinc-900/60 hover:border-zinc-300 dark:hover:border-zinc-700 text-zinc-800 dark:text-zinc-200 shadow-xs';

            const isExplanationExpanded = !!expandedOptions[optLetter];
            const explanationText = optionExplanations[optLetter];

            if (!isAnswered) {
              if (isEliminated) {
                optionContainerStyle =
                  'border-zinc-200 dark:border-zinc-800/60 bg-zinc-50/80 dark:bg-zinc-900/30 text-zinc-400 dark:text-zinc-500 opacity-60';
              } else if (isPending) {
                optionContainerStyle =
                  'border-[var(--accent-border)] bg-[var(--accent-subtle)] text-[var(--primary-color)] ring-2 ring-[var(--primary-color)]/30 shadow-sm font-semibold';
              }
            } else {
              // Já respondeu
              if (isResolutionLoading) {
                if (isPending) {
                  if (historicalAnswer && typeof historicalAnswer.isCorrect === 'boolean') {
                    if (historicalAnswer.isCorrect) {
                      optionContainerStyle =
                        'border-emerald-500/80 bg-emerald-50/80 dark:bg-emerald-950/50 text-emerald-950 dark:text-emerald-200 ring-2 ring-emerald-500/30 shadow-sm font-semibold';
                    } else {
                      optionContainerStyle =
                        'border-rose-500/80 bg-rose-50/80 dark:bg-rose-950/50 text-rose-950 dark:text-rose-200 ring-2 ring-rose-500/30 shadow-sm';
                    }
                  } else {
                    // Estado neutro e elegante de carregamento da validação (elimina flash vermelho)
                    optionContainerStyle =
                      'border-[var(--accent-border)] bg-[var(--accent-subtle)] text-[var(--primary-color)] ring-2 ring-[var(--primary-color)]/30 shadow-sm font-semibold animate-pulse';
                  }
                } else {
                  optionContainerStyle =
                    'opacity-60 border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-900/30 text-zinc-600 dark:text-zinc-400';
                }
              } else if (isCorrect) {
                optionContainerStyle =
                  'border-emerald-500/80 bg-emerald-50/80 dark:bg-emerald-950/50 text-emerald-950 dark:text-emerald-200 ring-2 ring-emerald-500/30 shadow-sm font-semibold';
              } else if (isPending && isAnuladaQuestion) {
                optionContainerStyle =
                  'border-amber-500/80 bg-amber-50/80 dark:bg-amber-950/50 text-amber-950 dark:text-amber-200 ring-2 ring-amber-500/30 shadow-sm font-semibold';
              } else if (isPending && !resolvedCorrectAnswer) {
                // Questão com gabarito em homologação: estilo neutro e informativo sem acusar erro
                optionContainerStyle =
                  'border-[var(--accent-border)] bg-[var(--accent-subtle)] text-[var(--primary-color)] ring-2 ring-[var(--primary-color)]/30 shadow-sm font-semibold';
              } else if (isPending && !isCorrect) {
                optionContainerStyle =
                  'border-rose-500/80 bg-rose-50/80 dark:bg-rose-950/50 text-rose-950 dark:text-rose-200 ring-2 ring-rose-500/30 shadow-sm';
              } else if (isExplanationExpanded) {
                optionContainerStyle =
                  'border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200 shadow-sm';
              } else {
                optionContainerStyle =
                  'opacity-70 hover:opacity-100 border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-900/30 text-zinc-600 dark:text-zinc-400';
              }
            }

            return (
              <div
                key={optLetter}
                onClick={() => handleSelectOption(optLetter)}
                onPointerEnter={(e) => {
                  if (e.pointerType === 'mouse') {
                    setHoveredOptionLetter(optLetter);
                  }
                }}
                onPointerLeave={(e) => {
                  if (e.pointerType === 'mouse') {
                    setHoveredOptionLetter(null);
                  }
                }}
                data-ink-option-row={optLetter}
                className={`w-full text-left ${optionPaddingClass} border transition-all duration-200 flex flex-col group rounded-2xl cursor-pointer touch-manipulation ${optionContainerStyle}`}
                style={!isAnswered && isPending ? {
                  borderColor: accentConfig.selectionAccent.borderHex,
                  backgroundColor: accentConfig.selectionAccent.bgRgba,
                  boxShadow: `0 0 0 2px ${accentConfig.borderRgba}`
                } : undefined}
              >
                <div className="flex items-start justify-between w-full gap-3">
                  <div className="flex items-start gap-3 flex-1">
                    {/* Letra da Alternativa */}
                    <span
                      data-ink-option={optLetter}
                      title={`Alternativa ${optLetter} (tecla ${['A', 'B', 'C', 'D', 'E'].indexOf(optLetter) + 1})`}
                      className={`${badgeSizeClass} rounded-xl flex items-center justify-center font-extrabold shrink-0 mt-0.5 shadow-xs transition-colors ${isAnswered && isResolutionLoading
                        ? (isPending
                          ? (historicalAnswer && typeof historicalAnswer.isCorrect === 'boolean'
                            ? (historicalAnswer.isCorrect ? 'bg-emerald-600 text-white' : 'bg-rose-600 text-white')
                            : 'bg-[var(--primary-color,#2563eb)] text-[var(--primary-contrast,#ffffff)] animate-pulse')
                          : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-400 border border-zinc-200 dark:border-zinc-700')
                        : isAnswered && isCorrect
                          ? 'bg-emerald-600 text-white'
                          : isAnswered && isPending && isAnuladaQuestion
                            ? 'bg-amber-600 text-white'
                            : isAnswered && isPending && !resolvedCorrectAnswer
                              ? 'bg-[var(--primary-color,#2563eb)] text-[var(--primary-contrast,#ffffff)] shadow-sm'
                              : isAnswered && isPending && !isCorrect
                                ? 'bg-rose-600 text-white'
                                : isEliminated
                                  ? 'bg-zinc-100 dark:bg-zinc-900 text-zinc-400 line-through'
                                  : isPending
                                    ? 'shadow-sm'
                                    : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-700'
                        }`}
                      style={!isAnswered && isPending ? {
                        backgroundColor: accentConfig.primaryHex,
                        color: accentConfig.primaryContrastHex,
                        boxShadow: `0 0 0 2px ${accentConfig.borderRgba}`
                      } : undefined}
                    >
                      {optLetter}
                    </span>

                    {/* Conteúdo da Alternativa: Imagem ou Texto */}
                    {optionImageUrl ? (
                      <div data-ink-block={optLetter} className="flex-1 pt-0.5">
                        <div className="relative inline-block rounded-xl overflow-hidden border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-2 shadow-xs max-w-sm sm:max-w-md">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={optionImageUrl}
                            alt={`Alternativa ${optLetter}`}
                            className={`max-h-56 max-w-full object-contain rounded-lg transition-transform ${isEliminated ? 'opacity-40 grayscale' : 'hover:scale-102'
                              }`}
                            loading="lazy"
                          />
                          <button
                            type="button"
                            aria-label={`Ampliar imagem da alternativa ${optLetter}`}
                            onClick={(event) => {
                              event.stopPropagation();
                              setActiveZoomImage(optionImageUrl);
                            }}
                            onKeyDown={(event) => {
                              if (event.key === 'Enter') event.stopPropagation();
                            }}
                            className="absolute bottom-2 right-2 grid size-9 cursor-zoom-in place-items-center rounded-full bg-black/80 text-white hover:bg-black focus-visible:outline-2 focus-visible:outline-white"
                          >
                            <ZoomIn aria-hidden="true" className="size-4" />
                          </button>
                        </div>
                      </div>
                    ) : (
                      <span
                        data-ink-block={optLetter} data-highlightable="true"
                        className={`${optionSizeClass} flex-1 pt-0.5 font-medium transition-all select-text ${isEliminated && !isAnswered
                          ? 'line-through text-zinc-400 dark:text-zinc-500 opacity-60 italic'
                          : ''
                          }`}
                      >
                        {renderHighlightedText(option.text, optLetter)}
                      </span>
                    )}
                  </div>

                  {/* Ações da Alternativa: Riscar (Antes) ou Feedback + Toggle Justificativa (Depois) */}
                  <div className="flex items-center gap-2 shrink-0 ml-3 pt-0.5">
                    {/* Botão de Cortar/Riscar (apenas antes de responder) */}
                    {!isAnswered && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleEliminateOption(optLetter, e);
                        }}
                        title={
                          isEliminated
                            ? 'Restaurar alternativa descartada'
                            : 'Riscar alternativa (descartar distrator)'
                        }
                        className={`w-10 h-10 sm:w-8 sm:h-8 flex items-center justify-center rounded-lg text-xs transition-all cursor-pointer touch-manipulation ${isEliminated
                          ? 'bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 font-bold border border-rose-300 dark:border-rose-800'
                          : 'text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800/80 opacity-70 sm:opacity-60 hover:opacity-100'
                          }`}
                      >
                        <Strikethrough className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                      </button>
                    )}

                    {/* Feedback Visual pós-resposta + Botão de Justificativa */}
                    {isAnswered && (
                      <div className="flex items-center gap-2">
                        {isResolutionLoading && isPending ? (
                          <div className="flex items-center gap-1.5 text-[var(--primary-color)] text-xs font-bold animate-pulse">
                            <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                            <span className="hidden sm:inline">Validando...</span>
                          </div>
                        ) : (
                          <>
                            {isCorrect && (
                              <div className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400 text-xs font-bold">
                                <CheckCircle2 className="w-4 h-4 shrink-0" />
                                <span className="hidden sm:inline">Correta</span>
                              </div>
                            )}
                            {isPending && isAnuladaQuestion && !isCorrect && (
                              <div className="flex items-center gap-1 text-amber-600 dark:text-amber-400 text-xs font-bold">
                                <AlertCircle className="w-4 h-4 shrink-0" />
                                <span className="hidden sm:inline">Sua Opção (Anulada)</span>
                              </div>
                            )}
                            {isPending && !resolvedCorrectAnswer && !isAnuladaQuestion && (
                              <div className="flex items-center gap-1 text-[var(--primary-color)] text-xs font-bold">
                                <HelpCircle className="w-4 h-4 shrink-0" />
                                <span className="hidden sm:inline">Sua Opção (Em Homologação)</span>
                              </div>
                            )}
                            {isPending && resolvedCorrectAnswer && !isCorrect && !isAnuladaQuestion && (
                              <div className="flex items-center gap-1 text-rose-600 dark:text-rose-400 text-xs font-bold">
                                <XCircle className="w-4 h-4 shrink-0" />
                                <span className="hidden sm:inline">Incorreta</span>
                              </div>
                            )}
                          </>
                        )}

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleOptionExplanation(optLetter);
                          }}
                          className={`flex items-center gap-1 text-[11px] font-bold px-2 py-1 rounded-lg transition-colors cursor-pointer border ${isExplanationExpanded
                            ? 'text-[var(--primary-contrast,#ffffff)] border-transparent shadow-xs'
                            : 'border-[var(--accent-border,rgba(37,99,235,0.35))] text-[var(--primary-color,#2563eb)] hover:bg-[var(--accent-subtle,rgba(37,99,235,0.1))]'
                            }`}
                          style={isExplanationExpanded ? { backgroundColor: accentConfig.primaryHex } : { backgroundColor: accentConfig.bgRgba }}
                          title="Clique para ver ou ocultar a justificativa desta alternativa"
                        >
                          <span className="hidden sm:inline">{isExplanationExpanded ? 'Ocultar Justificativa' : 'Ver Justificativa'}</span>
                          <span className="sm:hidden">{isExplanationExpanded ? 'Ocultar' : 'Por quê?'}</span>
                          {isExplanationExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Justificativa Detalhada da Alternativa (Aberta sob demanda) */}
                {isAnswered && isExplanationExpanded && (
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="w-full mt-3 pt-3 border-t border-zinc-200/80 dark:border-zinc-800/80 animate-in fade-in duration-150"
                  >
                    <div
                      className={`p-3.5 sm:p-4 rounded-xl border ${isCorrect
                        ? 'bg-emerald-50/90 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/60 text-emerald-950 dark:text-emerald-200'
                        : 'bg-zinc-50 dark:bg-zinc-900/90 border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200'
                        }`}
                    >
                      <div className="flex items-center gap-1.5 font-bold mb-1.5">
                        <span className={isCorrect ? 'text-emerald-700 dark:text-emerald-400' : 'text-zinc-700 dark:text-zinc-300'}>
                          Justificativa da Alternativa {optLetter}:
                        </span>
                      </div>
                      <div data-ink-block={`explanation-${optLetter}`} data-highlightable="true" className={`font-normal whitespace-pre-line ${justificationSizeClass} text-zinc-800 dark:text-zinc-200 select-text`}>
                        {renderFormattedText(
                          explanationText ||
                          (isCorrect
                            ? 'Alternativa correta segundo o gabarito oficial da banca examinadora.'
                            : (resolvedCorrectAnswer
                              ? `Alternativa incorreta. O gabarito oficial definido pela banca é a Alternativa ${resolvedCorrectAnswer}.`
                              : 'Gabarito oficial em processo de homologação por provas públicas.'))
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}

          {/* BARRA DE AÇÃO: BOTÃO "RESOLVER" */}
          {!isAnswered ? (
            <div className="pt-2 flex flex-col gap-2">
              <div className="flex items-center justify-end gap-2">
                <Button
                  type="button"
                  onClick={handleConfirmAnswer}
                  disabled={!pendingSelected || isSubmittingAnswer}
                  isLoading={isSubmittingAnswer}
                  title={pendingSelected ? 'Resolver questão' : 'Selecione uma alternativa'}
                  className={`w-full sm:w-auto min-h-[44px] text-xs font-extrabold touch-manipulation ${pendingSelected && !isSubmittingAnswer
                    ? 'shadow-md'
                    : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-400 cursor-not-allowed'
                    }`}
                  style={
                    pendingSelected && !isSubmittingAnswer
                      ? {
                        backgroundColor: accentConfig.primaryHex,
                        color: accentConfig.primaryContrastHex,
                        boxShadow: `0 4px 14px 0 ${accentConfig.bgRgba}`
                      }
                      : undefined
                  }
                  leftIcon={!isSubmittingAnswer ? <Send className="w-3.5 h-3.5" /> : undefined}
                >
                  Resolver
                </Button>
              </div>

              {solveError && (
                <div className="flex items-center gap-1.5 text-xs text-rose-600 dark:text-rose-400 font-semibold p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 animate-in fade-in duration-150">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{solveError}</span>
                </div>
              )}
            </div>
          ) : (
            <div className="pt-2 flex flex-col gap-2">
              {solveError && (
                <div className="flex items-center justify-between gap-2 text-xs text-rose-600 dark:text-rose-400 font-semibold p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 animate-in fade-in duration-150">
                  <div className="flex items-center gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{solveError}</span>
                  </div>
                  {pendingRetryAnswer && (
                    <button
                      type="button"
                      onClick={handleRetryPersist}
                      disabled={isSubmittingAnswer}
                      className="px-2.5 py-1 rounded-lg bg-rose-600 text-white hover:bg-rose-700 disabled:opacity-50 shrink-0 cursor-pointer"
                    >
                      {isSubmittingAnswer ? 'Salvando...' : 'Tentar salvar'}
                    </button>
                  )}
                </div>
              )}
              {onNextQuestion && (
                <div className="sm:hidden">
                  <Button
                    type="button"
                    onClick={onNextQuestion}
                    className="w-full text-xs font-black text-white shadow-md min-h-[44px] touch-manipulation"
                    style={{ backgroundColor: accentConfig.primaryHex }}
                    rightIcon={<ChevronRight className="w-4 h-4" />}
                  >
                    Avançar para Próxima Questão
                  </Button>
                </div>
              )}
            </div>
          )}
        </div>
      ) : activeQuestion.type === 'Dissertativa' || activeQuestion.type === 'Discursiva' ? (
        /* Questão Dissertativa / Discursiva */
        <div className="pt-2 space-y-3" data-no-highlight="true">
          <div className="p-4 sm:p-5 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/60 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                {activeQuestion.type === 'Discursiva' ? 'Questão Discursiva' : 'Questão Dissertativa'}
              </span>
              <span className="text-[11px] font-mono text-zinc-400 dark:text-zinc-500">
                {writtenAnswer.length.toLocaleString('pt-BR')}/12.000
              </span>
            </div>
            <textarea
              aria-label="Sua resposta discursiva"
              placeholder="Escreva aqui seu raciocínio clínico, hipótese diagnóstica e conduta..."
              value={writtenAnswer}
              maxLength={12000}
              readOnly={isAnswered || isSubmittingAnswer}
              onKeyDown={(event) => {
                if ((event.ctrlKey || event.metaKey) && event.key === 'Enter' && !isAnswered && writtenAnswer.trim() && !isSubmittingAnswer) {
                  event.preventDefault();
                  void submitAnswer({ writtenAnswer: writtenAnswer.trim() });
                }
              }}
              onChange={(event) => {
                const nextVal = event.target.value;
                setWrittenAnswer(nextVal);
                if (typeof window !== 'undefined' && !isAnswered) {
                  try {
                    const draftKey = `hippocampus_written_draft_${inkOwner?.id || 'guest'}_${question.id}`;
                    if (nextVal) localStorage.setItem(draftKey, nextVal);
                    else localStorage.removeItem(draftKey);
                  } catch { }
                }
              }}
              className="w-full min-h-[140px] p-4 rounded-xl bg-white dark:bg-[var(--bg-input)] border border-zinc-200 dark:border-zinc-800 text-base sm:text-sm text-zinc-900 dark:text-white placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)] resize-y font-sans"
            />
            {!isAnswered ? (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] text-zinc-400 dark:text-zinc-500 hidden sm:inline">
                  Dica: Ctrl + Enter envia sua resposta
                </span>
                <Button
                  type="button"
                  isLoading={isSubmittingAnswer}
                  disabled={!writtenAnswer.trim() || isSubmittingAnswer}
                  onClick={() => submitAnswer({ writtenAnswer: writtenAnswer.trim() })}
                  className="w-full sm:w-auto min-h-[42px] text-xs font-extrabold shadow-md ml-auto"
                  style={{
                    backgroundColor: accentConfig.primaryHex,
                    color: accentConfig.primaryContrastHex
                  }}
                  leftIcon={!isSubmittingAnswer ? <Send className="w-3.5 h-3.5" /> : undefined}
                >
                  Enviar resposta e ver comentário
                </Button>
              </div>
            ) : (
              <div className="pt-2 border-t border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center gap-2">
                <span className="text-xs text-zinc-500 dark:text-zinc-400 font-bold">Autoavaliação:</span>
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  disabled={isSavingSelfEval}
                  onClick={() => handleWrittenSelfEval(true)}
                  className={`border-transparent text-xs font-bold transition-all ${writtenSelfEval === 'correct'
                    ? 'bg-emerald-600 text-white ring-2 ring-emerald-400/50'
                    : 'bg-emerald-600/85 hover:bg-emerald-600 text-white opacity-90'
                    }`}
                  leftIcon={<CheckCircle2 className="w-3.5 h-3.5" />}
                >
                  Acertei os Critérios
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  disabled={isSavingSelfEval}
                  onClick={() => handleWrittenSelfEval(false)}
                  className={`border-transparent text-xs font-bold transition-all ${writtenSelfEval === 'review'
                    ? 'bg-rose-600 text-white ring-2 ring-rose-400/50'
                    : 'bg-rose-600/85 hover:bg-rose-600 text-white opacity-90'
                    }`}
                  leftIcon={<XCircle className="w-3.5 h-3.5" />}
                >
                  Preciso Revisar
                </Button>
              </div>
            )}
            {solveError && <p role="alert" className="text-xs text-rose-600 dark:text-rose-400 font-medium">{solveError}</p>}
          </div>
        </div>
      ) : (
        <div className="pt-2">
          <div className="p-4 rounded-2xl border border-amber-500/30 bg-amber-500/10 text-amber-900 dark:text-amber-300 text-xs sm:text-sm font-medium flex items-center gap-2.5">
            <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <span>Alternativas indisponíveis no acervo original — questão encaminhada para revisão da curadoria médica.</span>
          </div>
        </div>
      )}

      {/* Comentário Final e Resumo Clínico (Exclusivo para o desfecho/síntese da questão) */}
      {(isAnswered || showCommentary) && (
        <div className="pt-2">
          <button
            onClick={() => setShowCommentary(!showCommentary)}
            className="flex items-center gap-2 text-xs sm:text-sm font-bold hover:underline transition-colors cursor-pointer"
            style={{ color: accentConfig.primaryHex }}
          >
            <BookOpen className="w-4 h-4" />
            <span>
              {showCommentary
                ? 'Ocultar comentário final do professor'
                : 'Ver comentário final e resumo clínico'}
            </span>
            {showCommentary ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>

          {showCommentary && (
            <div className="mt-3 space-y-3.5 animate-in fade-in duration-200">
              {/* Alerta de Possível Erro no Gabarito da Banca */}
              {isSuspectKey && (
                <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-900 dark:text-amber-300 space-y-1 shadow-xs">
                  <div className="flex items-center gap-2 font-bold text-xs sm:text-sm text-amber-700 dark:text-amber-400">
                    <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                    <span>Aviso aos Alunos: Possível Inconsistência no Gabarito da Banca</span>
                  </div>
                  <p className="text-xs sm:text-[12.5px] leading-relaxed opacity-90 pl-6">
                    Nossos professores identificaram divergência médica relevante entre o gabarito oficial e a literatura consensual vigente na data da realização da prova. Esta questão está sob curadoria médica.
                  </p>
                </div>
              )}

              {/* Card de Comentário Final / Síntese Clínica (SEMPRE ABERTO POR PADRÃO) */}
              <div className="p-4 sm:p-5 rounded-2xl bg-emerald-50/80 dark:bg-zinc-950 border border-emerald-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-200 space-y-2.5 shadow-inner">
                <div className="flex items-center justify-between text-emerald-800 dark:text-emerald-400 font-bold text-xs sm:text-sm">
                  <div className="flex items-center gap-2">
                    {isResolutionLoading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin text-emerald-600 dark:text-emerald-400 shrink-0" />
                        <span>Carregando gabarito oficial...</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-4.5 h-4.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        <span>
                          {activeQuestion.options && activeQuestion.options.length > 0
                            ? (resolvedCorrectAnswer
                              ? (isSuspectKey
                                ? `Gabarito Oficial da Banca: Alternativa ${resolvedCorrectAnswer} (Divergência Médica Identificada)`
                                : `Gabarito Oficial: Alternativa ${resolvedCorrectAnswer}`)
                              : 'Gabarito Oficial: Em processo de homologação por provas públicas')
                            : isAnuladaQuestion
                              ? 'Questão Anulada pela Banca Examinadora'
                              : resolvedCorrectAnswer
                                ? 'Gabarito Oficial da Banca'
                                : finalCommentary
                                  ? 'Comentário Final e Padrão de Resposta'
                                  : 'Gabarito Oficial'}
                        </span>
                      </>
                    )}
                  </div>
                </div>
                {isWrittenQuestion && resolvedCorrectAnswer && resolvedCorrectAnswer !== 'ANULADA' && (
                  <div
                    data-ink-block="commentary-official-key"
                    data-highlightable="true"
                    className={`${justificationSizeClass} font-semibold text-emerald-950 dark:text-emerald-100 bg-white/80 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-800/60 rounded-xl p-3.5 whitespace-pre-line select-text`}
                  >
                    {renderFormattedText(resolvedCorrectAnswer)}
                  </div>
                )}
                {finalCommentary ? (
                  <div
                    data-ink-block="commentary-main"
                    data-highlightable="true"
                    className={`${justificationSizeClass} font-normal text-zinc-800 dark:text-zinc-200 whitespace-pre-line select-text`}
                  >
                    {isWrittenQuestion && resolvedCorrectAnswer && (
                      <span className="block text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 mb-1">
                        Comentário Final
                      </span>
                    )}
                    {renderFormattedText(finalCommentary)}
                  </div>
                ) : (isWrittenQuestion && !resolvedCorrectAnswer && !isAnuladaQuestion && !isResolutionLoading) ? (
                  <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 italic">
                    O gabarito oficial desta questão não foi disponibilizado pela banca examinadora e o comentário completo está em curadoria.
                  </p>
                ) : null}
              </div>

              {/* Card: Principal Motivo que Poderia Levar ao Erro (Abre ao Clicar) */}
              {mainErrorReason && (
                <div className="rounded-2xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 overflow-hidden shadow-xs transition-all">
                  <button
                    type="button"
                    onClick={() => toggleTopic('error')}
                    className="w-full p-3.5 sm:p-4 flex items-center justify-between text-left cursor-pointer hover:bg-amber-100/50 dark:hover:bg-amber-900/30 transition-colors"
                  >
                    <div className="flex items-center gap-2 text-amber-800 dark:text-amber-400 font-bold text-xs sm:text-sm">
                      <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                      <span>Armadilha da Questão</span>
                    </div>
                    <div className="flex items-center gap-1.5 text-[11px] text-amber-700 dark:text-amber-400 font-medium">
                      <span>{openTopics['error'] ? 'Ocultar' : 'Ver Detalhes'}</span>
                      {openTopics['error'] ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                    </div>
                  </button>
                  {openTopics['error'] && (
                    <div className="px-4 pb-4 pt-1 border-t border-amber-200/60 dark:border-amber-800/40 animate-in fade-in duration-150">
                      <div data-ink-block="commentary-error" data-highlightable="true" className="text-xs sm:text-[13px] leading-relaxed text-amber-950 dark:text-amber-200/90 whitespace-pre-line select-text">
                        {renderFormattedText(mainErrorReason)}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Card: Take-Home Message (Abre ao Clicar) */}
              {takeHomeMessage && (
                <div className="rounded-2xl bg-[var(--accent-subtle)] border border-[var(--accent-border)] overflow-hidden shadow-xs transition-all">
                  <button
                    type="button"
                    onClick={() => toggleTopic('takeHome')}
                    className="w-full p-3.5 sm:p-4 flex items-center justify-between text-left cursor-pointer hover:bg-[var(--accent-subtle)] transition-colors"
                  >
                    <div className="flex items-center gap-2 text-[var(--primary-color)] font-bold text-xs sm:text-sm">
                      <Lightbulb className="w-4 h-4 text-[var(--primary-color)] shrink-0" />
                      <span>Take-Home Message</span>
                    </div>
                    <div className="flex items-center gap-1.5 text-[11px] text-[var(--primary-color)] font-medium">
                      <span>{openTopics['takeHome'] ? 'Ocultar' : 'Ver Mensagem'}</span>
                      {openTopics['takeHome'] ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                    </div>
                  </button>
                  {openTopics['takeHome'] && (
                    <div className="px-4 pb-4 pt-1 border-t border-[var(--accent-border)] animate-in fade-in duration-150">
                      <div data-ink-block="commentary-takehome" data-highlightable="true" className="text-xs sm:text-[13px] leading-relaxed text-[var(--primary-color)]/90 font-medium whitespace-pre-line select-text">
                        {renderFormattedText(takeHomeMessage)}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Card: Evolução de Diretrizes & Contexto Histórico (Abre ao Clicar) */}
              {guidelineEvolution && (
                <div className="rounded-2xl bg-indigo-50/80 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800/60 overflow-hidden shadow-xs transition-all">
                  <button
                    type="button"
                    onClick={() => toggleTopic('guidelines')}
                    className="w-full p-3.5 sm:p-4 flex items-center justify-between text-left cursor-pointer hover:bg-indigo-100/50 dark:hover:bg-indigo-900/30 transition-colors"
                  >
                    <div className="flex items-center gap-2 text-indigo-800 dark:text-indigo-400 font-bold text-xs sm:text-sm">
                      <History className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                      <span>Evolução de Diretrizes</span>
                    </div>
                    <div className="flex items-center gap-1.5 text-[11px] text-indigo-700 dark:text-indigo-400 font-medium">
                      <span>{openTopics['guidelines'] ? 'Ocultar' : 'Ver Diretrizes'}</span>
                      {openTopics['guidelines'] ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                    </div>
                  </button>
                  {openTopics['guidelines'] && (
                    <div className="px-4 pb-4 pt-1 border-t border-indigo-200/60 dark:border-indigo-800/40 animate-in fade-in duration-150">
                      <div data-ink-block="commentary-guidelines" data-highlightable="true" className="text-xs sm:text-[13px] leading-relaxed text-indigo-950 dark:text-indigo-200/90 whitespace-pre-line select-text">
                        {renderFormattedText(guidelineEvolution)}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Referências Oficiais (Abre ao Clicar) */}
              {references && references.length > 0 && (
                <div className="rounded-2xl bg-zinc-50 dark:bg-zinc-900/60 border border-zinc-200 dark:border-zinc-800 overflow-hidden shadow-xs transition-all">
                  <button
                    type="button"
                    onClick={() => toggleTopic('references')}
                    className="w-full p-3 sm:p-3.5 flex items-center justify-between text-left cursor-pointer hover:bg-zinc-100/70 dark:hover:bg-zinc-800/50 transition-colors"
                  >
                    <div className="flex items-center gap-2 font-bold text-xs text-zinc-700 dark:text-zinc-300">
                      <Library className="w-3.5 h-3.5 text-zinc-500" />
                      <span>Referências Oficiais ({references.length})</span>
                    </div>
                    <div className="flex items-center gap-1.5 text-[11px] text-zinc-500 dark:text-zinc-400 font-medium">
                      <span>{openTopics['references'] ? 'Ocultar' : 'Ver Fontes'}</span>
                      {openTopics['references'] ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                    </div>
                  </button>
                  {openTopics['references'] && (
                    <div className="px-3.5 pb-3.5 pt-1 border-t border-zinc-200 dark:border-zinc-800 animate-in fade-in duration-150">
                      <ul data-ink-block="commentary-references" className="list-disc list-inside space-y-1 text-[11.5px] text-zinc-600 dark:text-zinc-400">
                        {references.map((ref, idx) => (
                          <li key={idx} data-highlightable="true" className="leading-relaxed select-text">
                            {renderFormattedText(ref)}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Espaço de Interação: Comentários dos Alunos Abaixo da Questão */}
      <QuestionComments
        questionId={question.id}
        isAnswered={isAnswered}
      />

      {/* Modal para Salvar Questão em Pastas (3 níveis) */}
      {folders && onSaveToFolder && (
        <SendQuestionToFolderModal
          isOpen={isFolderModalOpen}
          onClose={() => setIsFolderModalOpen(false)}
          question={question}
          folders={folders}
          onCreateFolder={(name, parentId) => {
            if (onCreateFolder) onCreateFolder(name, parentId);
          }}
          onSaveToFolder={onSaveToFolder}
          savedFolderIds={savedFolderIds}
        />
      )}

      {/* Modal de Criação de Flashcards da Questão (Manual em sequência + Sugestões semânticas) */}
      <QuestionFlashcardModal
        isOpen={isFlashcardModalOpen}
        onClose={() => setIsFlashcardModalOpen(false)}
        question={activeQuestion}
        isAnswered={isAnswered}
        onCardsCreated={(delta) => setCreatedFlashcardsCount((prev) => prev + delta)}
      />

      {/* Lightbox Modal de Imagem Médica (ECG, Tomografia, Raio-X, etc.) */}
      {activeZoomImage && (
        <div
          className="fixed inset-0 z-50 bg-black/92 backdrop-blur-md flex flex-col items-center justify-center p-3 animate-in fade-in select-none"
          onClick={() => setActiveZoomImage(null)}
        >
          <div className="w-full max-w-4xl flex justify-end pb-2">
            <button
              type="button"
              onClick={() => setActiveZoomImage(null)}
              className="w-11 h-11 rounded-full bg-zinc-800/90 text-white flex items-center justify-center hover:bg-zinc-700 active:scale-95 cursor-pointer shadow-xl border border-zinc-700"
              aria-label="Fechar ampliação"
            >
              <X className="w-6 h-6" />
            </button>
          </div>
          <div
            className="max-h-[82vh] max-w-full overflow-auto flex items-center justify-center p-1"
            onClick={(e) => e.stopPropagation()}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={activeZoomImage}
              alt="Imagem ampliada da questão médica"
              className="max-h-[80vh] max-w-full object-contain rounded-xl shadow-2xl"
            />
          </div>
        </div>
      )}
    </article>
  );
});

QuestionCard.displayName = 'QuestionCard';
