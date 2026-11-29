import {
  ChecklistMode,
  ScheduleItemType,
  UserCustomChecklist,
  UserFocusProgress,
  UserScheduleItem
} from '@/types/studySchedule';
import { addDays } from './scheduleDistributionEngine';

/**
 * Retorna a data local formatada em YYYY-MM-DD (evita deslocamento UTC após as 21h no Brasil).
 */
export function getLocalDateString(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Constrói o lote de itens agendados (item principal + revisões espaçadas R1/R2/R3).
 */
export function buildScheduledItemsWithRevisions(params: {
  scheduleId: string;
  userId: string;
  especialidade: string;
  tema: string;
  foco: string;
  date: string;
  itemType: ScheduleItemType;
  notes?: string;
  autoScheduleRevisions: boolean;
  intervals: number[];
}): UserScheduleItem[] {
  const nowStamp = Date.now();
  const rand = () => Math.random().toString(36).slice(2, 6);

  const items: UserScheduleItem[] = [
    {
      id: `item_manual_${nowStamp}_${rand()}`,
      scheduleId: params.scheduleId,
      userId: params.userId,
      especialidade: params.especialidade,
      tema: params.tema,
      foco: params.foco,
      scheduledDate: params.date,
      itemType: params.itemType,
      isCompleted: false,
      orderIndex: 0,
      notes: params.notes
    }
  ];

  if (params.autoScheduleRevisions && params.intervals.length > 0) {
    params.intervals.forEach((days, idx) => {
      const revDate = addDays(params.date, days);
      const revType: ScheduleItemType =
        idx === 0 ? 'review_1' : idx === 1 ? 'review_2' : 'review_3';

      items.push({
        id: `item_rev_${nowStamp}_${days}_${rand()}`,
        scheduleId: params.scheduleId,
        userId: params.userId,
        especialidade: params.especialidade,
        tema: params.tema,
        foco: params.foco,
        scheduledDate: revDate,
        itemType: revType,
        isCompleted: false,
        orderIndex: idx + 1
      });
    });
  }

  return items;
}

/**
 * Calcula estatísticas de progresso (estudados / total / %) para o modo Oficial ou Personalizado.
 */
export function computeChecklistStats(params: {
  checklistMode: ChecklistMode;
  officialFocusKeys: string[];
  activeCustomChecklist: UserCustomChecklist | null;
  focusProgressMap: Record<string, UserFocusProgress>;
}): { studied: number; total: number; percent: number } {
  const { checklistMode, officialFocusKeys, activeCustomChecklist, focusProgressMap } = params;

  if (checklistMode === 'custom') {
    const list = activeCustomChecklist?.items || [];
    const total = list.length;
    let studied = 0;
    for (const it of list) {
      const done =
        it.kind === 'catalog' && it.focusKey
          ? Boolean(focusProgressMap[it.focusKey]?.isStudied)
          : it.isCompleted;
      if (done) studied++;
    }
    return {
      studied,
      total,
      percent: total > 0 ? Math.round((studied / total) * 100) : 0
    };
  }

  const total = officialFocusKeys.length;
  let studied = 0;
  for (const key of officialFocusKeys) {
    if (focusProgressMap[key]?.isStudied) studied++;
  }
  return {
    studied,
    total,
    percent: total > 0 ? Math.round((studied / total) * 100) : 0
  };
}

/**
 * Extrai especialidades únicas preservando ordem de aparição.
 */
export function extractUniqueSpecialties<T extends { especialidade: string }>(items: T[]): string[] {
  const set = new Set<string>();
  for (const item of items) {
    if (item.especialidade) set.add(item.especialidade);
  }
  return Array.from(set);
}
