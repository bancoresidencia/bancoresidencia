'use client';

import React from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  CalendarCheck2,
  Check,
  ListTree,
  PanelRightClose,
  PanelRightOpen
} from 'lucide-react';
import { cn } from '@/components/ui/cn';
import { MaterialModeSwitch } from './MaterialModeSwitch';
import type { MaterialVersionMode } from '@/types/materials';

interface MaterialTopBarProps {
  especialidade: string;
  tema: string;
  mode: MaterialVersionMode;
  hasSummary: boolean;
  hasBook: boolean;
  onChangeMode: (mode: MaterialVersionMode) => void;
  isMaterialCompleted: boolean;
  isScheduleConfirmed: boolean;
  onToggleMaterial: () => void;
  onToggleSchedule: () => void;
  isTocOpen: boolean;
  onToggleToc: () => void;
  tocCount: number;
  leftSlot?: React.ReactNode;
  rightExtraSlot?: React.ReactNode;
}

export const MaterialTopBar: React.FC<MaterialTopBarProps> = ({
  especialidade,
  tema,
  mode,
  hasSummary,
  hasBook,
  onChangeMode,
  isMaterialCompleted,
  isScheduleConfirmed,
  onToggleMaterial,
  onToggleSchedule,
  isTocOpen,
  onToggleToc,
  tocCount,
  leftSlot,
  rightExtraSlot
}) => {
  return (
    <div className="sticky top-0 z-20 -mx-3 sm:-mx-6 px-3 sm:px-6 py-2.5 bg-[var(--bg-page,#f8fafc)]/92 dark:bg-[#09090b]/92 backdrop-blur-md border-b border-zinc-200/80 dark:border-zinc-800/80">
      <div className="flex flex-wrap items-center justify-between gap-2.5 lg:grid lg:grid-cols-[1fr_auto_1fr] lg:items-center max-w-7xl mx-auto">
        {/* Esquerda: Voltar + Breadcrumb */}
        <div className="flex items-center gap-2 min-w-0 lg:justify-self-start">
          <Link
            href="/materiais"
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-[var(--bg-card,#ffffff)] dark:bg-[#121215] px-2.5 py-1.5 text-xs sm:text-sm font-medium text-zinc-700 dark:text-zinc-200 hover:border-[var(--primary-color)] hover:text-[var(--primary-color)] transition-colors shrink-0"
          >
            <ArrowLeft className="h-4 w-4" strokeWidth={1.75} />
            <span className="hidden sm:inline">Materiais</span>
          </Link>

          <div className="hidden sm:flex items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400 min-w-0 truncate">
            <Link
              href={`/materiais?especialidade=${encodeURIComponent(especialidade)}`}
              className="truncate rounded-lg px-2 py-1 font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800/80 hover:text-[var(--primary-color)] transition-colors"
              title={`Ver todos os materiais de ${especialidade}`}
            >
              {especialidade}
            </Link>
            <span aria-hidden="true">/</span>
            <span className="truncate text-zinc-700 dark:text-zinc-300 font-medium">{tema}</span>
          </div>

          {leftSlot}
        </div>

        {/* Centro: Alternador Resumo | Livro */}
        <div className="order-3 sm:order-2 w-full sm:w-auto flex justify-center lg:justify-self-center">
          <MaterialModeSwitch
            mode={mode}
            hasSummary={hasSummary}
            hasBook={hasBook}
            onChange={onChangeMode}
          />
        </div>

        {/* Direita: Checklist rápido + Sumário */}
        <div className="order-2 sm:order-3 flex items-center justify-end gap-1.5 shrink-0 lg:justify-self-end">
          {rightExtraSlot}

          <button
            type="button"
            onClick={onToggleMaterial}
            title={isMaterialCompleted ? 'Material marcado como visto' : 'Marcar material como visto'}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer',
              isMaterialCompleted
                ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                : 'border-zinc-200 dark:border-zinc-800 bg-[var(--bg-card,#ffffff)] dark:bg-[#121215] text-zinc-700 dark:text-zinc-300 hover:border-zinc-300 dark:hover:border-zinc-700'
            )}
          >
            <Check className="h-3.5 w-3.5" strokeWidth={2.2} />
            <span className="hidden lg:inline">
              {isMaterialCompleted ? 'Visto' : 'Marcar visto'}
            </span>
          </button>

          <button
            type="button"
            onClick={onToggleSchedule}
            title={
              isScheduleConfirmed
                ? 'Confirmado no Cronograma (clique para remover)'
                : 'Confirmar também no checklist do Cronograma'
            }
            className={cn(
              'hidden sm:inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer',
              isScheduleConfirmed
                ? 'border-[var(--accent-border)] bg-[var(--accent-subtle)] text-[var(--primary-color)]'
                : 'border-zinc-200 dark:border-zinc-800 bg-[var(--bg-card,#ffffff)] dark:bg-[#121215] text-zinc-600 dark:text-zinc-400 hover:border-zinc-300 dark:hover:border-zinc-700'
            )}
          >
            <CalendarCheck2 className="h-3.5 w-3.5" strokeWidth={1.8} />
            <span className="hidden xl:inline">
              {isScheduleConfirmed ? 'No Cronograma' : 'Cronograma'}
            </span>
          </button>

          <button
            type="button"
            onClick={onToggleToc}
            aria-expanded={isTocOpen}
            aria-label={isTocOpen ? 'Ocultar sumário' : 'Abrir sumário'}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer',
              isTocOpen
                ? 'border-[var(--accent-border)] bg-[var(--accent-subtle)] text-[var(--primary-color)]'
                : 'border-zinc-200 dark:border-zinc-800 bg-[var(--bg-card,#ffffff)] dark:bg-[#121215] text-zinc-700 dark:text-zinc-200 hover:border-[var(--primary-color)]'
            )}
          >
            <span className="lg:hidden">
              <ListTree className="h-4 w-4" strokeWidth={1.75} />
            </span>
            <span className="hidden lg:inline-flex">
              {isTocOpen ? (
                <PanelRightClose className="h-4 w-4" strokeWidth={1.75} />
              ) : (
                <PanelRightOpen className="h-4 w-4" strokeWidth={1.75} />
              )}
            </span>
            <span>Sumário</span>
            {tocCount > 0 && (
              <span className="tabular-nums text-[11px] opacity-80">({tocCount})</span>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
