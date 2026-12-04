'use client';

import React, { useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Maximize2
} from 'lucide-react';
import {
  ChecklistMode,
  CustomChecklistItem,
  ScheduleItemType,
  UserCustomChecklist,
  UserFocusProgress,
  UserScheduleItem
} from '@/types/studySchedule';
import { EnrichedFocusWithIncidence } from '@/services/examIncidenceService';
import { FocusChecklistDrawer } from './FocusChecklistDrawer';
import { ChecklistProgressDonut } from './ChecklistProgressDonut';

interface CollapsibleChecklistPanelProps {
  currentInstitution: string;
  onInstitutionChange: (inst: string) => void;
  enrichedFoci: EnrichedFocusWithIncidence[];
  focusProgressMap: Record<string, UserFocusProgress>;
  scheduledItems: UserScheduleItem[];
  checklistMode: ChecklistMode;
  onChecklistModeChange: (mode: ChecklistMode) => void;
  customChecklists: UserCustomChecklist[];
  activeCustomChecklistId: string | null;
  onSelectCustomChecklist: (id: string) => void;
  onCreateCustomChecklist: (title: string) => Promise<void>;
  onDeleteCustomChecklist: (id: string) => Promise<void>;
  onUpdateCustomChecklistItems: (checklistId: string, items: CustomChecklistItem[]) => Promise<void>;
  onToggleStudied: (node: EnrichedFocusWithIncidence, isStudied: boolean) => Promise<void>;
  onScheduleFocus: (params: {
    focoNode: EnrichedFocusWithIncidence;
    date: string;
    itemType: ScheduleItemType;
    notes?: string;
    autoScheduleRevisions: boolean;
    intervals: number[];
  }) => Promise<void>;
  onNavigateToResumo: (especialidade: string, foco: string) => void;
  onNavigateToQuestoes: (especialidade: string, foco: string) => void;
  onOpenFullChecklist: () => void;
  summaryStats: { studied: number; total: number; percent: number };
}

export const CollapsibleChecklistPanel: React.FC<CollapsibleChecklistPanelProps> = ({
  currentInstitution,
  onInstitutionChange,
  enrichedFoci,
  focusProgressMap,
  scheduledItems,
  checklistMode,
  onChecklistModeChange,
  customChecklists,
  activeCustomChecklistId,
  onSelectCustomChecklist,
  onCreateCustomChecklist,
  onDeleteCustomChecklist,
  onUpdateCustomChecklistItems,
  onToggleStudied,
  onScheduleFocus,
  onNavigateToResumo,
  onNavigateToQuestoes,
  onOpenFullChecklist,
  summaryStats
}) => {
  // Começa recolhido na aba Calendário para manter o calendário em destaque acima da dobra
  const [isExpanded, setIsExpanded] = useState<boolean>(false);

  const activeCustom =
    customChecklists.find((c) => c.id === activeCustomChecklistId) || customChecklists[0];
  const panelTitle =
    checklistMode === 'custom'
      ? `Checklist Personalizado${activeCustom ? ` • ${activeCustom.title}` : ''}`
      : 'Checklist de Conteúdos';

  return (
    <div className="bg-white dark:bg-[#121215] border border-[var(--card-border,#e4e4e7)] dark:border-zinc-800 rounded-2xl shadow-xs overflow-hidden transition-all duration-200">
      {/* Barra de Título, Círculo de Progresso e Controles de Expansão */}
      <div className="px-4 py-3 sm:px-5 flex flex-wrap items-center justify-between gap-3 bg-zinc-50/60 dark:bg-[#18181b]/60">
        <button
          type="button"
          onClick={() => setIsExpanded((prev) => !prev)}
          className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
          aria-expanded={isExpanded}
        >
          <div className="w-7 h-7 rounded-lg bg-[var(--accent-subtle)] text-[var(--primary-color)] border border-[var(--accent-border)] flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-4 h-4" strokeWidth={1.75} />
          </div>

          <div className="flex flex-wrap items-center gap-2.5 min-w-0 flex-1">
            <h2 className="text-xs sm:text-sm font-bold text-zinc-900 dark:text-zinc-100 truncate">
              {panelTitle}
            </h2>

            {/* Indicador circular limpo com estudados/total e porcentagem */}
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-white dark:bg-[#121215] border border-zinc-200/80 dark:border-zinc-800 shrink-0">
              <ChecklistProgressDonut
                size="sm"
                percent={summaryStats.percent}
                completed={summaryStats.studied}
                total={summaryStats.total}
                colorHex="var(--primary-color)"
                showLabel={false}
                className="!w-5 !h-5"
              />
              <span className="text-xs font-semibold tabular-nums text-zinc-800 dark:text-zinc-200">
                {summaryStats.studied}/{summaryStats.total}
              </span>
              <span className="text-[11px] font-bold tabular-nums text-[var(--primary-color)]">
                {summaryStats.percent}%
              </span>
            </div>
          </div>
        </button>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onOpenFullChecklist}
            className="px-2.5 py-1.5 text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-100 rounded-lg hover:bg-zinc-200/60 dark:hover:bg-zinc-800 transition-colors flex items-center gap-1.5 text-xs font-semibold cursor-pointer"
            title="Abrir Checklist em tela cheia"
          >
            <Maximize2 className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span className="hidden sm:inline">Tela cheia</span>
          </button>

          <button
            type="button"
            onClick={() => setIsExpanded((prev) => !prev)}
            className="px-2.5 py-1.5 text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-100 rounded-lg hover:bg-zinc-200/60 dark:hover:bg-zinc-800 transition-colors flex items-center gap-1 text-xs font-semibold cursor-pointer"
            aria-label={isExpanded ? 'Ocultar checklist' : 'Expandir checklist'}
          >
            <span>{isExpanded ? 'Ocultar' : 'Expandir'}</span>
            {isExpanded ? (
              <ChevronUp className="w-4 h-4" strokeWidth={1.75} />
            ) : (
              <ChevronDown className="w-4 h-4" strokeWidth={1.75} />
            )}
          </button>
        </div>
      </div>

      {/* Conteúdo Expansível do Checklist */}
      {isExpanded && (
        <div className="border-t border-zinc-200/80 dark:border-zinc-800 animate-in fade-in duration-150">
          <FocusChecklistDrawer
            currentInstitution={currentInstitution}
            onInstitutionChange={onInstitutionChange}
            enrichedFoci={enrichedFoci}
            stats={summaryStats}
            focusProgressMap={focusProgressMap}
            scheduledItems={scheduledItems}
            checklistMode={checklistMode}
            onChecklistModeChange={onChecklistModeChange}
            customChecklists={customChecklists}
            activeCustomChecklistId={activeCustomChecklistId}
            onSelectCustomChecklist={onSelectCustomChecklist}
            onCreateCustomChecklist={onCreateCustomChecklist}
            onDeleteCustomChecklist={onDeleteCustomChecklist}
            onUpdateCustomChecklistItems={onUpdateCustomChecklistItems}
            onToggleStudied={onToggleStudied}
            onScheduleFocus={onScheduleFocus}
            onNavigateToResumo={onNavigateToResumo}
            onNavigateToQuestoes={onNavigateToQuestoes}
            compact={true}
            hideStatsInHeader={true}
          />
        </div>
      )}
    </div>
  );
};
