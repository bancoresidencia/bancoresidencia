'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  FileQuestion,
  Loader2,
  Plus,
  Scissors,
  XCircle
} from 'lucide-react';
import { cn } from '@/components/ui/cn';
import { useStudentData } from '@/context/StudentDataContext';
import { supabase } from '@/lib/supabase';
import { requestStudyQuestions } from '@/services/studyQuestionClient';
import type { ExtendedFilterState } from '@/services/questionService';
import type { Question } from '@/types';
import type { MaterialIncidenceTier } from '@/types/materials';
import { parseStructuredQuestionCommentary } from '@/utils/questionCommentaryParser';
import { sanitizeMedicalText } from '@/utils/textSanitizer';
import { MaterialInlineText } from './MaterialInlineText';

interface InlineMaterialQuestionBlockProps {
  title?: string;
  especialidade: string;
  tema: string;
  foco: string;
  subfocus?: string;
  questionIds?: string[];
  limit?: number;
  incidenceTier?: MaterialIncidenceTier;
  incidencePct?: number;
  defaultExpanded?: boolean;
  onCreateFlashcard?: (prefill: { front?: string; back?: string; comment?: string }) => void;
}

const INCIDENCE_BADGE_MAP: Record<
  MaterialIncidenceTier,
  { label: string; className: string }
> = {
  critical: {
    label: 'Recorrência Crítica',
    className: 'border-rose-500/35 bg-rose-500/12 text-rose-700 dark:text-rose-300'
  },
  high: {
    label: 'Alta Recorrência',
    className: 'border-amber-500/35 bg-amber-500/12 text-amber-700 dark:text-amber-300'
  },
  medium: {
    label: 'Média Recorrência',
    className: 'border-[var(--accent-border)] bg-[var(--accent-subtle)] text-[var(--primary-color)]'
  },
  low: {
    label: 'Baixa Recorrência',
    className: 'border-zinc-300 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300'
  },
  update: {
    label: 'Atualização de Diretriz',
    className: 'border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
  }
};

type AnswerLetter = '' | 'A' | 'B' | 'C' | 'D' | 'E';

function toAnswerLetter(value: string): AnswerLetter {
  const upper = value.trim().toUpperCase();
  if (upper === 'A' || upper === 'B' || upper === 'C' || upper === 'D' || upper === 'E') {
    return upper;
  }
  return '';
}

interface SolvedOptionItem {
  letter?: string;
  text?: string;
  explanation?: string;
  justification?: string;
}

interface SolvedResultState {
  selectedOption: AnswerLetter;
  correctAnswer: string;
  isCorrect: boolean;
  isAnulada: boolean;
  commentary: string;
  options?: SolvedOptionItem[];
}

export const InlineMaterialQuestionBlock: React.FC<InlineMaterialQuestionBlockProps> = ({
  title,
  especialidade,
  tema,
  foco,
  subfocus,
  questionIds,
  limit = 10,
  incidenceTier,
  incidencePct,
  defaultExpanded = true,
  onCreateFlashcard
}) => {
  const { recordAnswer } = useStudentData();

  const [isExpanded, setIsExpanded] = useState<boolean>(defaultExpanded);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [hasLoaded, setHasLoaded] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [currentIdx, setCurrentIdx] = useState<number>(0);

  const [selectedByQ, setSelectedByQ] = useState<Record<string, AnswerLetter>>({});
  const [eliminatedByQ, setEliminatedByQ] = useState<Record<string, string[]>>({});
  const [solvedByQ, setSolvedByQ] = useState<Record<string, SolvedResultState>>({});
  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const [solveError, setSolveError] = useState<string | null>(null);
  const [showCommentary, setShowCommentary] = useState<boolean>(false);
  const [expandedOptionExpl, setExpandedOptionExpl] = useState<Record<string, boolean>>({});

  const loadQuestions = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const filters: ExtendedFilterState = {
        especialidades: [especialidade],
        temas: tema ? [tema] : [],
        focos: foco ? [foco] : [],
        subfocos: subfocus ? [subfocus] : []
      };

      const res = await requestStudyQuestions<{ questions?: Question[]; data?: Question[] }>(
        questionIds && questionIds.length > 0
          ? { questionIds: questionIds.slice(0, limit), page: 1, pageSize: limit }
          : { filters, page: 1, pageSize: limit }
      );

      let list = Array.isArray(res.questions)
        ? res.questions
        : Array.isArray(res.data)
          ? res.data
          : [];

      // Fallback para o foco caso o subfoco ainda não tenha questões cadastradas
      if (list.length === 0 && subfocus && (!questionIds || questionIds.length === 0)) {
        const fallbackRes = await requestStudyQuestions<{ questions?: Question[]; data?: Question[] }>({
          filters: { ...filters, subfocos: [] },
          page: 1,
          pageSize: limit
        });
        list = Array.isArray(fallbackRes.questions)
          ? fallbackRes.questions
          : Array.isArray(fallbackRes.data)
            ? fallbackRes.data
            : [];
      }

      setQuestions(list.filter((q) => Array.isArray(q.options) && q.options.length > 0));
      setHasLoaded(true);
    } catch (err: unknown) {
      setLoadError(err instanceof Error ? err.message : 'Não foi possível carregar questões.');
    } finally {
      setIsLoading(false);
    }
  }, [especialidade, tema, foco, subfocus, questionIds, limit]);

  useEffect(() => {
    if (!isExpanded || hasLoaded) return;
    let active = true;
    const timer = window.setTimeout(() => {
      if (active) {
        void loadQuestions();
      }
    }, 0);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [isExpanded, hasLoaded, loadQuestions]);

  const currentQuestion = questions[currentIdx] ?? null;
  const solvedState = currentQuestion ? solvedByQ[currentQuestion.id] : undefined;
  const selectedOption: AnswerLetter = currentQuestion ? selectedByQ[currentQuestion.id] ?? '' : '';
  const eliminatedLetters = currentQuestion ? eliminatedByQ[currentQuestion.id] ?? [] : [];

  const handleToggleEliminate = (letter: string) => {
    if (!currentQuestion || solvedState) return;
    setEliminatedByQ((prev) => {
      const existing = prev[currentQuestion.id] ?? [];
      const next = existing.includes(letter)
        ? existing.filter((l) => l !== letter)
        : [...existing, letter];
      return { ...prev, [currentQuestion.id]: next };
    });
  };

  const handleSubmit = async () => {
    if (!currentQuestion || !selectedOption || solvedState || submittingId) return;
    setSubmittingId(currentQuestion.id);
    setSolveError(null);

    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      const {
        data: { session }
      } = await supabase.auth.getSession();
      if (session?.access_token) {
        headers.Authorization = `Bearer ${session.access_token}`;
      }

      const res = await fetch('/api/questions/solve', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          questionId: currentQuestion.id,
          selectedOption
        })
      });

      const json = (await res.json()) as {
        success?: boolean;
        error?: string;
        correctAnswer?: string;
        isCorrect?: boolean;
        isAnulada?: boolean;
        commentary?: string;
        options?: SolvedOptionItem[];
      };

      if (!res.ok || !json.success) {
        setSolveError(json.error || 'Não foi possível validar sua resposta.');
        return;
      }

      const correctAnswer = json.correctAnswer || '';
      const isCorrect = Boolean(json.isCorrect);
      const isAnulada = Boolean(json.isAnulada);
      const commentary = json.commentary || '';
      const resolvedOptions =
        Array.isArray(json.options) && json.options.length > 0
          ? json.options
          : currentQuestion.options;

      setSolvedByQ((prev) => ({
        ...prev,
        [currentQuestion.id]: {
          selectedOption,
          correctAnswer,
          isCorrect,
          isAnulada,
          commentary,
          options: resolvedOptions
        }
      }));
      setShowCommentary(true);

      recordAnswer(currentQuestion.id, selectedOption, isCorrect, {
        specialty: currentQuestion.specialty || especialidade,
        tema: currentQuestion.tema || tema,
        foco: currentQuestion.foco || foco,
        subfoco: currentQuestion.subfoco || subfocus,
        banca: currentQuestion.banca,
        year: currentQuestion.year,
        difficulty: currentQuestion.difficulty
      });
    } catch {
      setSolveError('Erro de conexão ao enviar resposta.');
    } finally {
      setSubmittingId(null);
    }
  };

  const parsedCommentary = useMemo(
    () =>
      solvedState && currentQuestion
        ? parseStructuredQuestionCommentary(
            solvedState.commentary,
            solvedState.options ?? currentQuestion.options
          )
        : null,
    [solvedState, currentQuestion]
  );
  const incidenceMeta = incidenceTier ? INCIDENCE_BADGE_MAP[incidenceTier] : null;
  const answeredCount = questions.reduce((acc, q) => acc + (solvedByQ[q.id] ? 1 : 0), 0);
  const expectedCount = questions.length || questionIds?.length || limit;

  return (
    <section className="rounded-2xl border border-[var(--accent-border)] bg-[var(--bg-card,#ffffff)] dark:bg-[#121215] overflow-hidden">
      {/* Cabeçalho compacto com badge de recorrência e passos numerados */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 px-4 py-3 bg-[var(--accent-subtle)]/55 border-b border-zinc-200/80 dark:border-zinc-800/80">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--primary-color)] text-[var(--primary-contrast,#ffffff)]">
            <FileQuestion className="h-4 w-4" strokeWidth={1.85} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-xs sm:text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                {title || (subfocus ? `Questões: ${subfocus}` : `Questões de Fixação • ${foco}`)}
              </p>
              {incidenceMeta && (
                <span
                  className={cn(
                    'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap tabular-nums',
                    incidenceMeta.className
                  )}
                >
                  <span>{incidenceMeta.label}</span>
                  {typeof incidencePct === 'number' && incidencePct > 0 && (
                    <span>({Math.round(incidencePct)}%)</span>
                  )}
                </span>
              )}
            </div>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
              {questions.length > 0
                ? `Questão ${currentIdx + 1} de ${questions.length} • ${answeredCount}/${questions.length} respondidas${
                    currentQuestion?.banca ? ` • ${currentQuestion.banca}` : ''
                  }${currentQuestion?.year ? ` (${currentQuestion.year})` : ''}`
                : `${expectedCount} ${expectedCount === 1 ? 'questão selecionada' : 'questões selecionadas'} para este tópico`}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {questions.length > 1 && isExpanded && (
            <div className="hidden sm:flex items-center gap-1" role="tablist" aria-label="Selecionar questão">
              {questions.map((q, idx) => {
                const res = solvedByQ[q.id];
                const isCurrent = idx === currentIdx;
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => {
                      setCurrentIdx(idx);
                      setShowCommentary(false);
                    }}
                    className={cn(
                      'flex h-6 w-6 items-center justify-center rounded-lg text-[11px] font-bold tabular-nums border transition-colors cursor-pointer',
                      res
                        ? res.isCorrect
                          ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : 'border-rose-500/60 bg-rose-500/15 text-rose-700 dark:text-rose-300'
                        : isCurrent
                          ? 'border-[var(--primary-color)] bg-[var(--primary-color)] text-[var(--primary-contrast,#ffffff)]'
                          : 'border-zinc-200 dark:border-zinc-700 bg-[var(--bg-card,#ffffff)] dark:bg-[#121215] text-zinc-600 dark:text-zinc-400 hover:border-zinc-400'
                    )}
                    title={`Ir para questão ${idx + 1}`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>
          )}

          <button
            type="button"
            onClick={() => setIsExpanded((v) => !v)}
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-[var(--bg-card,#ffffff)] dark:bg-[#121215] px-2.5 py-1 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:border-[var(--primary-color)] cursor-pointer shrink-0"
          >
            <span>{isExpanded ? 'Ocultar' : 'Resolver'}</span>
            {isExpanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>

      {isExpanded && (
        <div className="p-4 sm:p-5 space-y-4">
          {isLoading ? (
            <div className="flex items-center justify-center gap-2 py-6 text-xs sm:text-sm text-zinc-500 dark:text-zinc-400">
              <Loader2 className="h-4 w-4 animate-spin text-[var(--primary-color)]" />
              <span>Carregando questões vinculadas ao tópico...</span>
            </div>
          ) : loadError ? (
            <div className="text-xs sm:text-sm text-rose-600 dark:text-rose-400">{loadError}</div>
          ) : !currentQuestion ? (
            <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400">
              Ainda não há questões vinculadas diretamente a este tópico.
            </p>
          ) : (
            <>
              {/* Enunciado */}
              <div className="text-sm sm:text-[15px] leading-relaxed text-zinc-800 dark:text-zinc-200 whitespace-pre-line">
                {sanitizeMedicalText(currentQuestion.statement)}
              </div>

              {currentQuestion.imageUrl && (
                <div className="overflow-hidden rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={currentQuestion.imageUrl}
                    alt="Imagem clínica da questão"
                    loading="lazy"
                    className="max-h-72 mx-auto object-contain"
                  />
                </div>
              )}

              {/* Alternativas */}
              <div className="space-y-2">
                {currentQuestion.options.map((opt) => {
                  const letter = opt.letter.toUpperCase();
                  const isSelected = selectedOption === letter;
                  const isEliminated = eliminatedLetters.includes(letter);
                  const isGold = solvedState?.correctAnswer === letter;
                  const isWrongSelected = solvedState && isSelected && !solvedState.isCorrect;
                  const optExpl = parsedCommentary?.optionExplanations[letter];
                  const explKey = `${currentQuestion.id}:${letter}`;
                  const isExplOpen = Boolean(expandedOptionExpl[explKey]);

                  return (
                    <div
                      key={letter}
                      className={cn(
                        'rounded-xl border transition-colors',
                        solvedState
                          ? isGold
                            ? 'border-emerald-500/60 bg-emerald-500/10'
                            : isWrongSelected
                              ? 'border-rose-500/60 bg-rose-500/10'
                              : 'border-zinc-200/70 dark:border-zinc-800/70 opacity-85'
                          : isSelected
                            ? 'border-[var(--primary-color)] bg-[var(--accent-subtle)]/70'
                            : 'border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700'
                      )}
                    >
                      <div className="flex items-start gap-2.5 px-3 py-2.5">
                        <button
                          type="button"
                          disabled={Boolean(solvedState)}
                          onClick={() =>
                            setSelectedByQ((prev) => ({
                              ...prev,
                              [currentQuestion.id]: toAnswerLetter(letter)
                            }))
                          }
                          className="flex flex-1 items-start gap-2.5 text-left cursor-pointer disabled:cursor-default min-w-0"
                        >
                          <span
                            className={cn(
                              'mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-xs font-bold border',
                              solvedState && isGold
                                ? 'border-emerald-600 bg-emerald-600 text-white'
                                : isWrongSelected
                                  ? 'border-rose-600 bg-rose-600 text-white'
                                  : isSelected
                                    ? 'border-[var(--primary-color)] bg-[var(--primary-color)] text-[var(--primary-contrast,#ffffff)]'
                                    : 'border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300'
                            )}
                          >
                            {letter}
                          </span>
                          <span
                            className={cn(
                              'text-xs sm:text-sm leading-relaxed text-zinc-800 dark:text-zinc-200 break-words',
                              isEliminated && !solvedState && 'line-through opacity-45'
                            )}
                          >
                            {sanitizeMedicalText(opt.text)}
                          </span>
                        </button>

                        {!solvedState ? (
                          <button
                            type="button"
                            onClick={() => handleToggleEliminate(letter)}
                            title={isEliminated ? 'Restaurar alternativa' : 'Riscar alternativa'}
                            className={cn(
                              'mt-0.5 rounded-lg p-1 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer shrink-0',
                              isEliminated && 'text-rose-500'
                            )}
                          >
                            <Scissors className="h-3.5 w-3.5" strokeWidth={1.75} />
                          </button>
                        ) : (
                          optExpl && (
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedOptionExpl((prev) => ({
                                  ...prev,
                                  [explKey]: !prev[explKey]
                                }))
                              }
                              className="mt-0.5 shrink-0 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-[var(--bg-card,#ffffff)] dark:bg-[#121215] px-2 py-1 text-[11px] font-medium text-zinc-600 dark:text-zinc-300 hover:border-[var(--primary-color)] hover:text-[var(--primary-color)] cursor-pointer"
                            >
                              {isExplOpen ? 'Ocultar Justificativa' : 'Ver Justificativa'}
                            </button>
                          )
                        )}
                      </div>

                      {solvedState && optExpl && isExplOpen && (
                        <div className="mx-3 mb-2.5 rounded-lg border border-zinc-200/80 dark:border-zinc-800 bg-[var(--bg-card,#ffffff)]/90 dark:bg-zinc-900/70 px-3 py-2 text-xs leading-relaxed text-zinc-700 dark:text-zinc-300">
                          <span className="font-bold text-[var(--primary-color)]">
                            Justificativa ({letter}):{' '}
                          </span>
                          <MaterialInlineText text={optExpl} />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {solveError && (
                <p className="text-xs font-medium text-rose-600 dark:text-rose-400">{solveError}</p>
              )}

              {/* Ações e Feedback */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                {!solvedState ? (
                  <button
                    type="button"
                    disabled={!selectedOption || Boolean(submittingId)}
                    onClick={() => void handleSubmit()}
                    className="inline-flex items-center gap-2 rounded-xl bg-[var(--primary-color)] px-4 py-2 text-xs sm:text-sm font-semibold text-[var(--primary-contrast,#ffffff)] disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
                  >
                    {submittingId && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    <span>Responder</span>
                  </button>
                ) : (
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold',
                        solvedState.isCorrect
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                      )}
                    >
                      {solvedState.isCorrect ? (
                        <CheckCircle2 className="h-4 w-4" />
                      ) : (
                        <XCircle className="h-4 w-4" />
                      )}
                      <span>
                        {solvedState.isAnulada
                          ? 'Questão Anulada'
                          : solvedState.isCorrect
                            ? `Correto! Gabarito ${solvedState.correctAnswer}`
                            : `Incorreto • Gabarito ${solvedState.correctAnswer}`}
                      </span>
                    </span>

                    {solvedState.commentary && (
                      <button
                        type="button"
                        onClick={() => setShowCommentary((v) => !v)}
                        className="rounded-xl border border-zinc-200 dark:border-zinc-800 px-3 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:border-[var(--primary-color)] cursor-pointer"
                      >
                        {showCommentary ? 'Ocultar comentário' : 'Ver comentário'}
                      </button>
                    )}

                    {onCreateFlashcard && (
                      <button
                        type="button"
                        onClick={() =>
                          onCreateFlashcard({
                            front: sanitizeMedicalText(currentQuestion.statement).slice(0, 280),
                            back: `Gabarito ${solvedState.correctAnswer}: ${
                              parsedCommentary?.finalCommentary ||
                              sanitizeMedicalText(solvedState.commentary).slice(0, 320)
                            }`
                          })
                        }
                        className="inline-flex items-center gap-1 rounded-xl border border-zinc-200 dark:border-zinc-800 px-2.5 py-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:border-[var(--primary-color)] hover:text-[var(--primary-color)] cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>Flashcard</span>
                      </button>
                    )}
                  </div>
                )}

                {questions.length > 1 && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={currentIdx === 0}
                      onClick={() => {
                        setCurrentIdx((i) => Math.max(0, i - 1));
                        setShowCommentary(false);
                      }}
                      className="flex h-8 w-8 items-center justify-center rounded-xl border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
                      aria-label="Questão anterior"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      disabled={currentIdx >= questions.length - 1}
                      onClick={() => {
                        setCurrentIdx((i) => Math.min(questions.length - 1, i + 1));
                        setShowCommentary(false);
                      }}
                      className="flex h-8 w-8 items-center justify-center rounded-xl border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
                      aria-label="Próxima questão"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </div>

              {/* Comentário estruturado (modelo /questões) */}
              {solvedState && showCommentary && parsedCommentary && (
                <div className="space-y-2.5">
                  {parsedCommentary.finalCommentary && (
                    <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/80 dark:bg-zinc-900/60 p-3.5 text-xs sm:text-sm leading-relaxed text-zinc-700 dark:text-zinc-300 whitespace-pre-line space-y-1">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                        Comentário Final
                      </p>
                      <div>
                        <MaterialInlineText text={parsedCommentary.finalCommentary} />
                      </div>
                    </div>
                  )}

                  {parsedCommentary.mainErrorReason && (
                    <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 text-xs sm:text-[13px] leading-relaxed text-amber-950 dark:text-amber-200 whitespace-pre-line">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300 mb-1">
                        Armadilha da Questão
                      </p>
                      <MaterialInlineText text={parsedCommentary.mainErrorReason} />
                    </div>
                  )}

                  {parsedCommentary.takeHomeMessage && (
                    <div className="rounded-xl border border-[var(--accent-border)] bg-[var(--accent-subtle)]/70 p-3 text-xs sm:text-[13px] leading-relaxed text-zinc-900 dark:text-zinc-100 whitespace-pre-line">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--primary-color)] mb-1">
                        Take-Home Message
                      </p>
                      <MaterialInlineText text={parsedCommentary.takeHomeMessage} />
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      )}
    </section>
  );
};
