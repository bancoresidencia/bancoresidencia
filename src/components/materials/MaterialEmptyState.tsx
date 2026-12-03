'use client';

import React from 'react';
import { BookOpen, FileText } from 'lucide-react';
import type { MaterialCatalogFocus, MaterialVersionMode } from '@/types/materials';

interface MaterialEmptyStateProps {
  focus: MaterialCatalogFocus;
  requestedMode: MaterialVersionMode;
  onSwitchToAvailable?: (mode: MaterialVersionMode) => void;
}

export const MaterialEmptyState: React.FC<MaterialEmptyStateProps> = ({
  focus,
  requestedMode,
  onSwitchToAvailable
}) => {
  const alternativeMode: MaterialVersionMode | null =
    requestedMode === 'book' && focus.hasSummary
      ? 'summary'
      : requestedMode === 'summary' && focus.hasBook
        ? 'book'
        : null;

  const isBookMissing = requestedMode === 'book';

  return (
    <section className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-[var(--bg-card,#ffffff)] dark:bg-[#121215] p-5 sm:p-6 space-y-5">
      <div className="flex items-start gap-3.5">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--accent-border)] bg-[var(--accent-subtle)] text-[var(--primary-color)]">
          {isBookMissing ? (
            <BookOpen className="h-5 w-5" strokeWidth={1.75} />
          ) : (
            <FileText className="h-5 w-5" strokeWidth={1.75} />
          )}
        </div>
        <div className="space-y-1 min-w-0">
          <h2 className="text-base sm:text-lg font-semibold text-zinc-900 dark:text-zinc-100">
            {isBookMissing
              ? 'Versão Livro em preparação'
              : 'Material teórico em preparação'}
          </h2>
          <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
            {isBookMissing
              ? `A versão completa (Livro) de ${focus.foco} ainda está sendo produzida. Você pode continuar estudando pela versão Resumo ou praticar questões e flashcards deste foco.`
              : `O material teórico de ${focus.foco} ainda será publicado. Enquanto isso, você já pode marcar seu progresso no checklist, confirmar no Cronograma e praticar questões ou flashcards abaixo.`}
          </p>
        </div>
      </div>

      {alternativeMode && onSwitchToAvailable && (
        <div>
          <button
            type="button"
            onClick={() => onSwitchToAvailable(alternativeMode)}
            className="inline-flex items-center gap-2 rounded-xl bg-[var(--primary-color)] px-4 py-2 text-xs sm:text-sm font-medium text-[var(--primary-contrast,#ffffff)] hover:opacity-95 transition-opacity cursor-pointer"
          >
            <FileText className="h-4 w-4" strokeWidth={1.75} />
            <span>
              Abrir versão {alternativeMode === 'summary' ? 'Resumo' : 'Livro'} disponível
            </span>
          </button>
        </div>
      )}

      {focus.subfocos.length > 0 && (
        <div className="pt-4 border-t border-zinc-200/80 dark:border-zinc-800/80 space-y-2.5">
          <p className="ds-overline text-zinc-500 dark:text-zinc-400">
            Subfocos mapeados neste foco
          </p>
          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {focus.subfocos.map((subfoco) => (
              <li
                key={subfoco}
                className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-zinc-900/50 px-3 py-2 text-xs sm:text-sm text-zinc-700 dark:text-zinc-300"
              >
                {subfoco}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
};
