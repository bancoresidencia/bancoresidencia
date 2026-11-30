'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  FolderPlus,
  Layers,
  Plus,
  Star,
  Tag
} from 'lucide-react';
import { Question } from '@/types';
import { CustomFlashcardDeck, FlashcardItem } from '@/types/flashcards';
import { useAuth } from '@/context/AuthContext';
import { useOverlayDismiss } from '@/hooks/useOverlayDismiss';
import { flashcardsService } from '@/services/flashcardsService';
import { clinicalHierarchy } from '@/data/mockQuestions';
import { formatSubSubfocoDisplay } from '@/components/AdvancedQuestionFilters';
import { SPECIALTY_CONFIGS } from '@/components/FlashcardsView';
import { BackArrowButton, Button, Badge } from '@/components/ui';
import {
  FlashcardImageField,
  extractClipboardImageFile,
  uploadFlashcardImageFile
} from './FlashcardImageField';
import { parseDeckPathSegments, resolveOrCreateDeckHierarchy } from '@/utils/ankiDeckTree';
import {
  formatClassificationBreadcrumb,
  resolveQuestionFlashcardClassification,
  SuggestedQuestionFlashcard
} from '@/utils/questionFlashcardClassification';
import { QuestionFlashcardSuggestionsPanel } from './QuestionFlashcardSuggestionsPanel';

interface QuestionFlashcardModalProps {
  isOpen: boolean;
  onClose: () => void;
  question: Question;
  isAnswered: boolean;
  onCardsCreated?: (delta: number) => void;
}

export const QuestionFlashcardModal: React.FC<QuestionFlashcardModalProps> = ({
  isOpen,
  onClose,
  question,
  isAnswered,
  onCardsCreated
}) => {
  const panelRef = useRef<HTMLDivElement>(null);

  useOverlayDismiss({ isOpen, onClose });

  useEffect(() => {
    if (!isOpen || typeof document === 'undefined') return;
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = originalOverflow;
    };
  }, [isOpen]);

  // Move o foco para dentro do modal ao abrir, para que o teclado não aja na página por trás
  useEffect(() => {
    if (!isOpen) return;
    const raf = window.requestAnimationFrame(() => panelRef.current?.focus({ preventScroll: true }));
    return () => window.cancelAnimationFrame(raf);
  }, [isOpen]);

  if (!isOpen || typeof document === 'undefined') return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Criar Flashcards"
      data-flashcard-modal="true"
      data-no-ink="true"
      data-no-highlight="true"
      className="fixed inset-0 z-[110] flex items-center justify-center p-3 sm:p-5 bg-black/60 backdrop-blur-xs animate-in fade-in duration-150"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
      // Isola eventos do portal (que borbulham pela árvore React até o card da questão e atalhos globais)
      onKeyDown={(e) => {
        if (e.key !== 'Escape') e.stopPropagation();
      }}
      onMouseUp={(e) => e.stopPropagation()}
      onTouchEnd={(e) => e.stopPropagation()}
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        className="relative w-full max-w-4xl h-[min(90dvh,880px)] max-h-[92dvh] flex flex-col rounded-2xl bg-[var(--bg-card,#ffffff)] dark:bg-[#121215] text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800 shadow-2xl overflow-hidden outline-none animate-in zoom-in-95 duration-150"
      >
        <QuestionFlashcardModalBody
          key={question.id}
          onClose={onClose}
          question={question}
          isAnswered={isAnswered}
          onCardsCreated={onCardsCreated}
        />
      </div>
    </div>,
    document.body
  );
};

interface QuestionFlashcardModalBodyProps {
  onClose: () => void;
  question: Question;
  isAnswered: boolean;
  onCardsCreated?: (delta: number) => void;
}

const QuestionFlashcardModalBody: React.FC<QuestionFlashcardModalBodyProps> = ({
  onClose,
  question,
  isAnswered,
  onCardsCreated
}) => {
  const { user } = useAuth();

  const initialClassification = useMemo(
    () => resolveQuestionFlashcardClassification(question, clinicalHierarchy),
    [question]
  );

  const [userDecks, setUserDecks] = useState<CustomFlashcardDeck[]>(() =>
    flashcardsService.getCustomDecks(user?.id)
  );

  // Baralho inicia SEM pré-seleção para escolha explícita do estudante
  const [selectedDeckId, setSelectedDeckId] = useState<string>('');
  const [deckInput, setDeckInput] = useState<string>('');
  const [isDeckMenuOpen, setIsDeckMenuOpen] = useState<boolean>(false);
  const [deckRequiredNotice, setDeckRequiredNotice] = useState<boolean>(false);

  // Classificação pré-sugerida a partir da questão (editável)
  const [showClassificationEditor, setShowClassificationEditor] = useState<boolean>(false);
  const [specialty, setSpecialty] = useState<string>(initialClassification.specialty);
  const [tema, setTema] = useState<string>(initialClassification.theme);
  const [foco, setFoco] = useState<string>(initialClassification.focus);
  const [subfoco, setSubfoco] = useState<string>(initialClassification.subfocus);
  const [subSubfoco, setSubSubfoco] = useState<string>(initialClassification.subSubfocus);

  // Campos de criação manual em sequência
  const [front, setFront] = useState<string>('');
  const [back, setBack] = useState<string>('');
  const [comment, setComment] = useState<string>('');
  const [frontImageUrl, setFrontImageUrl] = useState<string | null>(null);
  const [backImageUrl, setBackImageUrl] = useState<string | null>(null);
  const [priority, setPriority] = useState<'essential' | 'standard'>('essential');
  const [tagsInput, setTagsInput] = useState<string>('');
  const [sessionCreatedCount, setSessionCreatedCount] = useState<number>(0);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const deckInputRef = useRef<HTMLInputElement>(null);
  const deckBoxRef = useRef<HTMLDivElement>(null);
  const frontTextareaRef = useRef<HTMLTextAreaElement>(null);

  // Sincroniza baralhos remotos do Supabase ao abrir o modal
  useEffect(() => {
    if (!user?.id || user.id === 'demo-student') return;
    let active = true;

    void flashcardsService.syncRemoteDecks(user.id).then((synced) => {
      if (active && Array.isArray(synced)) {
        setUserDecks(synced);
      }
    });

    return () => {
      active = false;
    };
  }, [user?.id]);

  // Fecha dropdown de baralhos ao clicar fora
  useEffect(() => {
    if (!isDeckMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (deckBoxRef.current && !deckBoxRef.current.contains(e.target as Node)) {
        setIsDeckMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [isDeckMenuOpen]);

  const sortedDecks = useMemo(() => {
    const defaultDeck = userDecks.find((d) => d.id === 'deck-padrao');
    const others = userDecks
      .filter((d) => d.id !== 'deck-padrao')
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
    return defaultDeck ? [defaultDeck, ...others] : others;
  }, [userDecks]);

  const cleanTypedDeckPath = useMemo(
    () => parseDeckPathSegments(deckInput).join('::'),
    [deckInput]
  );

  const exactDeckMatch = useMemo(() => {
    if (!cleanTypedDeckPath) return undefined;
    const targetLower = cleanTypedDeckPath.toLowerCase();
    return userDecks.find(
      (d) => parseDeckPathSegments(d.name).join('::').toLowerCase() === targetLower
    );
  }, [cleanTypedDeckPath, userDecks]);

  const filteredDecks = useMemo(() => {
    const q = deckInput.trim().toLowerCase();
    const selectedDeck = userDecks.find((d) => d.id === selectedDeckId);
    if (!q || (selectedDeck && selectedDeck.name.toLowerCase() === q)) {
      return sortedDecks;
    }
    return sortedDecks.filter((d) => d.name.toLowerCase().includes(q));
  }, [sortedDecks, deckInput, userDecks, selectedDeckId]);

  const hasChosenDeck = Boolean(selectedDeckId || cleanTypedDeckPath);

  const promptDeckSelection = () => {
    setDeckRequiredNotice(true);
    setIsDeckMenuOpen(true);
    deckInputRef.current?.focus();
    deckBoxRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const resolveChosenDeck = (): { id: string; name: string } | null => {
    if (exactDeckMatch) {
      setSelectedDeckId(exactDeckMatch.id);
      setDeckInput(exactDeckMatch.name);
      setDeckRequiredNotice(false);
      return { id: exactDeckMatch.id, name: exactDeckMatch.name };
    }

    if (cleanTypedDeckPath) {
      const { deckIdByPath, createdDecks } = resolveOrCreateDeckHierarchy(
        [cleanTypedDeckPath],
        userDecks
      );
      if (createdDecks.length > 0) {
        const updatedList = flashcardsService.saveCustomDecksBatch(createdDecks, user?.id);
        setUserDecks(updatedList);
      }
      const resolvedId = deckIdByPath.get(cleanTypedDeckPath);
      if (!resolvedId) return null;
      setSelectedDeckId(resolvedId);
      setDeckInput(cleanTypedDeckPath);
      setDeckRequiredNotice(false);
      return { id: resolvedId, name: cleanTypedDeckPath };
    }

    if (selectedDeckId) {
      const found = userDecks.find((d) => d.id === selectedDeckId);
      if (found) {
        setDeckRequiredNotice(false);
        return { id: found.id, name: found.name };
      }
    }

    promptDeckSelection();
    return null;
  };

  // Opções hierárquicas de classificação
  const drawerTemas = useMemo(() => {
    if (!specialty) return [];
    const hNode = clinicalHierarchy.find(
      (h) =>
        h.especialidade.toLowerCase() === specialty.toLowerCase() ||
        (specialty === 'Cirurgia Geral' && h.especialidade === 'Cirurgia')
    );
    return hNode?.temas || [];
  }, [specialty]);

  const drawerFocos = useMemo(() => {
    if (!tema) return [];
    return drawerTemas.find((t) => t.tema === tema)?.focos.map((f) => f.foco) || [];
  }, [drawerTemas, tema]);

  const drawerSubfocos = useMemo(() => {
    if (!foco) return [];
    const temaObj = drawerTemas.find((t) => t.tema === tema);
    return temaObj?.focos.find((f) => f.foco === foco)?.subfocos || [];
  }, [drawerTemas, tema, foco]);

  const drawerSubSubfocos = useMemo(() => {
    if (!subfoco) return [];
    const subObj = drawerSubfocos.find(
      (s) => (typeof s === 'string' ? s : s.subfoco) === subfoco
    );
    if (!subObj || typeof subObj === 'string') return [];
    return subObj.sub_subfocos || [];
  }, [drawerSubfocos, subfoco]);

  const classificationBreadcrumb = useMemo(
    () =>
      formatClassificationBreadcrumb({
        specialty,
        theme: tema,
        focus: foco,
        subfocus: subfoco,
        subSubfocus: subSubfoco
      }),
    [specialty, tema, foco, subfoco, subSubfoco]
  );

  const showSavedFeedback = (message: string) => {
    setSavedNotice(message);
    window.setTimeout(() => {
      setSavedNotice((prev) => (prev === message ? null : prev));
    }, 3500);
  };

  const handleInsertCloze = () => {
    const textarea = frontTextareaRef.current;
    if (!textarea) return;
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const selectedText = front.substring(start, end);
    const existingMatches = front.match(/\{\{c(\d+)::/g) || [];
    const nextNum = existingMatches.length + 1;
    const replacement = selectedText
      ? `{{c${nextNum}::${selectedText}}}`
      : `{{c${nextNum}::resposta}}`;

    setFront(front.substring(0, start) + replacement + front.substring(end));
    window.setTimeout(() => {
      textarea.focus();
      const cursor = start + replacement.length;
      textarea.setSelectionRange(cursor, cursor);
    }, 0);
  };

  const canSaveManualCard =
    (Boolean(front.trim()) || Boolean(frontImageUrl)) &&
    (Boolean(back.trim()) || Boolean(backImageUrl));

  const buildFlashcardItem = (
    deckId: string,
    payload: {
      front: string;
      back: string;
      comment?: string;
      imageFrontUrl?: string | null;
      imageUrl?: string | null;
      priority: 'essential' | 'standard';
      tags?: string[];
    }
  ): FlashcardItem => ({
    id: '',
    front: payload.front.trim(),
    back: payload.back.trim(),
    comment: payload.comment?.trim() || undefined,
    imageFrontUrl: payload.imageFrontUrl || null,
    imageUrl: payload.imageUrl || null,
    specialty: specialty.trim() || 'Geral',
    theme: tema.trim(),
    focus: foco.trim(),
    subfocus: subfoco.trim() || undefined,
    sub_subfocus: subSubfoco.trim() || undefined,
    subSubfocus: subSubfoco.trim() || undefined,
    deckId,
    sourceQuestionId: question.id,
    priority: payload.priority,
    tags: payload.tags && payload.tags.length > 0 ? payload.tags : undefined
  });

  const handleSaveManual = (keepOpen: boolean) => {
    if (!canSaveManualCard) return;
    const resolvedDeck = resolveChosenDeck();
    if (!resolvedDeck) return;

    const tags = tagsInput
      .split(',')
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean);

    const card = buildFlashcardItem(resolvedDeck.id, {
      front,
      back,
      comment,
      imageFrontUrl: frontImageUrl,
      imageUrl: backImageUrl,
      priority,
      tags
    });

    flashcardsService.saveNewFlashcard(card, user?.id);
    setSessionCreatedCount((prev) => prev + 1);
    onCardsCreated?.(1);
    showSavedFeedback(`Cartão salvo em ${resolvedDeck.name.replace(/::/g, ' › ')}!`);

    if (keepOpen) {
      setFront('');
      setBack('');
      setComment('');
      setFrontImageUrl(null);
      setBackImageUrl(null);
      setTagsInput('');
      frontTextareaRef.current?.focus();
    } else {
      onClose();
    }
  };

  const handleConfirmSingleSuggestion = (suggestion: SuggestedQuestionFlashcard): boolean => {
    const resolvedDeck = resolveChosenDeck();
    if (!resolvedDeck) return false;

    const card = buildFlashcardItem(resolvedDeck.id, {
      front: suggestion.front,
      back: suggestion.back,
      comment: suggestion.comment,
      priority: suggestion.priority,
      tags: suggestion.tags
    });

    flashcardsService.saveNewFlashcard(card, user?.id);
    setSessionCreatedCount((prev) => prev + 1);
    onCardsCreated?.(1);
    showSavedFeedback(`Sugestão confirmada e salva em ${resolvedDeck.name.replace(/::/g, ' › ')}!`);
    return true;
  };

  const handleConfirmBatchSuggestions = (items: SuggestedQuestionFlashcard[]): number => {
    const resolvedDeck = resolveChosenDeck();
    if (!resolvedDeck) return 0;

    const cards = items.map((suggestion) =>
      buildFlashcardItem(resolvedDeck.id, {
        front: suggestion.front,
        back: suggestion.back,
        comment: suggestion.comment,
        priority: suggestion.priority,
        tags: suggestion.tags
      })
    );

    flashcardsService.saveNewFlashcardsBatch(cards, user?.id);
    setSessionCreatedCount((prev) => prev + cards.length);
    onCardsCreated?.(cards.length);
    showSavedFeedback(
      `${cards.length} flashcard${cards.length > 1 ? 's' : ''} confirmado${cards.length > 1 ? 's' : ''} em ${resolvedDeck.name.replace(/::/g, ' › ')}!`
    );
    return cards.length;
  };

  return (
    <>
      <div className="shrink-0 flex items-center justify-between gap-3 px-5 sm:px-6 py-4 border-b border-zinc-100 dark:border-zinc-800">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-2xl flex items-center justify-center bg-[var(--accent-subtle)] border border-[var(--accent-border)] text-[var(--primary-color)] shrink-0">
            <Layers className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-heading font-black text-base sm:text-lg text-zinc-900 dark:text-zinc-100 tracking-tight">
                Criar Flashcards
              </h2>
              {sessionCreatedCount > 0 && (
                <Badge variant="success" size="sm" className="tabular-nums">
                  {sessionCreatedCount} salvo{sessionCreatedCount > 1 ? 's' : ''} nesta questão
                </Badge>
              )}
            </div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
              {[question.institution || question.banca, question.year, question.code]
                .filter(Boolean)
                .join(' • ')}
            </p>
          </div>
        </div>
        <BackArrowButton
          onClick={onClose}
          variant="ghost"
          title="Fechar (Esc)"
          ariaLabel="Fechar"
          className="shrink-0"
        />
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 sm:px-6 py-5 space-y-5 custom-scrollbar">
        {savedNotice && (
          <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-400 text-xs font-bold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{savedNotice}</span>
          </div>
        )}

        {/* 1. Escolha Obrigatória do Baralho (sem pré-seleção) */}
        <div ref={deckBoxRef} className="relative space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label className="text-xs font-bold text-zinc-800 dark:text-zinc-200 flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-zinc-400" />
              <span>Baralho de Destino *</span>
            </label>
            <span className="text-[10px] text-zinc-500">
              Use <code className="font-mono bg-zinc-100 dark:bg-zinc-800 px-1 rounded">::</code> para sub-baralho
            </span>
          </div>

          <div className="relative">
            <input
              ref={deckInputRef}
              type="text"
              value={deckInput}
              onFocus={() => setIsDeckMenuOpen(true)}
              onChange={(e) => {
                setDeckInput(e.target.value);
                setSelectedDeckId('');
                setDeckRequiredNotice(false);
                setIsDeckMenuOpen(true);
              }}
              placeholder="Escolha um baralho existente ou digite um novo..."
              className={`w-full pl-3.5 pr-9 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 transition-all text-xs sm:text-sm ${
                deckRequiredNotice
                  ? 'border-rose-500 focus:ring-rose-500/40'
                  : 'border-zinc-200 dark:border-zinc-800 focus:ring-zinc-400'
              }`}
            />
            <button
              type="button"
              onClick={() => setIsDeckMenuOpen((prev) => !prev)}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
              aria-label="Listar baralhos"
            >
              <ChevronDown
                className={`w-4 h-4 transition-transform ${isDeckMenuOpen ? 'rotate-180' : ''}`}
              />
            </button>
          </div>

          {deckRequiredNotice && (
            <p className="text-[11px] font-medium text-rose-600 dark:text-rose-400 flex items-center gap-1">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span>Selecione ou crie um baralho de destino antes de salvar.</span>
            </p>
          )}

          {isDeckMenuOpen && (
            <div className="absolute z-30 left-0 right-0 mt-1 max-h-56 overflow-y-auto rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-xl py-1.5 custom-scrollbar">
              {cleanTypedDeckPath && !exactDeckMatch && (
                <button
                  type="button"
                  onClick={() => {
                    resolveChosenDeck();
                    setIsDeckMenuOpen(false);
                  }}
                  className="w-full px-3.5 py-2 text-left flex items-center gap-2 text-xs font-bold text-[var(--primary-color)] hover:bg-[var(--accent-subtle)] cursor-pointer border-b border-zinc-100 dark:border-zinc-800"
                >
                  <FolderPlus className="w-4 h-4 shrink-0" />
                  <span className="truncate">
                    {cleanTypedDeckPath.includes('::')
                      ? `Criar sub-baralho "${cleanTypedDeckPath.replace(/::/g, ' › ')}"`
                      : `Criar baralho "${cleanTypedDeckPath}"`}
                  </span>
                </button>
              )}

              {filteredDecks.length > 0 ? (
                filteredDecks.map((d) => {
                  const isSelected = d.id === selectedDeckId;
                  return (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => {
                        setSelectedDeckId(d.id);
                        setDeckInput(d.name);
                        setDeckRequiredNotice(false);
                        setIsDeckMenuOpen(false);
                      }}
                      className={`w-full px-3.5 py-2 text-left flex items-center justify-between gap-2 text-xs transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-zinc-100 dark:bg-zinc-800 font-bold text-zinc-900 dark:text-zinc-100'
                          : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800/60'
                      }`}
                    >
                      <span className="truncate">{d.name.replace(/::/g, ' › ')}</span>
                      {d.id === 'deck-padrao' && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-zinc-200/70 dark:bg-zinc-700 text-zinc-500 dark:text-zinc-400 shrink-0">
                          Padrão
                        </span>
                      )}
                    </button>
                  );
                })
              ) : (
                <div className="px-3.5 py-2 text-[11px] text-zinc-400">
                  Nenhum baralho encontrado. Digite um nome acima para criar.
                </div>
              )}
            </div>
          )}
        </div>

        {/* 2. Classificação Clínica Pré-Sugerida da Questão */}
        <div className="rounded-2xl border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/60 dark:bg-zinc-900/40 overflow-hidden">
          <button
            type="button"
            onClick={() => setShowClassificationEditor((prev) => !prev)}
            className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left cursor-pointer hover:bg-zinc-100/60 dark:hover:bg-zinc-800/40 transition-colors"
          >
            <div className="min-w-0 space-y-1">
              <div className="text-[11px] font-bold text-zinc-700 dark:text-zinc-300">
                Classificação sugerida pela questão
              </div>
              {classificationBreadcrumb.length > 0 ? (
                <div className="flex flex-wrap items-center gap-1">
                  {classificationBreadcrumb.map((part, idx) => (
                    <React.Fragment key={`${part}-${idx}`}>
                      {idx > 0 && <span className="text-[10px] text-zinc-400">›</span>}
                      <Badge variant={idx === 0 ? 'theme' : 'outline'} size="sm">
                        {part}
                      </Badge>
                    </React.Fragment>
                  ))}
                </div>
              ) : (
                <span className="text-[11px] text-zinc-400">Sem classificação detectada</span>
              )}
            </div>
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-zinc-500 shrink-0">
              <span>{showClassificationEditor ? 'Ocultar' : 'Editar'}</span>
              {showClassificationEditor ? (
                <ChevronDown className="w-3.5 h-3.5" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5" />
              )}
            </span>
          </button>

          {showClassificationEditor && (
            <div className="px-3.5 pb-3.5 pt-2 grid sm:grid-cols-2 gap-2.5 text-xs border-t border-zinc-200/60 dark:border-zinc-800/60">
              <div>
                <label className="font-semibold text-zinc-600 dark:text-zinc-400 block mb-1">
                  Especialidade
                </label>
                <select
                  value={specialty}
                  onChange={(e) => {
                    setSpecialty(e.target.value);
                    setTema('');
                    setFoco('');
                    setSubfoco('');
                    setSubSubfoco('');
                  }}
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-zinc-400"
                >
                  <option value="">Sem especialidade</option>
                  {SPECIALTY_CONFIGS.map((sp) => (
                    <option key={sp.id} value={sp.name}>
                      {sp.name}
                    </option>
                  ))}
                  {specialty && !SPECIALTY_CONFIGS.some((sp) => sp.name === specialty) && (
                    <option value={specialty}>{specialty}</option>
                  )}
                </select>
              </div>

              {(drawerTemas.length > 0 || tema) && (
                <div>
                  <label className="font-semibold text-zinc-600 dark:text-zinc-400 block mb-1">
                    Tema
                  </label>
                  <select
                    value={tema}
                    onChange={(e) => {
                      setTema(e.target.value);
                      setFoco('');
                      setSubfoco('');
                      setSubSubfoco('');
                    }}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-zinc-400"
                  >
                    <option value="">Sem tema</option>
                    {drawerTemas.map((t) => (
                      <option key={t.tema} value={t.tema}>
                        {t.tema}
                      </option>
                    ))}
                    {tema && !drawerTemas.some((t) => t.tema === tema) && (
                      <option value={tema}>{tema}</option>
                    )}
                  </select>
                </div>
              )}

              {(drawerFocos.length > 0 || foco) && (
                <div>
                  <label className="font-semibold text-zinc-600 dark:text-zinc-400 block mb-1">
                    Foco
                  </label>
                  <select
                    value={foco}
                    onChange={(e) => {
                      setFoco(e.target.value);
                      setSubfoco('');
                      setSubSubfoco('');
                    }}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-zinc-400"
                  >
                    <option value="">Sem foco</option>
                    {drawerFocos.map((foc) => (
                      <option key={foc} value={foc}>
                        {foc}
                      </option>
                    ))}
                    {foco && !drawerFocos.includes(foco) && <option value={foco}>{foco}</option>}
                  </select>
                </div>
              )}

              {(drawerSubfocos.length > 0 || subfoco) && (
                <div>
                  <label className="font-semibold text-zinc-600 dark:text-zinc-400 block mb-1">
                    Subfoco
                  </label>
                  <select
                    value={subfoco}
                    onChange={(e) => {
                      setSubfoco(e.target.value);
                      setSubSubfoco('');
                    }}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-zinc-400"
                  >
                    <option value="">Nenhum</option>
                    {drawerSubfocos.map((s) => {
                      const sName = typeof s === 'string' ? s : s.subfoco;
                      return (
                        <option key={sName} value={sName}>
                          {sName}
                        </option>
                      );
                    })}
                    {subfoco &&
                      !drawerSubfocos.some((s) => (typeof s === 'string' ? s : s.subfoco) === subfoco) && (
                        <option value={subfoco}>{subfoco}</option>
                      )}
                  </select>
                </div>
              )}

              {(drawerSubSubfocos.length > 0 || subSubfoco) && (
                <div>
                  <label className="font-semibold text-zinc-600 dark:text-zinc-400 block mb-1">
                    Sub-subfoco
                  </label>
                  <select
                    value={subSubfoco}
                    onChange={(e) => setSubSubfoco(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-zinc-400"
                  >
                    <option value="">Nenhum</option>
                    {drawerSubSubfocos.map((ss) => (
                      <option key={ss} value={ss}>
                        {formatSubSubfocoDisplay(ss)}
                      </option>
                    ))}
                    {subSubfoco && !drawerSubSubfocos.includes(subSubfoco) && (
                      <option value={subSubfoco}>{formatSubSubfocoDisplay(subSubfoco)}</option>
                    )}
                  </select>
                </div>
              )}
            </div>
          )}
        </div>

        {/* 3. Motor Semântico de Sugestões Automáticas (até 5 com confirmação) */}
        <QuestionFlashcardSuggestionsPanel
          questionId={question.id}
          isAnswered={isAnswered}
          hasSelectedDeck={hasChosenDeck}
          onRequireDeck={promptDeckSelection}
          onConfirmSuggestion={handleConfirmSingleSuggestion}
          onConfirmBatch={handleConfirmBatchSuggestions}
        />

        {/* 4. Criação Manual em Sequência */}
        <div className="space-y-3 pt-1 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="ds-overline text-zinc-500 dark:text-zinc-400">
              Criação Manual em Sequência
            </span>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label className="font-bold text-zinc-700 dark:text-zinc-300">
                Frente (Pergunta ou Cloze) *
              </label>
              <button
                type="button"
                onClick={handleInsertCloze}
                className="text-[11px] font-bold px-2.5 py-1 rounded-lg border border-purple-500/30 bg-purple-500/10 text-purple-700 dark:text-purple-300 hover:bg-purple-500/20 transition-colors inline-flex items-center gap-1 cursor-pointer"
                title="Selecione um termo e clique para criar uma oclusão cloze"
              >
                <span>+ Cloze &#123;&#123;c1::...&#125;&#125;</span>
              </button>
            </div>
            <textarea
              ref={frontTextareaRef}
              rows={4}
              value={front}
              onChange={(e) => setFront(e.target.value)}
              onPaste={(e) => {
                const file = extractClipboardImageFile(e);
                if (file) {
                  e.preventDefault();
                  void uploadFlashcardImageFile(file)
                    .then((url) => setFrontImageUrl(url))
                    .catch(() => {});
                }
              }}
              placeholder="Ex: Na cetoacidose diabética, o critério de resolução requer bicarbonato {{c1::≥ 18 mEq/L}} e pH {{c2::> 7,30}}."
              className="w-full p-3 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-zinc-400 font-mono text-xs sm:text-sm"
            />
            <FlashcardImageField
              label="Imagem da Frente (Opcional)"
              imageUrl={frontImageUrl}
              onChange={setFrontImageUrl}
              compact
            />
          </div>

          <div className="space-y-1.5">
            <label className="font-bold text-zinc-700 dark:text-zinc-300 block">
              Verso (Resposta) *
            </label>
            <textarea
              rows={3}
              value={back}
              onChange={(e) => setBack(e.target.value)}
              onPaste={(e) => {
                const file = extractClipboardImageFile(e);
                if (file) {
                  e.preventDefault();
                  void uploadFlashcardImageFile(file)
                    .then((url) => setBackImageUrl(url))
                    .catch(() => {});
                }
              }}
              placeholder="Resposta direta e objetiva..."
              className="w-full p-3 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-zinc-400 text-xs sm:text-sm"
            />
            <FlashcardImageField
              label="Imagem do Verso (Opcional)"
              imageUrl={backImageUrl}
              onChange={setBackImageUrl}
              compact
            />
          </div>

          <div className="space-y-1">
            <label className="font-bold text-zinc-700 dark:text-zinc-300 block">
              Nota / Justificativa (Opcional)
            </label>
            <textarea
              rows={2}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Regra de ouro, mnemônico ou armadilha da banca..."
              className="w-full p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-zinc-400 text-xs"
            />
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <button
              type="button"
              onClick={() =>
                setPriority((prev) => (prev === 'essential' ? 'standard' : 'essential'))
              }
              className={`inline-flex items-center gap-2 px-3 py-2 rounded-xl font-bold border transition-colors cursor-pointer ${
                priority === 'essential'
                  ? 'bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30'
                  : 'bg-zinc-50 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400'
              }`}
            >
              <Star
                className={`w-3.5 h-3.5 ${
                  priority === 'essential' ? 'fill-amber-500 text-amber-500' : 'text-zinc-400'
                }`}
              />
              <span>Prioritário</span>
            </button>

            <div className="relative flex-1">
              <Tag className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={tagsInput}
                onChange={(e) => setTagsInput(e.target.value)}
                placeholder="Tags separadas por vírgula (opcional)"
                className="w-full pl-8 pr-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 text-xs focus:outline-none focus:ring-2 focus:ring-zinc-400"
              />
            </div>
          </div>
        </div>
      </div>

      <div className="shrink-0 px-5 sm:px-6 py-3.5 border-t border-zinc-100 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-900/40 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={onClose}>
          Fechar
        </Button>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={!canSaveManualCard}
          onClick={() => handleSaveManual(true)}
          leftIcon={<Plus className="w-3.5 h-3.5" />}
          className="rounded-xl font-bold"
        >
          Salvar e adicionar outro
        </Button>
        <Button
          type="button"
          variant="primary"
          size="sm"
          disabled={!canSaveManualCard}
          onClick={() => handleSaveManual(false)}
          leftIcon={<Check className="w-3.5 h-3.5" />}
          className="rounded-xl font-bold"
        >
          Salvar e fechar
        </Button>
      </div>
    </>
  );
};
