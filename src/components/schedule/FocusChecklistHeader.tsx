'use client';

import React from 'react';
import {
  Search,
  ChevronsDown,
  ChevronsUp,
  Flame,
  ListChecks,
  BookMarked
} from 'lucide-react';
import { ChecklistMode, TargetInstitutionOption } from '@/types/studySchedule';
import { ChecklistProgressDonut } from './ChecklistProgressDonut';

interface FocusChecklistHeaderProps {
  checklistMode: ChecklistMode;
  onChecklistModeChange: (mode: ChecklistMode) => void;
  currentInstitution: string;
  onInstitutionChange: (inst: string) => void;
  availableInstitutions: TargetInstitutionOption[];
  searchQuery: string;
  onSearchChange: (q: string) => void;
  statusFilter: 'all' | 'pending' | 'studied' | 'with_revision';
  onStatusFilterChange: (st: 'all' | 'pending' | 'studied' | 'with_revision') => void;
  incidenceFilter: 'all' | 'extreme_only' | 'high_plus';
  onIncidenceFilterChange: (inc: 'all' | 'extreme_only' | 'high_plus') => void;
  stats: { total: number; studied: number; percent: number };
  onExpandAll?: () => void;
  onCollapseAll?: () => void;
  areAllExpanded?: boolean;
  hideModeSwitch?: boolean;
  hideStats?: boolean;
}

export const FocusChecklistHeader: React.FC<FocusChecklistHeaderProps> = ({
  checklistMode,
  onChecklistModeChange,
  currentInstitution,
  onInstitutionChange,
  availableInstitutions,
  searchQuery,
  onSearchChange,
  statusFilter,
  onStatusFilterChange,
  incidenceFilter,
  onIncidenceFilterChange,
  stats,
  onExpandAll,
  onCollapseAll,
  areAllExpanded,
  hideModeSwitch = false,
  hideStats = false
}) => {
  return (
    <div className="p-3.5 sm:p-4 border-b border-[var(--card-border,#e4e4e7)] dark:border-zinc-800 space-y-3 shrink-0 bg-white dark:bg-[#121215]">
      {/* 1. Faixa Superior: Modo (Site vs Personalizado) + Indicador Circular + Controles */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2.5 min-w-0">
          {!hideModeSwitch && (
            <div className="inline-flex items-center bg-zinc-100 dark:bg-[#18181b] p-0.5 rounded-xl border border-zinc-200/70 dark:border-zinc-800">
              <button
                type="button"
                onClick={() => onChecklistModeChange('official')}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                  checklistMode === 'official'
                    ? 'bg-white dark:bg-[#121215] text-[var(--primary-color)] shadow-2xs'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                }`}
              >
                <BookMarked className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span>Checklist do Site</span>
              </button>
              <button
                type="button"
                onClick={() => onChecklistModeChange('custom')}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                  checklistMode === 'custom'
                    ? 'bg-white dark:bg-[#121215] text-[var(--primary-color)] shadow-2xs'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                }`}
              >
                <ListChecks className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span>Personalizado</span>
              </button>
            </div>
          )}

          {!hideStats && (
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-zinc-50 dark:bg-[#18181b] border border-zinc-200/80 dark:border-zinc-800 shrink-0">
              <ChecklistProgressDonut
                size="sm"
                percent={stats.percent}
                completed={stats.studied}
                total={stats.total}
                colorHex="var(--primary-color)"
                showLabel={false}
                className="!w-5 !h-5"
              />
              <span className="text-xs font-semibold tabular-nums text-zinc-800 dark:text-zinc-200">
                {stats.studied}/{stats.total}
              </span>
              <span className="text-[11px] font-bold tabular-nums text-[var(--primary-color)]">
                {stats.percent}%
              </span>
            </div>
          )}
        </div>

        {/* Controles à direita (somente no Checklist Oficial) */}
        {checklistMode === 'official' && (
          <div className="flex flex-wrap items-center gap-2 min-w-0 max-w-full">
            {(onExpandAll || onCollapseAll) && (
              <button
                type="button"
                onClick={areAllExpanded ? onCollapseAll : onExpandAll}
                className="px-2.5 py-1.5 text-xs font-semibold flex items-center gap-1.5 text-zinc-600 dark:text-zinc-300 bg-zinc-100 dark:bg-[#18181b] hover:bg-zinc-200/80 dark:hover:bg-zinc-800 rounded-lg transition-colors cursor-pointer"
                title={areAllExpanded ? 'Recolher todos os temas' : 'Expandir todos os temas'}
                aria-label={areAllExpanded ? 'Recolher todos' : 'Expandir todos'}
              >
                {areAllExpanded ? (
                  <>
                    <ChevronsUp className="w-3.5 h-3.5" strokeWidth={1.75} />
                    <span>Recolher</span>
                  </>
                ) : (
                  <>
                    <ChevronsDown className="w-3.5 h-3.5" strokeWidth={1.75} />
                    <span>Expandir</span>
                  </>
                )}
              </button>
            )}

            <select
              value={currentInstitution}
              onChange={(e) => onInstitutionChange(e.target.value)}
              className="py-1.5 pl-2.5 pr-7 text-xs font-semibold rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#18181b] text-zinc-800 dark:text-zinc-200 cursor-pointer focus:outline-hidden"
              aria-label="Selecionar instituição de prova"
            >
              {availableInstitutions.slice(0, 30).map((inst) => (
                <option key={inst.key} value={inst.sigla}>
                  {inst.sigla}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* 2. Busca + Filtros de Status e Alta Incidência (modo oficial) */}
      {checklistMode === 'official' && (
        <div className="flex flex-col sm:flex-row sm:items-center gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              id="checklist-official-search"
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              aria-label="Buscar foco, tema ou especialidade"
              placeholder="Buscar foco, tema ou especialidade..."
              className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#18181b] text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-hidden focus:ring-1 focus:ring-[var(--primary-color)]"
            />
          </div>

          {/* Filtros de Status + Alta Incidência */}
          <div className="flex flex-wrap items-center gap-1.5 min-w-0 max-w-full">
            {(['all', 'pending', 'studied', 'with_revision'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => onStatusFilterChange(st)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                  statusFilter === st
                    ? 'bg-[var(--primary-color)] text-[var(--primary-contrast)]'
                    : 'bg-zinc-100 dark:bg-[#18181b] text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200/80 dark:hover:bg-zinc-800'
                }`}
              >
                {st === 'all' && 'Todos'}
                {st === 'pending' && 'Pendentes'}
                {st === 'studied' && 'Estudados'}
                {st === 'with_revision' && 'Com Revisão'}
              </button>
            ))}

            <button
              type="button"
              onClick={() =>
                onIncidenceFilterChange(incidenceFilter === 'extreme_only' ? 'all' : 'extreme_only')
              }
              className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap flex items-center gap-1 transition-all cursor-pointer ${
                incidenceFilter === 'extreme_only'
                  ? 'bg-red-500/15 text-red-600 dark:text-red-400'
                  : 'bg-zinc-100 dark:bg-[#18181b] text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200/80 dark:hover:bg-zinc-800'
              }`}
            >
              <Flame className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>Alta Incidência</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
