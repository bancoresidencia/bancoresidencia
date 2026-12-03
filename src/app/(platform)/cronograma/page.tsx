'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import { CalendarRange, Calendar as CalendarIcon, ListChecks } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import {
  UserStudySchedule,
  UserScheduleItem,
  UserFocusProgress,
  ScheduleDistributionStrategy,
  ScheduleItemType,
  ChecklistMode,
  CustomChecklistItem,
  UserCustomChecklist
} from '@/types/studySchedule';
import {
  loadUserSchedule,
  saveUserSchedule,
  saveScheduleItemsBatch,
  moveScheduleItem,
  toggleScheduleItemCompletion,
  deleteScheduleItem,
  upsertFocusProgress
} from '@/services/studyScheduleService';
import {
  loadCustomChecklistsState,
  readLocalCustomChecklists,
  saveCustomChecklist,
  deleteCustomChecklist,
  saveChecklistPreference
} from '@/services/customChecklistService';
import { generateStudyScheduleItems } from '@/utils/scheduleDistributionEngine';
import {
  EnrichedFocusWithIncidence,
  getEnrichedFociForInstitution
} from '@/services/examIncidenceService';
import {
  buildScheduledItemsWithRevisions,
  computeChecklistStats,
  getLocalDateString
} from '@/utils/scheduleHelpers';
import { StudyScheduleCalendar } from '@/components/schedule/StudyScheduleCalendar';
import { FocusChecklistDrawer } from '@/components/schedule/FocusChecklistDrawer';
import { CollapsibleChecklistPanel } from '@/components/schedule/CollapsibleChecklistPanel';
import { DeferredSkeleton, PageContainer, PageHeader } from '@/components/ui';
import { CronogramaSkeleton } from '@/components/layout/PlatformTabSkeletons';
import { buildFocusKey, readLocalScheduleCache } from '@/utils/studyScheduleStorage';

const AutoScheduleGeneratorModal = dynamic(
  () =>
    import('@/components/schedule/AutoScheduleGeneratorModal').then(
      (m) => m.AutoScheduleGeneratorModal
    ),
  { ssr: false }
);

const AddDayScheduleContentModal = dynamic(
  () =>
    import('@/components/schedule/AddDayScheduleContentModal').then(
      (m) => m.AddDayScheduleContentModal
    ),
  { ssr: false }
);

export default function CronogramaPage() {
  const router = useRouter();
  const { user } = useAuth();
  const userId = user?.id;

  const [isLoading, setIsLoading] = useState(true);
  const [schedule, setSchedule] = useState<UserStudySchedule | null>(null);
  const [items, setItems] = useState<UserScheduleItem[]>([]);
  const [focusProgressMap, setFocusProgressMap] = useState<Record<string, UserFocusProgress>>({});

  // Visão principal: alternância entre Calendário e Checklist (desktop e mobile)
  const [activeView, setActiveView] = useState<'calendar' | 'checklist'>('calendar');

  // Instituição selecionada para cálculo de incidência (elevada para manter painel e tela cheia sincronizados)
  const [currentInstitution, setCurrentInstitution] = useState<string>('ENARE');

  // Estado dos checklists personalizados e preferência de origem (site vs personalizado)
  const [checklistMode, setChecklistMode] = useState<ChecklistMode>('official');
  const [customChecklists, setCustomChecklists] = useState<UserCustomChecklist[]>([]);
  const [activeCustomChecklistId, setActiveCustomChecklistId] = useState<string | null>(null);

  // Modais
  const [isGeneratorOpen, setIsGeneratorOpen] = useState(false);
  const [quickAddDate, setQuickAddDate] = useState<string | null>(null);

  // Carregamento inicial assíncrono (sem setState síncrono no efeito)
  useEffect(() => {
    let cancelled = false;

    const hydrate = async () => {
      await Promise.resolve();
      if (cancelled) return;

      const local = readLocalScheduleCache(userId);
      const localCustom = readLocalCustomChecklists(userId);

      if (local.schedule || local.items.length > 0) {
        setSchedule(local.schedule);
        setItems(local.items);
        setFocusProgressMap(local.focusProgress);
        if (local.schedule?.targetExam) {
          setCurrentInstitution(local.schedule.targetExam);
        }
        setIsLoading(false);
      }

      setCustomChecklists(localCustom.checklists);
      setChecklistMode(localCustom.preference.checklistMode);
      setActiveCustomChecklistId(localCustom.preference.activeCustomChecklistId);

      try {
        const [data, customState] = await Promise.all([
          loadUserSchedule(userId),
          loadCustomChecklistsState(userId)
        ]);
        if (cancelled) return;
        setSchedule(data.schedule);
        setItems(data.items);
        setFocusProgressMap(data.focusProgress);
        if (data.schedule?.targetExam) {
          setCurrentInstitution(data.schedule.targetExam);
        }
        setCustomChecklists(customState.checklists);
        setChecklistMode(customState.preference.checklistMode);
        setActiveCustomChecklistId(customState.preference.activeCustomChecklistId);
      } catch (err) {
        console.error('[CronogramaPage] Falha ao carregar:', err);
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };

    void hydrate();
    return () => {
      cancelled = true;
    };
  }, [userId]);

  // Catálogo enriquecido calculado uma única vez (com cache em memória no serviço)
  const enrichedFoci = useMemo(
    () => getEnrichedFociForInstitution(currentInstitution),
    [currentInstitution]
  );

  const officialFocusKeys = useMemo(
    () => enrichedFoci.map((f) => f.focusKey),
    [enrichedFoci]
  );

  const activeCustomChecklist = useMemo(
    () =>
      customChecklists.find((c) => c.id === activeCustomChecklistId) ||
      customChecklists[0] ||
      null,
    [customChecklists, activeCustomChecklistId]
  );

  // Estatísticas únicas compartilhadas entre o painel recolhível e o checklist completo
  const summaryStats = useMemo(
    () =>
      computeChecklistStats({
        checklistMode,
        officialFocusKeys,
        activeCustomChecklist,
        focusProgressMap
      }),
    [checklistMode, officialFocusKeys, activeCustomChecklist, focusProgressMap]
  );

  // Atualização otimista do progresso de foco (elimina 5 queries por clique no checkbox)
  const handleToggleStudied = useCallback(
    async (node: EnrichedFocusWithIncidence, isStudied: boolean) => {
      const focusKey = buildFocusKey(node.especialidade, node.tema, node.foco);
      const now = new Date().toISOString();

      setFocusProgressMap((prev) => {
        const existing = prev[focusKey];
        return {
          ...prev,
          [focusKey]: {
            id: existing?.id || `fprog_${focusKey}`,
            userId: userId || 'guest',
            focusKey,
            especialidade: node.especialidade,
            tema: node.tema,
            foco: node.foco,
            isStudied,
            firstStudiedAt: isStudied ? existing?.firstStudiedAt || now : existing?.firstStudiedAt,
            reviewCount: existing?.reviewCount ?? 0,
            lastReviewedAt: existing?.lastReviewedAt,
            nextReviewDate: existing?.nextReviewDate,
            notes: existing?.notes,
            updatedAt: now
          }
        };
      });

      try {
        await upsertFocusProgress(
          {
            especialidade: node.especialidade,
            tema: node.tema,
            foco: node.foco,
            isStudied
          },
          userId
        );
      } catch (err) {
        console.error('[CronogramaPage] Falha ao alternar foco:', err);
      }
    },
    [userId]
  );

  // Handlers de Checklist Personalizado e Preferência
  const handleChecklistModeChange = useCallback(
    async (mode: ChecklistMode) => {
      setChecklistMode(mode);
      await saveChecklistPreference({ checklistMode: mode, activeCustomChecklistId }, userId);
    },
    [activeCustomChecklistId, userId]
  );

  const handleSelectCustomChecklist = useCallback(
    async (id: string) => {
      setActiveCustomChecklistId(id);
      await saveChecklistPreference({ checklistMode, activeCustomChecklistId: id }, userId);
    },
    [checklistMode, userId]
  );

  const handleCreateCustomChecklist = useCallback(
    async (title: string) => {
      const now = new Date().toISOString();
      const newChecklist: UserCustomChecklist = {
        id: `clist_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        userId: userId || 'guest',
        title,
        items: [],
        createdAt: now,
        updatedAt: now
      };
      const saved = await saveCustomChecklist(newChecklist, userId);
      setCustomChecklists((prev) => [saved, ...prev]);
      setActiveCustomChecklistId(saved.id);
      await saveChecklistPreference(
        { checklistMode: 'custom', activeCustomChecklistId: saved.id },
        userId
      );
    },
    [userId]
  );

  const handleDeleteCustomChecklist = useCallback(
    async (id: string) => {
      await deleteCustomChecklist(id, userId);
      setCustomChecklists((prev) => {
        const remaining = prev.filter((c) => c.id !== id);
        const nextActiveId =
          activeCustomChecklistId === id ? remaining[0]?.id || null : activeCustomChecklistId;
        setActiveCustomChecklistId(nextActiveId);
        void saveChecklistPreference(
          { checklistMode, activeCustomChecklistId: nextActiveId },
          userId
        );
        return remaining;
      });
    },
    [activeCustomChecklistId, checklistMode, userId]
  );

  const handleUpdateCustomChecklistItems = useCallback(
    async (checklistId: string, updatedItems: CustomChecklistItem[]) => {
      let updatedTarget: UserCustomChecklist | null = null;
      setCustomChecklists((prev) =>
        prev.map((c) => {
          if (c.id !== checklistId) return c;
          updatedTarget = {
            ...c,
            items: updatedItems,
            updatedAt: new Date().toISOString()
          };
          return updatedTarget;
        })
      );
      if (updatedTarget) {
        await saveCustomChecklist(updatedTarget, userId);
      }
    },
    [userId]
  );

  // Ações do Calendário (estabilizadas com useCallback para preservar React.memo)
  const handleMoveItem = useCallback(
    async (itemId: string, newDate: string) => {
      setItems((prev) =>
        prev.map((i) => (i.id === itemId ? { ...i, scheduledDate: newDate } : i))
      );
      await moveScheduleItem(itemId, newDate, undefined, userId);
    },
    [userId]
  );

  const handleToggleComplete = useCallback(
    async (itemId: string, completed: boolean) => {
      setItems((prev) =>
        prev.map((i) => (i.id === itemId ? { ...i, isCompleted: completed } : i))
      );
      await toggleScheduleItemCompletion(itemId, completed, userId);
    },
    [userId]
  );

  const handleDeleteItem = useCallback(
    async (itemId: string) => {
      setItems((prev) => prev.filter((i) => i.id !== itemId));
      await deleteScheduleItem(itemId, userId);
    },
    [userId]
  );

  const handleNavigateToResumo = useCallback(
    (especialidade: string, foco: string) => {
      router.push(
        `/materiais?especialidade=${encodeURIComponent(especialidade)}&foco=${encodeURIComponent(foco)}`
      );
    },
    [router]
  );

  const handleNavigateToQuestoes = useCallback(
    (especialidade: string, foco: string) => {
      const params = new URLSearchParams();
      params.set('especialidade', especialidade);
      params.set('foco', foco);
      params.set('mode', 'filtros');
      router.push(`/questoes?${params.toString()}`);
    },
    [router]
  );

  // Adição Manual / Agendamento Rápido (unificado e otimista)
  const handleScheduleFocus = useCallback(
    async (params: {
      focoNode: EnrichedFocusWithIncidence;
      date: string;
      itemType: ScheduleItemType;
      notes?: string;
      autoScheduleRevisions: boolean;
      intervals: number[];
    }) => {
      const itemsToAdd = buildScheduledItemsWithRevisions({
        scheduleId: schedule?.id || 'default_schedule',
        userId: userId || 'guest',
        especialidade: params.focoNode.especialidade,
        tema: params.focoNode.tema,
        foco: params.focoNode.foco,
        date: params.date,
        itemType: params.itemType,
        notes: params.notes,
        autoScheduleRevisions: params.autoScheduleRevisions,
        intervals: params.intervals
      });

      setItems((prev) => [...prev, ...itemsToAdd]);
      await saveScheduleItemsBatch(itemsToAdd, userId);
    },
    [schedule?.id, userId]
  );

  // Gerador Automático
  const handleAutoGenerate = useCallback(
    async (params: {
      targetInstitution: string;
      targetExamDate: string;
      startDate: string;
      strategy: ScheduleDistributionStrategy;
      weeklyStudyDays: number[];
      dailyFocusTarget: number;
      includeRevisions: boolean;
      maxFociLimit: number;
    }) => {
      const newScheduleId = schedule?.id || `sched_${Date.now()}`;
      const newSchedule: UserStudySchedule = {
        id: newScheduleId,
        userId: userId || 'guest',
        title: `Cronograma Oficial • ${params.targetInstitution}`,
        targetExam: params.targetInstitution,
        targetExamDate: params.targetExamDate,
        startDate: params.startDate,
        weeklyStudyDays: params.weeklyStudyDays,
        dailyFocusTarget: params.dailyFocusTarget,
        isActive: true,
        autoRevisionIntervals: params.includeRevisions ? [7, 30] : [],
        settings: {
          rhythm: params.strategy === 'proportional_classic' ? 'moderado' : 'intensivo'
        }
      };

      await saveUserSchedule(newSchedule, userId);
      setSchedule(newSchedule);
      setCurrentInstitution(params.targetInstitution);

      const generatedItems = generateStudyScheduleItems({
        scheduleId: newScheduleId,
        userId: userId || 'guest',
        targetInstitution: params.targetInstitution,
        startDate: params.startDate,
        targetExamDate: params.targetExamDate,
        strategy: params.strategy,
        weeklyStudyDays: params.weeklyStudyDays,
        dailyFocusTarget: params.dailyFocusTarget,
        includeRevisions: params.includeRevisions,
        revisionIntervals: [7, 30],
        maxFociLimit: params.maxFociLimit
      });

      await saveScheduleItemsBatch(generatedItems, userId);
      setItems((prev) => {
        const map = new Map(prev.map((i) => [i.id, i]));
        generatedItems.forEach((it) => map.set(it.id, it));
        return Array.from(map.values());
      });
    },
    [schedule?.id, userId]
  );

  const handleOpenAutoGenerator = useCallback(() => setIsGeneratorOpen(true), []);
  const handleOpenScheduleSubject = useCallback(() => setQuickAddDate(getLocalDateString()), []);
  const handleQuickAddAtDate = useCallback((dateStr: string) => setQuickAddDate(dateStr), []);
  const handleOpenFullChecklist = useCallback(() => setActiveView('checklist'), []);

  if (isLoading) {
    return (
      <PageContainer>
        <DeferredSkeleton delayMs={150}>
          <CronogramaSkeleton />
        </DeferredSkeleton>
      </PageContainer>
    );
  }

  return (
    <PageContainer className="animate-in fade-in duration-150">
      <PageHeader
        title="Cronograma"
        subtitle={
          schedule?.targetExam
            ? `Planejamento direcionado para ${schedule.targetExam}`
            : undefined
        }
        icon={<CalendarRange className="w-5 h-5" strokeWidth={1.75} />}
        actions={
          <div className="inline-flex items-center bg-zinc-100 dark:bg-[#18181b] p-1 rounded-xl border border-zinc-200/80 dark:border-zinc-800 w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setActiveView('calendar')}
              className={`flex-1 sm:flex-initial px-3.5 py-1.5 text-xs font-semibold rounded-lg flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                activeView === 'calendar'
                  ? 'bg-white dark:bg-[#121215] text-[var(--primary-color)] shadow-2xs font-bold'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
              }`}
            >
              <CalendarIcon className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>Calendário</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveView('checklist')}
              className={`flex-1 sm:flex-initial px-3.5 py-1.5 text-xs font-semibold rounded-lg flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                activeView === 'checklist'
                  ? 'bg-white dark:bg-[#121215] text-[var(--primary-color)] shadow-2xs font-bold'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
              }`}
            >
              <ListChecks className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>Checklist</span>
            </button>
          </div>
        }
      />

      {activeView === 'calendar' ? (
        <>
          {/* 1. Painel Recolhível de Checklist */}
          <CollapsibleChecklistPanel
            currentInstitution={currentInstitution}
            onInstitutionChange={setCurrentInstitution}
            enrichedFoci={enrichedFoci}
            focusProgressMap={focusProgressMap}
            scheduledItems={items}
            checklistMode={checklistMode}
            onChecklistModeChange={handleChecklistModeChange}
            customChecklists={customChecklists}
            activeCustomChecklistId={activeCustomChecklistId}
            onSelectCustomChecklist={handleSelectCustomChecklist}
            onCreateCustomChecklist={handleCreateCustomChecklist}
            onDeleteCustomChecklist={handleDeleteCustomChecklist}
            onUpdateCustomChecklistItems={handleUpdateCustomChecklistItems}
            onToggleStudied={handleToggleStudied}
            onScheduleFocus={handleScheduleFocus}
            onNavigateToResumo={handleNavigateToResumo}
            onNavigateToQuestoes={handleNavigateToQuestoes}
            onOpenFullChecklist={handleOpenFullChecklist}
            summaryStats={summaryStats}
          />

          {/* 2. Calendário em Largura Total */}
          <div className="min-h-[600px] lg:h-[calc(100vh-220px)]">
            <StudyScheduleCalendar
              schedule={schedule}
              items={items}
              focusProgressMap={focusProgressMap}
              onMoveItem={handleMoveItem}
              onToggleComplete={handleToggleComplete}
              onDeleteItem={handleDeleteItem}
              onNavigateToResumo={handleNavigateToResumo}
              onNavigateToQuestoes={handleNavigateToQuestoes}
              onOpenAutoGenerator={handleOpenAutoGenerator}
              onOpenScheduleSubject={handleOpenScheduleSubject}
              onQuickAddAtDate={handleQuickAddAtDate}
            />
          </div>
        </>
      ) : (
        /* Visão Focada do Checklist em Largura Total (Desktop e Mobile) */
        <FocusChecklistDrawer
          currentInstitution={currentInstitution}
          onInstitutionChange={setCurrentInstitution}
          enrichedFoci={enrichedFoci}
          stats={summaryStats}
          focusProgressMap={focusProgressMap}
          scheduledItems={items}
          checklistMode={checklistMode}
          onChecklistModeChange={handleChecklistModeChange}
          customChecklists={customChecklists}
          activeCustomChecklistId={activeCustomChecklistId}
          onSelectCustomChecklist={handleSelectCustomChecklist}
          onCreateCustomChecklist={handleCreateCustomChecklist}
          onDeleteCustomChecklist={handleDeleteCustomChecklist}
          onUpdateCustomChecklistItems={handleUpdateCustomChecklistItems}
          onToggleStudied={handleToggleStudied}
          onScheduleFocus={handleScheduleFocus}
          onNavigateToResumo={handleNavigateToResumo}
          onNavigateToQuestoes={handleNavigateToQuestoes}
        />
      )}

      {/* Modal de Geração Automática (carregado sob demanda) */}
      {isGeneratorOpen && (
        <AutoScheduleGeneratorModal
          isOpen={isGeneratorOpen}
          onClose={() => setIsGeneratorOpen(false)}
          onGenerate={handleAutoGenerate}
        />
      )}

      {/* Modal de Adição Manual / Agendar Assunto (carregado sob demanda) */}
      {quickAddDate && (
        <AddDayScheduleContentModal
          key={quickAddDate}
          isOpen={true}
          dateStr={quickAddDate}
          targetInstitution={currentInstitution}
          onClose={() => setQuickAddDate(null)}
          onConfirmAdd={handleScheduleFocus}
        />
      )}
    </PageContainer>
  );
}
