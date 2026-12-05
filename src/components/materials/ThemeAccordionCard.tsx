'use client';

import React from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { cn } from '@/components/ui/cn';
import { FocusMaterialRow } from './FocusMaterialRow';
import type { MaterialCatalogFocus, MaterialCatalogTheme } from '@/types/materials';

interface ThemeAccordionCardProps {
  theme: MaterialCatalogTheme;
  isExpanded: boolean;
  onToggleExpand: () => void;
  isMaterialCompleted: (focusKey: string) => boolean;
  isScheduleConfirmed: (focusKey: string) => boolean;
  onToggleMaterial: (focus: MaterialCatalogFocus) => void;
  onToggleSchedule: (focus: MaterialCatalogFocus) => void;
  barClass?: string;
  highlightedFocusKey?: string | null;
}

export const ThemeAccordionCard: React.FC<ThemeAccordionCardProps> = ({
  theme,
  isExpanded,
  onToggleExpand,
  isMaterialCompleted,
  isScheduleConfirmed,
  onToggleMaterial,
  onToggleSchedule,
  barClass = 'bg-zinc-300 dark:bg-zinc-700',
  highlightedFocusKey
}) => {
  const totalCount = theme.focos.length;
  const completedCount = theme.focos.reduce(
    (acc, f) => acc + (isMaterialCompleted(f.focusKey) ? 1 : 0),
    0
  );
  const progressPct = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  return (
    <div
      className={cn(
        'rounded-2xl border transition-all min-w-0 max-w-full overflow-hidden',
        isExpanded
          ? 'md:col-span-2 border-[var(--accent-border)] bg-[var(--bg-subtle,#f8fafc)] dark:bg-[#151519]'
          : 'border-zinc-200/90 dark:border-zinc-800/90 bg-[var(--bg-card,#ffffff)] dark:bg-[#121215] hover:border-zinc-300 dark:hover:border-zinc-700'
      )}
    >
      <button
        type="button"
        aria-expanded={isExpanded}
        onClick={onToggleExpand}
        className="w-full flex items-center justify-between gap-3 p-3.5 sm:p-4 text-left cursor-pointer"
      >
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm sm:text-[15px] font-semibold text-zinc-900 dark:text-zinc-100 leading-snug break-words">
              {theme.tema}
            </h3>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="h-1.5 flex-1 max-w-[140px] rounded-full bg-zinc-200/80 dark:bg-zinc-800 overflow-hidden">
              <div
                className={cn('h-full rounded-full transition-all duration-300', barClass)}
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <span className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums whitespace-nowrap">
              {completedCount}/{totalCount} {totalCount === 1 ? 'foco' : 'focos'}
            </span>
          </div>
        </div>

        <span
          className={cn(
            'flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border transition-colors',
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
        <div className="border-t border-zinc-200/80 dark:border-zinc-800/80 px-3 py-3 sm:px-4 sm:py-3.5 space-y-2">
          {theme.focos.map((focus) => (
            <FocusMaterialRow
              key={focus.focusKey}
              focus={focus}
              isMaterialCompleted={isMaterialCompleted(focus.focusKey)}
              isScheduleConfirmed={isScheduleConfirmed(focus.focusKey)}
              onToggleMaterial={onToggleMaterial}
              onToggleSchedule={onToggleSchedule}
              isHighlighted={highlightedFocusKey === focus.focusKey}
            />
          ))}
        </div>
      )}
    </div>
  );
};
