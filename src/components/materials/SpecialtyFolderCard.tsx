'use client';

import React from 'react';
import { ArrowUpRight } from 'lucide-react';
import { cn } from '@/components/ui/cn';
import type { MaterialCatalogSpecialty } from '@/types/materials';

interface SpecialtyFolderCardProps {
  specialty: MaterialCatalogSpecialty;
  index: number;
  completedCount: number;
  availableCount: number;
  onOpen: () => void;
}

const TAB_ALIGNMENTS = [
  'justify-start pl-4',
  'justify-center',
  'justify-end pr-4'
] as const;

export const SpecialtyFolderCard: React.FC<SpecialtyFolderCardProps> = ({
  specialty,
  index,
  completedCount,
  availableCount,
  onOpen
}) => {
  const totalFocos = specialty.totalFocos;
  const pct = totalFocos > 0 ? Math.round((completedCount / totalFocos) * 100) : 0;
  const hasContent = availableCount > 0;
  const tabAlign = TAB_ALIGNMENTS[index % TAB_ALIGNMENTS.length];

  return (
    <button
      type="button"
      onClick={onOpen}
      style={{ zIndex: index + 1 }}
      className={cn(
        'group relative w-full text-left focus:outline-none cursor-pointer',
        'transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]',
        'hover:-translate-y-5 focus-visible:-translate-y-5 hover:z-30 focus-visible:z-30',
        index > 0 && '-mt-6 sm:-mt-10'
      )}
    >
      {/* Aba superior escalonada da pasta */}
      <div className={cn('flex w-full', tabAlign)}>
        <div
          className={cn(
            'inline-flex items-center gap-2 rounded-t-xl border border-b-0 px-3.5 py-1.5 text-[11px] font-medium transition-colors duration-200',
            'border-zinc-200/90 dark:border-zinc-800 bg-zinc-100/95 dark:bg-zinc-900/95 text-zinc-600 dark:text-zinc-300',
            'group-hover:border-zinc-300 dark:group-hover:border-zinc-700 group-hover:bg-white dark:group-hover:bg-[#16161a]'
          )}
        >
          <span className="tabular-nums">{specialty.temas.length} temas</span>
          {hasContent && (
            <span
              className="h-1.5 w-1.5 rounded-full bg-[var(--primary-color)]"
              title={`${availableCount} com conteúdo`}
            />
          )}
        </div>
      </div>

      {/* Folha interna discreta (aparece quando há conteúdo publicado) */}
      {hasContent && (
        <div
          aria-hidden="true"
          className="pointer-events-none mx-4 -mb-2 h-2.5 rounded-t-lg border border-b-0 border-zinc-200/80 dark:border-zinc-700/80 bg-white dark:bg-zinc-900 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:-translate-y-1"
        />
      )}

      {/* Corpo grande da pasta */}
      <div
        className={cn(
          'relative overflow-hidden rounded-2xl border px-5 py-5 sm:px-6 sm:py-6 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]',
          'border-zinc-200/90 dark:border-zinc-800 bg-[var(--bg-card,#ffffff)] dark:bg-[#121215]',
          'shadow-[0_-6px_18px_-8px_rgba(0,0,0,0.08)] dark:shadow-[0_-6px_18px_-8px_rgba(0,0,0,0.45)]',
          'group-hover:border-zinc-300 dark:group-hover:border-zinc-700 group-hover:shadow-[0_-10px_24px_-8px_rgba(0,0,0,0.12)]',
          'group-focus-visible:ring-2 group-focus-visible:ring-[var(--primary-color)]'
        )}
      >
        {/* Linha fina de progresso integrada no topo do corpo */}
        <div className="absolute inset-x-0 top-0 h-0.5 bg-zinc-100 dark:bg-zinc-800/80">
          <div
            className="h-full bg-[var(--primary-color)] transition-all duration-500 ease-out"
            style={{ width: `${pct}%` }}
          />
        </div>

        <div className="flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h3 className="text-base sm:text-lg font-semibold tracking-tight text-zinc-900 dark:text-zinc-100 truncate">
              {specialty.especialidade}
            </h3>
            <p className="mt-1 text-xs sm:text-sm text-zinc-500 dark:text-zinc-400 tabular-nums">
              {completedCount}/{totalFocos} focos vistos
            </p>
          </div>

          <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-zinc-400 transition-all duration-200 group-hover:bg-zinc-100 dark:group-hover:bg-zinc-800 group-hover:text-zinc-700 dark:group-hover:text-zinc-200">
            <ArrowUpRight
              className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
              strokeWidth={1.75}
            />
          </span>
        </div>
      </div>
    </button>
  );
};
