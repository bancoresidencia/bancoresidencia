'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Brain,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ExternalLink,
  Plus,
  RotateCw
} from 'lucide-react';
import { cn } from '@/components/ui/cn';
import { useAuth } from '@/context/AuthContext';
import { flashcardsService } from '@/services/flashcardsService';
import type { FlashcardItem, FlashcardRating } from '@/types/flashcards';
import { previewRatingOptions } from '@/utils/ankiScheduler';

interface InlineMaterialFlashcardBlockProps {
  title?: string;
  especialidade: string;
  tema: string;
  foco: string;
  subfocus?: string;
  flashcardIds?: string[];
  limit?: number;
  defaultExpanded?: boolean;
  onCreateFlashcard?: (prefill?: { front?: string; back?: string; comment?: string }) => void;
}

function normalizeMatch(value?: string): string {
  return (value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function renderClozeText(text: string, reveal: boolean) {
  const parts = text.split(/(\{\{c\d+::.*?\}\})/g);
  return parts.map((part, idx) => {
    if (part.startsWith('{{c') && part.includes('::')) {
      const match = part.match(/\{\{c\d+::(.*?)\}\}/);
      const answer = match ? match[1] : part;
      if (!reveal) {
        return (
          <span
            key={idx}
            className="inline-flex items-center rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-200/80 dark:bg-zinc-800 px-1.5 py-0.5 mx-0.5 font-mono text-xs font-bold text-zinc-800 dark:text-zinc-200"
          >
            [...]
          </span>
        );
      }
      return (
        <span
          key={idx}
          className="inline-flex items-center rounded-md border border-emerald-500/35 bg-emerald-500/15 px-1.5 py-0.5 mx-0.5 text-xs sm:text-sm font-semibold text-emerald-800 dark:text-emerald-300"
        >
          {answer}
        </span>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

const RATING_BUTTONS: Array<{
  rating: FlashcardRating;
  label: string;
  className: string;
}> = [
  {
    rating: 'again',
    label: 'Errei',
    className:
      'border-rose-500/35 bg-rose-500/10 text-rose-700 dark:text-rose-300 hover:bg-rose-500/20'
  },
  {
    rating: 'hard',
    label: 'Difícil',
    className:
      'border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300 hover:bg-amber-500/20'
  },
  {
    rating: 'good',
    label: 'Bom',
    className:
      'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20'
  },
  {
    rating: 'easy',
    label: 'Fácil',
    className:
      'border-[var(--accent-border)] bg-[var(--accent-subtle)] text-[var(--primary-color)] hover:opacity-90'
  }
];

export const InlineMaterialFlashcardBlock: React.FC<InlineMaterialFlashcardBlockProps> = ({
  title,
  especialidade,
  tema,
  foco,
  subfocus,
  flashcardIds,
  limit = 8,
  defaultExpanded = true,
  onCreateFlashcard
}) => {
  const { user } = useAuth();
  const userId = user?.id ?? null;

  const [isExpanded, setIsExpanded] = useState<boolean>(defaultExpanded);
  const [currentIdx, setCurrentIdx] = useState<number>(0);
  const [isFlipped, setIsFlipped] = useState<boolean>(false);
  const [reviewedCount, setReviewedCount] = useState<number>(0);
  const [revisionTick, setRevisionTick] = useState<number>(0);

  const cards = useMemo<FlashcardItem[]>(() => {
    void revisionTick;
    const all = flashcardsService.getFlashcards({ userId });

    if (flashcardIds && flashcardIds.length > 0) {
      const idSet = new Set(flashcardIds);
      return all.filter((c) => idSet.has(c.id)).slice(0, limit);
    }

    const normFocus = normalizeMatch(foco);
    const normSubfocus = normalizeMatch(subfocus);

    const byFocus = all.filter((c) => {
      const cardFocus = normalizeMatch(c.focus);
      return cardFocus === normFocus || (normFocus.length > 4 && cardFocus.includes(normFocus));
    });

    if (normSubfocus) {
      const bySub = byFocus.filter((c) =>
        normalizeMatch(c.subfocus ?? undefined).includes(normSubfocus)
      );
      if (bySub.length > 0) return bySub.slice(0, limit);
    }

    return byFocus.slice(0, limit);
  }, [userId, flashcardIds, foco, subfocus, limit, revisionTick]);

  const schedulerSettings = useMemo(
    () => flashcardsService.getSchedulerSettings(userId),
    [userId]
  );

  const currentCard = cards[currentIdx] ?? null;

  const ratingPreviews = useMemo(() => {
    if (!currentCard) return null;
    return previewRatingOptions(currentCard.progress, new Date(), schedulerSettings);
  }, [currentCard, schedulerSettings]);

  const handleRate = (rating: FlashcardRating) => {
    if (!currentCard) return;
    flashcardsService.recordReview(currentCard.id, rating, userId);
    setReviewedCount((c) => c + 1);
    setIsFlipped(false);
    setRevisionTick((t) => t + 1);
    if (currentIdx < cards.length - 1) {
      setCurrentIdx((i) => i + 1);
    }
  };

  const fullDeckParams = new URLSearchParams({
    especialidade,
    tema,
    foco
  });

  return (
    <section className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-[var(--bg-card,#ffffff)] dark:bg-[#121215] overflow-hidden">
      <div className="flex items-center justify-between gap-3 px-4 py-3 bg-zinc-50/90 dark:bg-zinc-900/70 border-b border-zinc-200/80 dark:border-zinc-800/80">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[var(--accent-border)] bg-[var(--accent-subtle)] text-[var(--primary-color)]">
            <Brain className="h-4 w-4" strokeWidth={1.85} />
          </div>
          <div className="min-w-0">
            <p className="text-xs sm:text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
              {title || (subfocus ? `Flashcards: ${subfocus}` : `Flashcards do Foco • ${foco}`)}
            </p>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
              {cards.length > 0
                ? `Card ${currentIdx + 1} de ${cards.length} • ${reviewedCount} ${reviewedCount === 1 ? 'revisado' : 'revisados'}`
                : 'Nenhum flashcard vinculado ainda'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {onCreateFlashcard && (
            <button
              type="button"
              onClick={() => onCreateFlashcard()}
              className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-[var(--bg-card,#ffffff)] dark:bg-[#121215] px-2.5 py-1 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:border-[var(--primary-color)] hover:text-[var(--primary-color)] cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Criar card</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setIsExpanded((v) => !v)}
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-[var(--bg-card,#ffffff)] dark:bg-[#121215] px-2.5 py-1 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:border-[var(--primary-color)] cursor-pointer"
          >
            <span>{isExpanded ? 'Ocultar' : 'Praticar'}</span>
            {isExpanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>

      {isExpanded && (
        <div className="p-4 sm:p-5 space-y-4">
          {!currentCard ? (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400">
                Ainda não há flashcards cadastrados para este tópico. Você pode criar o primeiro agora mesmo.
              </p>
              {onCreateFlashcard && (
                <button
                  type="button"
                  onClick={() => onCreateFlashcard()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--primary-color)] px-3.5 py-2 text-xs font-semibold text-[var(--primary-contrast,#ffffff)] cursor-pointer shrink-0"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Criar Flashcard</span>
                </button>
              )}
            </div>
          ) : (
            <>
              {/* Cartão interativo frente/verso */}
              <div
                onClick={() => setIsFlipped((f) => !f)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setIsFlipped((f) => !f);
                  }
                }}
                className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-[var(--bg-subtle,#f8fafc)] dark:bg-[#16161a] p-4 sm:p-5 space-y-3 cursor-pointer hover:border-[var(--accent-border)] transition-colors"
              >
                <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  <span>{isFlipped ? 'Resposta' : 'Pergunta'}</span>
                  <span className="inline-flex items-center gap-1 font-medium normal-case">
                    <RotateCw className="h-3 w-3" />
                    <span>{isFlipped ? 'Mostrar frente' : 'Clique para revelar'}</span>
                  </span>
                </div>

                <div className="text-sm sm:text-[15px] font-medium text-zinc-900 dark:text-zinc-100 leading-relaxed whitespace-pre-line">
                  {renderClozeText(currentCard.front, isFlipped)}
                </div>

                {isFlipped && (
                  <div className="pt-3 border-t border-zinc-200/80 dark:border-zinc-800/80 space-y-2">
                    {currentCard.back && currentCard.back !== currentCard.front && (
                      <p className="text-sm leading-relaxed text-zinc-800 dark:text-zinc-200 whitespace-pre-line">
                        {renderClozeText(currentCard.back, true)}
                      </p>
                    )}
                    {currentCard.comment && (
                      <p className="text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                        {currentCard.comment}
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* Controles FSRS + Navegação */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                {isFlipped && ratingPreviews ? (
                  <div className="grid grid-cols-4 gap-1.5 flex-1">
                    {RATING_BUTTONS.map((btn) => (
                      <button
                        key={btn.rating}
                        type="button"
                        onClick={() => handleRate(btn.rating)}
                        className={cn(
                          'flex flex-col items-center justify-center rounded-xl border px-2 py-2 text-xs font-semibold transition-colors cursor-pointer',
                          btn.className
                        )}
                      >
                        <span>{btn.label}</span>
                        <span className="text-[10px] font-normal opacity-80 tabular-nums">
                          {ratingPreviews[btn.rating].label}
                        </span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setIsFlipped(true)}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--primary-color)] px-4 py-2 text-xs sm:text-sm font-semibold text-[var(--primary-contrast,#ffffff)] cursor-pointer"
                  >
                    <span>Mostrar Resposta</span>
                  </button>
                )}

                <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={currentIdx === 0}
                      onClick={() => {
                        setCurrentIdx((i) => Math.max(0, i - 1));
                        setIsFlipped(false);
                      }}
                      className="flex h-8 w-8 items-center justify-center rounded-xl border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
                      aria-label="Flashcard anterior"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      disabled={currentIdx >= cards.length - 1}
                      onClick={() => {
                        setCurrentIdx((i) => Math.min(cards.length - 1, i + 1));
                        setIsFlipped(false);
                      }}
                      className="flex h-8 w-8 items-center justify-center rounded-xl border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
                      aria-label="Próximo flashcard"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>

                  <Link
                    href={`/flashcards?${fullDeckParams.toString()}`}
                    className="inline-flex items-center gap-1 rounded-xl border border-zinc-200 dark:border-zinc-800 px-2.5 py-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:border-[var(--primary-color)] hover:text-[var(--primary-color)] transition-colors"
                  >
                    <span>Tela cheia</span>
                    <ExternalLink className="h-3 w-3" />
                  </Link>
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </section>
  );
};
