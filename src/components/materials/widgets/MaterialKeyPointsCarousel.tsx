'use client';

import React, { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { MaterialInlineText } from '../MaterialInlineText';

interface MaterialKeyPointsCarouselProps {
  keyPoints: string[];
}

export const MaterialKeyPointsCarousel: React.FC<MaterialKeyPointsCarouselProps> = React.memo(
  function MaterialKeyPointsCarousel({ keyPoints }) {
    const [activeIdx, setActiveIdx] = useState(0);
    const total = keyPoints.length;
    if (total === 0) return null;

    const safeIdx = activeIdx % total;
    const goPrev = () => setActiveIdx((i) => (i - 1 + total) % total);
    const goNext = () => setActiveIdx((i) => (i + 1) % total);

    const handleKeyDown = (e: React.KeyboardEvent<HTMLElement>) => {
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goPrev();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        goNext();
      }
    };

    return (
      <section
        role="region"
        aria-roledescription="carousel"
        aria-label="Pontos-Chave de Prova"
        tabIndex={0}
        onKeyDown={handleKeyDown}
        data-no-ink="true"
        data-no-highlight="true"
        className="rounded-2xl border border-[var(--accent-border)] bg-[var(--accent-subtle)]/50 p-4 sm:p-5 space-y-3 outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-color)]"
      >
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="ds-overline text-[var(--primary-color)]">Pontos-Chave de Prova</p>
            <p className="text-xs text-zinc-600 dark:text-zinc-400 tabular-nums">
              {safeIdx + 1} de {total}
            </p>
          </div>
          {total > 1 && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                aria-label="Ponto-chave anterior"
                onClick={goPrev}
                className="flex h-10 w-10 sm:h-8 sm:w-8 items-center justify-center rounded-xl border border-zinc-200 dark:border-zinc-800 bg-[var(--bg-card,#ffffff)] dark:bg-[#121215] text-zinc-700 dark:text-zinc-200 hover:border-[var(--primary-color)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-color)]"
              >
                <ChevronLeft className="h-4 w-4" strokeWidth={1.75} />
              </button>
              <button
                type="button"
                aria-label="Próximo ponto-chave"
                onClick={goNext}
                className="flex h-10 w-10 sm:h-8 sm:w-8 items-center justify-center rounded-xl border border-zinc-200 dark:border-zinc-800 bg-[var(--bg-card,#ffffff)] dark:bg-[#121215] text-zinc-700 dark:text-zinc-200 hover:border-[var(--primary-color)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-color)]"
              >
                <ChevronRight className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </div>
          )}
        </div>
        <p
          aria-live="polite"
          className="text-sm sm:text-[15px] font-medium text-zinc-900 dark:text-zinc-100 leading-relaxed"
        >
          <MaterialInlineText text={keyPoints[safeIdx]} />
        </p>
      </section>
    );
  }
);
