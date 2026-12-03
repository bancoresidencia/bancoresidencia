'use client';

import React from 'react';
import Link from 'next/link';
import { CalendarCheck2, CalendarPlus, Check, ChevronRight } from 'lucide-react';
import { cn } from '@/components/ui/cn';
import type { MaterialCatalogFocus } from '@/types/materials';

interface FocusMaterialRowProps {
  focus: MaterialCatalogFocus;
  isMaterialCompleted: boolean;
  isScheduleConfirmed: boolean;
  onToggleMaterial: (focus: MaterialCatalogFocus) => void;
  onToggleSchedule: (focus: MaterialCatalogFocus) => void;
  isHighlighted?: boolean;
}

export const FocusMaterialRow: React.FC<FocusMaterialRowProps> = ({
  focus,
  isMaterialCompleted,
  isScheduleConfirmed,
  onToggleMaterial,
  onToggleSchedule,
  isHighlighted = false
}) => {
  return (
    <div
      className={cn(
        'group flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 rounded-xl border px-3 py-2.5 sm:px-3.5 sm:py-3 transition-colors min-w-0 max-w-full',
        isHighlighted
          ? 'border-[var(--primary-color)] bg-[var(--accent-subtle)]/60'
          : isMaterialCompleted
            ? 'border-emerald-500/25 bg-emerald-500/[0.04] dark:bg-emerald-500/[0.06]'
            : 'border-zinc-200/80 dark:border-zinc-800/80 bg-[var(--bg-card,#ffffff)] dark:bg-[#121215] hover:border-zinc-300 dark:hover:border-zinc-700'
      )}
    >
      {/* Lado Esquerdo: Checkbox do Material + Título clicável */}
      <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
        <button
          type="button"
          role="checkbox"
          aria-checked={isMaterialCompleted}
          aria-label={`Marcar ${focus.foco} como visto`}
          onClick={() => onToggleMaterial(focus)}
          className={cn(
            'mt-0.5 sm:mt-0 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors cursor-pointer',
            isMaterialCompleted
              ? 'border-emerald-600 bg-emerald-600 text-white'
              : 'border-zinc-300 dark:border-zinc-600 bg-transparent hover:border-[var(--primary-color)]'
          )}
        >
          {isMaterialCompleted && <Check className="h-3.5 w-3.5" strokeWidth={2.5} />}
        </button>

        <Link
          href={`/materiais/${focus.slug}`}
          className="min-w-0 flex-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-left focus:outline-none"
        >
          <span
            className={cn(
              'text-sm font-medium leading-snug transition-colors break-words',
              isMaterialCompleted
                ? 'text-zinc-600 dark:text-zinc-300'
                : 'text-zinc-900 dark:text-zinc-100 group-hover:text-[var(--primary-color)]'
            )}
          >
            {focus.foco}
          </span>

          {focus.hasSummary && (
            <span className="inline-flex items-center rounded-full bg-[var(--accent-subtle)] border border-[var(--accent-border)] px-2 py-0.5 text-[11px] font-medium text-[var(--primary-color)]">
              Resumo
            </span>
          )}
          {focus.hasBook && (
            <span className="inline-flex items-center rounded-full bg-zinc-100 dark:bg-zinc-800 px-2 py-0.5 text-[11px] font-medium text-zinc-700 dark:text-zinc-300">
              Livro
            </span>
          )}
        </Link>
      </div>

      {/* Lado Direito: Confirmar no Cronograma + Abrir Material */}
      <div className="flex items-center justify-end gap-2 pl-8 sm:pl-0 shrink-0">
        <button
          type="button"
          onClick={() => onToggleSchedule(focus)}
          title={
            isScheduleConfirmed
              ? 'Confirmado no checklist do Cronograma (clique para remover)'
              : 'Confirmar também no checklist do Cronograma'
          }
          className={cn(
            'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap',
            isScheduleConfirmed
              ? 'border-[var(--accent-border)] bg-[var(--accent-subtle)] text-[var(--primary-color)]'
              : isMaterialCompleted
                ? 'border-[var(--accent-border)] bg-transparent text-[var(--primary-color)] hover:bg-[var(--accent-subtle)]'
                : 'border-zinc-200 dark:border-zinc-800 bg-transparent text-zinc-500 dark:text-zinc-400 hover:border-zinc-300 dark:hover:border-zinc-700 hover:text-zinc-800 dark:hover:text-zinc-200'
          )}
        >
          {isScheduleConfirmed ? (
            <CalendarCheck2 className="h-3.5 w-3.5 shrink-0" strokeWidth={1.9} />
          ) : (
            <CalendarPlus className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
          )}
          <span>
            {isScheduleConfirmed ? 'No Cronograma' : 'Cronograma'}
          </span>
        </button>

        <Link
          href={`/materiais/${focus.slug}`}
          className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/70 px-2.5 py-1 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:border-[var(--primary-color)] hover:text-[var(--primary-color)] transition-colors whitespace-nowrap"
        >
          <span>Abrir</span>
          <ChevronRight className="h-3.5 w-3.5" strokeWidth={1.75} />
        </Link>
      </div>
    </div>
  );
};
