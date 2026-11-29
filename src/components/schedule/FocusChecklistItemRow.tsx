'use client';

import React, { memo } from 'react';
import {
  BookOpen,
  FileQuestion,
  Calendar,
  CalendarPlus,
  CheckCircle2,
  Circle,
  Flame
} from 'lucide-react';
import { EnrichedFocusWithIncidence } from '@/services/examIncidenceService';
import { FocusAccuracyMetric } from '@/utils/focusPerformanceCalculator';
import { UserFocusProgress, UserScheduleItem } from '@/types/studySchedule';
import { Tooltip } from '@/components/ui';

interface FocusChecklistItemRowProps {
  node: EnrichedFocusWithIncidence;
  progress?: UserFocusProgress;
  metric: FocusAccuracyMetric;
  scheduledItems?: UserScheduleItem[];
  onToggleStudied: (foco: EnrichedFocusWithIncidence, isStudied: boolean) => void;
  onOpenQuickSchedule: (foco: EnrichedFocusWithIncidence) => void;
  onNavigateToResumo: (especialidade: string, foco: string) => void;
  onNavigateToQuestoes: (especialidade: string, foco: string) => void;
}

const FocusChecklistItemRowComponent: React.FC<FocusChecklistItemRowProps> = ({
  node,
  progress,
  metric,
  scheduledItems = [],
  onToggleStudied,
  onOpenQuickSchedule,
  onNavigateToResumo,
  onNavigateToQuestoes
}) => {
  const isStudied = Boolean(progress?.isStudied);
  const reviewCount = progress?.reviewCount || 0;
  const hasScheduledEvents = scheduledItems.length > 0;

  return (
    <div
      className={`group px-2.5 py-2.5 flex flex-col gap-2 transition-colors rounded-lg ${isStudied
          ? 'bg-zinc-50/70 dark:bg-zinc-900/40'
          : 'hover:bg-zinc-50 dark:hover:bg-zinc-800/40'
        }`}
    >
      {/* Linha 1: Checkbox + Nome completo do Foco (sem espremer no celular nem na coluna) */}
      <div className="flex items-start gap-2.5 min-w-0">
        <button
          type="button"
          onClick={() => onToggleStudied(node, !isStudied)}
          className="mt-0.5 shrink-0 text-zinc-300 dark:text-zinc-600 hover:text-emerald-500 dark:hover:text-emerald-400 transition-colors cursor-pointer"
          title={isStudied ? 'Marcar como não estudado' : 'Marcar como estudado'}
          aria-label={isStudied ? 'Marcar como não estudado' : 'Marcar como estudado'}
        >
          {isStudied ? (
            <CheckCircle2 className="w-4.5 h-4.5 text-emerald-500 dark:text-emerald-400 fill-emerald-500/15" />
          ) : (
            <Circle className="w-4.5 h-4.5" />
          )}
        </button>

        <div className="min-w-0 flex-1">
          <span
            className={`text-xs font-semibold leading-snug break-words block transition-colors ${isStudied
                ? 'text-zinc-400 dark:text-zinc-500 line-through decoration-zinc-300 dark:decoration-zinc-700'
                : 'text-zinc-800 dark:text-zinc-100'
              }`}
            title={`${node.especialidade} › ${node.tema}: ${node.foco}`}
          >
            {node.foco}
          </span>
        </div>
      </div>

      {/* Linha 2: Badges de Incidência / Rendimento / Revisão + Ações Rápidas confortáveis ao toque */}
      <div className="flex items-center justify-between gap-2 pl-7">
        <div className="flex items-center flex-wrap gap-1.5 min-w-0">
          {/* Incidência */}
          <span
            className="inline-flex items-center gap-0.5 text-[10px] font-sans tabular-nums font-semibold px-1.5 py-0.5 rounded-md bg-zinc-100 dark:bg-[#18181b] text-zinc-600 dark:text-zinc-300 shrink-0"
            title={`Incidência ${node.incidence.label} (nível ${node.incidence.fireCount}/4)`}
          >
            <Flame className="w-3 h-3 text-amber-500" strokeWidth={1.75} />
            {node.incidence.fireCount}
          </span>

          {/* Rendimento real de questões */}
          <span
            className={`text-[10px] font-sans tabular-nums font-semibold px-1.5 py-0.5 rounded-md shrink-0 ${metric.badgeColorClass}`}
            title={`Rendimento real: ${metric.correct}/${metric.answered} (${metric.accuracyRate}%)`}
          >
            {metric.answered === 0 ? '--' : `${metric.accuracyRate}%`}
          </span>

          {/* Revisões */}
          {reviewCount > 0 && (
            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-[var(--accent-subtle)] text-[var(--primary-color)] tabular-nums shrink-0">
              R{reviewCount}
            </span>
          )}

          {/* Indicador de agendado */}
          {hasScheduledEvents && (
            <span
              className="inline-flex items-center text-[var(--primary-color)] shrink-0"
              title="Agendado no Calendário"
            >
              <Calendar className="w-3.5 h-3.5" strokeWidth={1.75} />
            </span>
          )}
        </div>

        {/* Ações Rápidas */}
        <div className="flex items-center gap-1 shrink-0">
          <Tooltip content="Agendar no Calendário" position="top">
            <button
              type="button"
              onClick={() => onOpenQuickSchedule(node)}
              className="p-1.5 rounded-lg text-[var(--primary-color)] hover:bg-[var(--accent-subtle)] transition-colors cursor-pointer"
              aria-label="Agendar no Calendário"
            >
              <CalendarPlus className="w-3.5 h-3.5" strokeWidth={1.75} />
            </button>
          </Tooltip>

          <Tooltip content="Ler Resumo Oficial" position="top">
            <button
              type="button"
              onClick={() => onNavigateToResumo(node.especialidade, node.foco)}
              className="p-1.5 rounded-lg text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
              aria-label="Ler Resumo"
            >
              <BookOpen className="w-3.5 h-3.5" strokeWidth={1.75} />
            </button>
          </Tooltip>

          <Tooltip content="Resolver Questões deste Foco" position="top">
            <button
              type="button"
              onClick={() => onNavigateToQuestoes(node.especialidade, node.foco)}
              className="p-1.5 rounded-lg text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
              aria-label="Resolver Questões"
            >
              <FileQuestion className="w-3.5 h-3.5" strokeWidth={1.75} />
            </button>
          </Tooltip>
        </div>
      </div>
    </div>
  );
};

export const FocusChecklistItemRow = memo(FocusChecklistItemRowComponent, (prev, next) => {
  return (
    prev.node.focusKey === next.node.focusKey &&
    prev.progress?.isStudied === next.progress?.isStudied &&
    prev.progress?.reviewCount === next.progress?.reviewCount &&
    prev.metric.answered === next.metric.answered &&
    prev.metric.accuracyRate === next.metric.accuracyRate &&
    (prev.scheduledItems?.length || 0) === (next.scheduledItems?.length || 0)
  );
});
