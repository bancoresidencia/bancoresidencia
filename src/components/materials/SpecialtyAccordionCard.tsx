'use client';

import React from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { cn } from '@/components/ui/cn';
import { getSpecialtyVisual } from './specialtyVisuals';
import { ThemeAccordionCard } from './ThemeAccordionCard';
import type { MaterialCatalogFocus, MaterialCatalogSpecialty } from '@/types/materials';

interface SpecialtyAccordionCardProps {
  specialty: MaterialCatalogSpecialty;
  isExpanded: boolean;
  onToggleExpand: () => void;
  expandedThemes: ReadonlySet<string>;
  onToggleTheme: (themeSlug: string) => void;
  isMaterialCompleted: (focusKey: string) => boolean;
  isScheduleConfirmed: (focusKey: string) => boolean;
  onToggleMaterial: (focus: MaterialCatalogFocus) => void;
  onToggleSchedule: (focus: MaterialCatalogFocus) => void;
  highlightedFocusKey?: string | null;
}

export const SpecialtyAccordionCard: React.FC<SpecialtyAccordionCardProps> = ({
  specialty,
  isExpanded,
  onToggleExpand,
  expandedThemes,
  onToggleTheme,
  isMaterialCompleted,
  isScheduleConfirmed,
  onToggleMaterial,
  onToggleSchedule,
  highlightedFocusKey
}) => {
  const visual = getSpecialtyVisual(specialty.especialidade);
  const Icon = visual.icon;

  const totalFocos = specialty.temas.reduce((acc, t) => acc + t.focos.length, 0);
  const completedFocos = specialty.temas.reduce(
    (acc, t) =>
      acc + t.focos.reduce((inner, f) => inner + (isMaterialCompleted(f.focusKey) ? 1 : 0), 0),
    0
  );
  const progressPct = totalFocos > 0 ? Math.round((completedFocos / totalFocos) * 100) : 0;

  return (
    <section
      className={cn(
        'rounded-2xl border bg-[var(--bg-card,#ffffff)] dark:bg-[#121215] transition-colors min-w-0 max-w-full overflow-hidden',
        isExpanded
          ? 'border-zinc-300 dark:border-zinc-700'
          : cn('border-zinc-200 dark:border-zinc-800', visual.accentBorderClass)
      )}
    >
      <button
        type="button"
        aria-expanded={isExpanded}
        onClick={onToggleExpand}
        className="w-full flex items-center justify-between gap-3 sm:gap-4 p-4 sm:p-5 text-left cursor-pointer"
      >
        <div className="flex items-center gap-3.5 min-w-0 flex-1">
          <div
            className={cn(
              'flex h-10 w-10 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-xl',
              visual.iconBgClass,
              visual.iconTextClass
            )}
            aria-hidden="true"
          >
            <Icon className="h-5 w-5" strokeWidth={1.75} />
          </div>

          <div className="min-w-0 flex-1">
            <h2 className="text-base sm:text-lg font-semibold text-zinc-900 dark:text-zinc-100 leading-snug break-words">
              {specialty.especialidade}
            </h2>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                {specialty.temas.length} {specialty.temas.length === 1 ? 'tema' : 'temas'} •{' '}
                {totalFocos} {totalFocos === 1 ? 'foco' : 'focos'}
              </span>

              <div className="flex items-center gap-2">
                <div className="h-1.5 w-20 sm:w-28 rounded-full bg-zinc-200/80 dark:bg-zinc-800 overflow-hidden">
                  <div
                    className={cn('h-full rounded-full transition-all duration-300', visual.barClass)}
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
                <span className="text-xs font-medium text-zinc-600 dark:text-zinc-400 tabular-nums">
                  {completedFocos}/{totalFocos}
                </span>
              </div>
            </div>
          </div>
        </div>

        <span
          className={cn(
            'flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border transition-colors',
            isExpanded
              ? 'border-[var(--accent-border)] bg-[var(--accent-subtle)] text-[var(--primary-color)]'
              : 'border-zinc-200 dark:border-zinc-800 text-zinc-500 dark:text-zinc-400'
          )}
        >
          {isExpanded ? (
            <ChevronDown className="h-4 w-4" strokeWidth={1.9} />
          ) : (
            <ChevronRight className="h-4 w-4" strokeWidth={1.75} />
          )}
        </span>
      </button>

      {isExpanded && (
        <div className="border-t border-zinc-200/80 dark:border-zinc-800/80 p-3.5 sm:p-5 bg-zinc-50/50 dark:bg-[#0e0e11]/60">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {specialty.temas.map((theme) => (
              <ThemeAccordionCard
                key={theme.slug}
                theme={theme}
                isExpanded={expandedThemes.has(theme.slug)}
                onToggleExpand={() => onToggleTheme(theme.slug)}
                isMaterialCompleted={isMaterialCompleted}
                isScheduleConfirmed={isScheduleConfirmed}
                onToggleMaterial={onToggleMaterial}
                onToggleSchedule={onToggleSchedule}
                barClass={visual.barClass}
                highlightedFocusKey={highlightedFocusKey}
              />
            ))}
          </div>
        </div>
      )}
    </section>
  );
};
