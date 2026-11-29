'use client';

import React, { useState, useMemo } from 'react';
import dynamic from 'next/dynamic';
import { useStudentData } from '@/context/StudentDataContext';
import {
  getAvailableTargetInstitutions,
  EnrichedFocusWithIncidence
} from '@/services/examIncidenceService';
import { calculateFociPerformanceMap } from '@/utils/focusPerformanceCalculator';
import {
  ChecklistMode,
  CustomChecklistItem,
  UserCustomChecklist,
  UserFocusProgress,
  UserScheduleItem,
  ScheduleItemType
} from '@/types/studySchedule';
import {
  buildChecklistHierarchy,
  filterChecklistHierarchy
} from '@/utils/checklistHierarchyBuilder';
import { FocusChecklistHeader } from './FocusChecklistHeader';
import { SpecialtyChecklistSection } from './SpecialtyChecklistSection';
import { CustomChecklistView } from './CustomChecklistView';

const QuickScheduleModal = dynamic(
  () => import('./QuickScheduleModal').then((m) => m.QuickScheduleModal),
  { ssr: false }
);

interface FocusChecklistDrawerProps {
  currentInstitution: string;
  onInstitutionChange: (inst: string) => void;
  enrichedFoci: EnrichedFocusWithIncidence[];
  stats: { total: number; studied: number; percent: number };
  focusProgressMap: Record<string, UserFocusProgress>;
  scheduledItems?: UserScheduleItem[];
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
  compact?: boolean;
  hideStatsInHeader?: boolean;
}

export const FocusChecklistDrawer: React.FC<FocusChecklistDrawerProps> = ({
  currentInstitution,
  onInstitutionChange,
  enrichedFoci,
  stats,
  focusProgressMap,
  scheduledItems = [],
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
  compact = false,
  hideStatsInHeader = false
}) => {
  const { userAnswers } = useStudentData();

  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'studied' | 'with_revision'>('all');
  const [incidenceFilter, setIncidenceFilter] = useState<'all' | 'extreme_only' | 'high_plus'>('all');
  const [quickScheduleFocus, setQuickScheduleFocus] = useState<EnrichedFocusWithIncidence | null>(null);

  // Inicia com as especialidades recolhidas (apenas cards das especialidades visíveis em colunas)
  const [expandedSpecialties, setExpandedSpecialties] = useState<Set<string>>(() => new Set());
  const [expandedTemas, setExpandedTemas] = useState<Set<string>>(() => new Set());

  const availableInstitutions = useMemo(() => getAvailableTargetInstitutions(), []);
  const performanceMap = useMemo(() => calculateFociPerformanceMap(userAnswers), [userAnswers]);

  const scheduledItemsByFocus = useMemo(() => {
    const map: Record<string, UserScheduleItem[]> = {};
    for (const item of scheduledItems) {
      const key = item.foco.toLowerCase();
      if (!map[key]) map[key] = [];
      map[key].push(item);
    }
    return map;
  }, [scheduledItems]);

  const fullHierarchy = useMemo(
    () => buildChecklistHierarchy(enrichedFoci, focusProgressMap),
    [enrichedFoci, focusProgressMap]
  );

  const { tree: filteredHierarchy, autoExpandedKeys } = useMemo(() => {
    return filterChecklistHierarchy(
      fullHierarchy,
      {
        searchQuery,
        selectedSpecialty: 'all',
        statusFilter,
        incidenceFilter
      },
      focusProgressMap
    );
  }, [fullHierarchy, searchQuery, statusFilter, incidenceFilter, focusProgressMap]);

  // Auto-expande apenas quando o aluno digita uma busca; filtros de status/incidência mantêm o controle manual
  const hasSearchQuery = Boolean(searchQuery.trim());

  const effectiveExpandedSpecialties = useMemo(() => {
    if (hasSearchQuery && autoExpandedKeys.specialties.size > 0) {
      const merged = new Set(expandedSpecialties);
      autoExpandedKeys.specialties.forEach((k) => merged.add(k));
      return merged;
    }
    return expandedSpecialties;
  }, [expandedSpecialties, autoExpandedKeys.specialties, hasSearchQuery]);

  const effectiveExpandedTemas = useMemo(() => {
    if (hasSearchQuery && autoExpandedKeys.temas.size > 0) {
      const merged = new Set(expandedTemas);
      autoExpandedKeys.temas.forEach((k) => merged.add(k));
      return merged;
    }
    return expandedTemas;
  }, [expandedTemas, autoExpandedKeys.temas, hasSearchQuery]);

  const handleToggleSpecialty = (esp: string) => {
    setExpandedSpecialties((prev) => {
      const next = new Set(prev);
      if (next.has(esp)) next.delete(esp);
      else next.add(esp);
      return next;
    });
  };

  const handleToggleTema = (temaKey: string) => {
    setExpandedTemas((prev) => {
      const next = new Set(prev);
      if (next.has(temaKey)) next.delete(temaKey);
      else next.add(temaKey);
      return next;
    });
  };

  const handleExpandAll = () => {
    const allEsp = new Set<string>();
    const allTemas = new Set<string>();
    for (const esp of filteredHierarchy) {
      allEsp.add(esp.especialidade);
      for (const t of esp.temas) {
        allTemas.add(`${esp.especialidade}::${t.tema}`);
      }
    }
    setExpandedSpecialties(allEsp);
    setExpandedTemas(allTemas);
  };

  const handleCollapseAll = () => {
    setExpandedSpecialties(new Set());
    setExpandedTemas(new Set());
  };

  const areAllExpanded = useMemo(() => {
    if (filteredHierarchy.length === 0) return false;
    for (const esp of filteredHierarchy) {
      if (!expandedSpecialties.has(esp.especialidade)) return false;
    }
    return true;
  }, [filteredHierarchy, expandedSpecialties]);

  const handleConfirmQuickSchedule = async (params: {
    date: string;
    itemType: ScheduleItemType;
    notes?: string;
    autoScheduleRevisions: boolean;
    intervals: number[];
  }) => {
    if (!quickScheduleFocus) return;
    await onScheduleFocus({
      focoNode: quickScheduleFocus,
      ...params
    });
    setQuickScheduleFocus(null);
  };

  return (
    <div className="flex flex-col bg-white dark:bg-[#121215] overflow-hidden rounded-2xl border border-[var(--card-border,#e4e4e7)] dark:border-zinc-800 shadow-xs">
      {/* 1. Cabeçalho Responsivo do Checklist */}
      <FocusChecklistHeader
        checklistMode={checklistMode}
        onChecklistModeChange={onChecklistModeChange}
        currentInstitution={currentInstitution}
        onInstitutionChange={onInstitutionChange}
        availableInstitutions={availableInstitutions}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        statusFilter={statusFilter}
        onStatusFilterChange={setStatusFilter}
        incidenceFilter={incidenceFilter}
        onIncidenceFilterChange={setIncidenceFilter}
        stats={stats}
        onExpandAll={handleExpandAll}
        onCollapseAll={handleCollapseAll}
        areAllExpanded={areAllExpanded}
        hideStats={hideStatsInHeader}
      />

      {/* 2. Conteúdo Principal: Colunas por Especialidade (Oficial ou Personalizado) */}
      <div
        className={`p-3 sm:p-4 bg-zinc-50/50 dark:bg-[#09090b]/40 ${
          compact ? 'max-h-[480px] overflow-y-auto' : ''
        }`}
      >
        {checklistMode === 'custom' ? (
          <CustomChecklistView
            checklists={customChecklists}
            activeChecklistId={activeCustomChecklistId}
            onSelectChecklist={onSelectCustomChecklist}
            onCreateChecklist={onCreateCustomChecklist}
            onDeleteChecklist={onDeleteCustomChecklist}
            onUpdateChecklistItems={onUpdateCustomChecklistItems}
            enrichedFoci={enrichedFoci}
            focusProgressMap={focusProgressMap}
            performanceMap={performanceMap}
            onToggleCatalogStudied={onToggleStudied}
            onOpenQuickSchedule={(f) => setQuickScheduleFocus(f)}
            onNavigateToResumo={onNavigateToResumo}
            onNavigateToQuestoes={onNavigateToQuestoes}
          />
        ) : filteredHierarchy.length === 0 ? (
          <div className="py-12 text-center text-zinc-400 dark:text-zinc-500 space-y-1.5">
            <p className="text-xs font-semibold">Nenhum conteúdo encontrado com os filtros atuais.</p>
            <p className="text-[11px]">Tente limpar a pesquisa ou selecionar &quot;Todas Áreas&quot;.</p>
          </div>
        ) : (
          <div
            className={
              filteredHierarchy.length === 1
                ? 'grid grid-cols-1 gap-3 items-start'
                : 'grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 items-start'
            }
          >
            {filteredHierarchy.map((specialtyGroup) => {
              const isEspExpanded = effectiveExpandedSpecialties.has(
                specialtyGroup.especialidade
              );

              return (
                <SpecialtyChecklistSection
                  key={specialtyGroup.especialidade}
                  specialtyGroup={specialtyGroup}
                  isExpanded={isEspExpanded}
                  onToggleExpand={() => handleToggleSpecialty(specialtyGroup.especialidade)}
                  expandedTemaKeys={effectiveExpandedTemas}
                  onToggleTema={handleToggleTema}
                  focusProgressMap={focusProgressMap}
                  performanceMap={performanceMap}
                  scheduledItemsByFocus={scheduledItemsByFocus}
                  onToggleStudied={onToggleStudied}
                  onOpenQuickSchedule={(f) => setQuickScheduleFocus(f)}
                  onNavigateToResumo={onNavigateToResumo}
                  onNavigateToQuestoes={onNavigateToQuestoes}
                />
              );
            })}
          </div>
        )}
      </div>

      {/* 3. Modal de Agendamento Rápido no Calendário (carregado sob demanda) */}
      {quickScheduleFocus && (
        <QuickScheduleModal
          isOpen={Boolean(quickScheduleFocus)}
          focoNode={quickScheduleFocus}
          onClose={() => setQuickScheduleFocus(null)}
          onConfirmSchedule={handleConfirmQuickSchedule}
        />
      )}
    </div>
  );
};
