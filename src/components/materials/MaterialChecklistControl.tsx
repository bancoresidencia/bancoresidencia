'use client';

import React from 'react';
import { CalendarCheck2, CalendarPlus, Check } from 'lucide-react';
import { cn } from '@/components/ui/cn';

interface MaterialChecklistControlProps {
  isMaterialCompleted: boolean;
  isScheduleConfirmed: boolean;
  onToggleMaterial: () => void;
  onToggleSchedule: () => void;
  compact?: boolean;
  className?: string;
}

export const MaterialChecklistControl: React.FC<MaterialChecklistControlProps> = ({
  isMaterialCompleted,
  isScheduleConfirmed,
  onToggleMaterial,
  onToggleSchedule,
  compact = false,
  className
}) => {
  return (
    <div className={cn('flex flex-wrap items-center gap-2', className)}>
      <button
        type="button"
        role="checkbox"
        aria-checked={isMaterialCompleted}
        onClick={onToggleMaterial}
        className={cn(
          'inline-flex items-center gap-2 rounded-xl border font-medium transition-colors cursor-pointer select-none',
          compact ? 'px-2.5 py-1.5 text-xs' : 'px-3 py-2 text-xs sm:text-sm',
          isMaterialCompleted
            ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
            : 'border-zinc-200 dark:border-zinc-800 bg-[var(--bg-card,#ffffff)] dark:bg-[#121215] text-zinc-700 dark:text-zinc-300 hover:border-zinc-300 dark:hover:border-zinc-700'
        )}
      >
        <span
          className={cn(
            'flex h-4 w-4 shrink-0 items-center justify-center rounded-md border transition-colors',
            isMaterialCompleted
              ? 'border-emerald-600 bg-emerald-600 text-white'
              : 'border-zinc-300 dark:border-zinc-600 bg-transparent'
          )}
        >
          {isMaterialCompleted && <Check className="h-3 w-3" strokeWidth={2.5} />}
        </span>
        <span>{isMaterialCompleted ? 'Material visto' : 'Marcar como visto'}</span>
      </button>

      <button
        type="button"
        onClick={onToggleSchedule}
        title={
          isScheduleConfirmed
            ? 'Confirmado no checklist do Cronograma (clique para remover)'
            : 'Confirmar este foco também no checklist do Cronograma'
        }
        className={cn(
          'inline-flex items-center gap-1.5 rounded-xl border font-medium transition-colors cursor-pointer select-none',
          compact ? 'px-2.5 py-1.5 text-xs' : 'px-3 py-2 text-xs sm:text-sm',
          isScheduleConfirmed
            ? 'border-[var(--accent-border)] bg-[var(--accent-subtle)] text-[var(--primary-color)]'
            : isMaterialCompleted
              ? 'border-[var(--accent-border)] bg-transparent text-[var(--primary-color)] hover:bg-[var(--accent-subtle)]'
              : 'border-zinc-200 dark:border-zinc-800 bg-transparent text-zinc-600 dark:text-zinc-400 hover:border-zinc-300 dark:hover:border-zinc-700 hover:text-zinc-900 dark:hover:text-zinc-200'
        )}
      >
        {isScheduleConfirmed ? (
          <CalendarCheck2 className="h-3.5 w-3.5 shrink-0" strokeWidth={1.9} />
        ) : (
          <CalendarPlus className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
        )}
        <span>{isScheduleConfirmed ? 'No Cronograma' : 'Confirmar no Cronograma'}</span>
      </button>
    </div>
  );
};
