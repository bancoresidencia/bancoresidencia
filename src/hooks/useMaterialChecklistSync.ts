'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import {
  loadUserSchedule,
  toggleScheduleItemCompletion,
  upsertFocusProgress
} from '@/services/studyScheduleService';
import {
  loadMaterialsProgress,
  MaterialsProgressMap,
  readLocalMaterialsProgress,
  setMaterialCompletedStatus
} from '@/services/materialsProgressService';
import { readLocalScheduleCache } from '@/utils/studyScheduleStorage';
import type { UserFocusProgress, UserScheduleItem } from '@/types/studySchedule';

const FOCUS_SYNC_CHANNEL = 'bancoresidencia_focus_progress';

export interface FocusIdentity {
  focusKey: string;
  materialId?: string | null;
  especialidade: string;
  tema: string;
  foco: string;
}

export function useMaterialChecklistSync() {
  const { user } = useAuth();
  const userId = user?.id ?? null;

  const [materialsProgress, setMaterialsProgress] = useState<MaterialsProgressMap>(() =>
    readLocalMaterialsProgress(userId)
  );
  const [scheduleProgress, setScheduleProgress] = useState<Record<string, UserFocusProgress>>(() =>
    readLocalScheduleCache(userId).focusProgress
  );
  const [scheduleItems, setScheduleItems] = useState<UserScheduleItem[]>(() =>
    readLocalScheduleCache(userId).items
  );
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const channelRef = useRef<BroadcastChannel | null>(null);

  useEffect(() => {
    let active = true;

    async function hydrate() {
      setIsSyncing(true);
      const [matProg, schedData] = await Promise.all([
        loadMaterialsProgress(userId),
        loadUserSchedule(userId)
      ]);
      if (!active) return;
      setMaterialsProgress(matProg);
      setScheduleProgress(schedData.focusProgress);
      setScheduleItems(schedData.items);
      setIsSyncing(false);
    }

    void hydrate();

    if (typeof BroadcastChannel !== 'undefined') {
      const channel = new BroadcastChannel(FOCUS_SYNC_CHANNEL);
      channelRef.current = channel;
      channel.onmessage = () => {
        if (!active) return;
        setMaterialsProgress(readLocalMaterialsProgress(userId));
        const localSched = readLocalScheduleCache(userId);
        setScheduleProgress(localSched.focusProgress);
        setScheduleItems(localSched.items);
      };
    }

    return () => {
      active = false;
      channelRef.current?.close();
      channelRef.current = null;
    };
  }, [userId]);

  const broadcastUpdate = useCallback(() => {
    try {
      channelRef.current?.postMessage({ type: 'focus_progress_updated', at: Date.now() });
    } catch {
      // BroadcastChannel indisponível
    }
  }, []);

  const isMaterialCompleted = useCallback(
    (focusKey: string): boolean => Boolean(materialsProgress[focusKey]?.materialCompleted),
    [materialsProgress]
  );

  const isScheduleConfirmed = useCallback(
    (focusKey: string): boolean => Boolean(scheduleProgress[focusKey]?.isStudied),
    [scheduleProgress]
  );

  const toggleMaterial = useCallback(
    async (focus: FocusIdentity, nextValue?: boolean): Promise<boolean> => {
      const targetValue =
        typeof nextValue === 'boolean' ? nextValue : !materialsProgress[focus.focusKey]?.materialCompleted;

      // Atualização otimista imediata
      setMaterialsProgress((prev) => ({
        ...prev,
        [focus.focusKey]: {
          focusKey: focus.focusKey,
          materialId: focus.materialId || prev[focus.focusKey]?.materialId || focus.focusKey,
          materialCompleted: targetValue,
          materialCompletedAt: targetValue ? new Date().toISOString() : null,
          lastReadAt: prev[focus.focusKey]?.lastReadAt ?? null,
          lastMode: prev[focus.focusKey]?.lastMode ?? 'summary',
          lastSectionId: prev[focus.focusKey]?.lastSectionId ?? null,
          readProgressPct: prev[focus.focusKey]?.readProgressPct ?? (targetValue ? 100 : 0)
        }
      }));

      const saved = await setMaterialCompletedStatus(
        {
          focusKey: focus.focusKey,
          materialId: focus.materialId,
          completed: targetValue
        },
        userId
      );

      setMaterialsProgress((prev) => ({ ...prev, [focus.focusKey]: saved }));
      broadcastUpdate();
      return targetValue;
    },
    [materialsProgress, userId, broadcastUpdate]
  );

  const toggleScheduleConfirm = useCallback(
    async (focus: FocusIdentity, nextValue?: boolean): Promise<boolean> => {
      const targetValue =
        typeof nextValue === 'boolean' ? nextValue : !scheduleProgress[focus.focusKey]?.isStudied;

      const updated = await upsertFocusProgress(
        {
          especialidade: focus.especialidade,
          tema: focus.tema,
          foco: focus.foco,
          isStudied: targetValue
        },
        userId
      );

      setScheduleProgress((prev) => ({ ...prev, [focus.focusKey]: updated }));

      // Se confirmar no cronograma e existir tarefa teórica pendente deste foco, conclui também
      if (targetValue) {
        const pendingTheoryItems = scheduleItems.filter(
          (item) =>
            !item.isCompleted &&
            item.itemType === 'theory' &&
            item.foco.toLowerCase() === focus.foco.toLowerCase() &&
            item.especialidade.toLowerCase() === focus.especialidade.toLowerCase()
        );
        for (const item of pendingTheoryItems) {
          await toggleScheduleItemCompletion(item.id, true, userId);
        }
        if (pendingTheoryItems.length > 0) {
          const updatedIds = new Set(pendingTheoryItems.map((i) => i.id));
          setScheduleItems((prev) =>
            prev.map((item) =>
              updatedIds.has(item.id)
                ? { ...item, isCompleted: true, completedAt: new Date().toISOString() }
                : item
            )
          );
        }
      }

      broadcastUpdate();
      return targetValue;
    },
    [scheduleProgress, scheduleItems, userId, broadcastUpdate]
  );

  const lastReadFocusKey = useMemo(() => {
    let latestKey: string | null = null;
    let latestTs = 0;
    for (const [key, entry] of Object.entries(materialsProgress)) {
      if (!entry.lastReadAt) continue;
      const ts = new Date(entry.lastReadAt).getTime();
      if (!Number.isNaN(ts) && ts > latestTs) {
        latestTs = ts;
        latestKey = key;
      }
    }
    return latestKey;
  }, [materialsProgress]);

  return {
    materialsProgress,
    scheduleProgress,
    isSyncing,
    lastReadFocusKey,
    isMaterialCompleted,
    isScheduleConfirmed,
    toggleMaterial,
    toggleScheduleConfirm
  };
}
