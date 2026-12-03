import { createClient } from '@/lib/supabase/client';
import type { MaterialReadingProgress, MaterialVersionMode } from '@/types/materials';

interface DbStudyProgressRow {
  user_id: string;
  material_id: string;
  focus_key: string | null;
  material_completed: boolean | null;
  material_completed_at: string | null;
  last_read_at: string | null;
  last_mode: string | null;
  last_section_id: string | null;
  read_progress_pct: number | null;
}

export type MaterialsProgressMap = Record<string, MaterialReadingProgress>;

function getStorageKey(userId?: string | null): string {
  return userId
    ? `bancoresidencia_materials_progress_${userId}`
    : 'bancoresidencia_materials_progress_guest';
}

export function readLocalMaterialsProgress(userId?: string | null): MaterialsProgressMap {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(getStorageKey(userId));
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return {};
    return parsed as MaterialsProgressMap;
  } catch {
    return {};
  }
}

export function writeLocalMaterialsProgress(
  userId: string | null | undefined,
  map: MaterialsProgressMap
): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(getStorageKey(userId), JSON.stringify(map));
  } catch (err) {
    console.warn('[materialsProgressService] Falha ao gravar cache local:', err);
  }
}

function toMode(value: string | null | undefined): MaterialVersionMode {
  return value === 'book' ? 'book' : 'summary';
}

export async function loadMaterialsProgress(
  userId?: string | null
): Promise<MaterialsProgressMap> {
  const local = readLocalMaterialsProgress(userId);
  if (!userId || userId === 'demo-student') return local;

  try {
    const supabase = createClient();
    const {
      data: { session }
    } = await supabase.auth.getSession();
    if (!session?.user || session.user.id !== userId) return local;

    const { data, error } = await supabase
      .from('user_study_progress')
      .select(
        'user_id, material_id, focus_key, material_completed, material_completed_at, last_read_at, last_mode, last_section_id, read_progress_pct'
      )
      .eq('user_id', userId);

    if (error || !data) return local;

    const merged: MaterialsProgressMap = { ...local };
    for (const row of data as unknown as DbStudyProgressRow[]) {
      const key = row.focus_key || row.material_id;
      if (!key) continue;

      merged[key] = {
        focusKey: key,
        materialId: row.material_id,
        materialCompleted: Boolean(row.material_completed),
        materialCompletedAt: row.material_completed_at ?? null,
        lastReadAt: row.last_read_at ?? null,
        lastMode: toMode(row.last_mode),
        lastSectionId: row.last_section_id ?? null,
        readProgressPct: typeof row.read_progress_pct === 'number' ? row.read_progress_pct : 0
      };
    }

    writeLocalMaterialsProgress(userId, merged);
    return merged;
  } catch (err) {
    console.warn('[materialsProgressService] Erro ao sincronizar progresso:', err);
    return local;
  }
}

export async function setMaterialCompletedStatus(
  params: {
    focusKey: string;
    materialId?: string | null;
    completed: boolean;
  },
  userId?: string | null
): Promise<MaterialReadingProgress> {
  const local = readLocalMaterialsProgress(userId);
  const existing = local[params.focusKey];
  const now = new Date().toISOString();
  const effectiveMaterialId = params.materialId || existing?.materialId || params.focusKey;

  const updated: MaterialReadingProgress = {
    focusKey: params.focusKey,
    materialId: effectiveMaterialId,
    materialCompleted: params.completed,
    materialCompletedAt: params.completed ? now : null,
    lastReadAt: existing?.lastReadAt ?? null,
    lastMode: existing?.lastMode ?? 'summary',
    lastSectionId: existing?.lastSectionId ?? null,
    readProgressPct: existing?.readProgressPct ?? (params.completed ? 100 : 0)
  };

  local[params.focusKey] = updated;
  writeLocalMaterialsProgress(userId, local);

  if (userId && userId !== 'demo-student') {
    try {
      const supabase = createClient();
      await supabase.from('user_study_progress').upsert(
        {
          user_id: userId,
          material_id: updated.materialId,
          focus_key: updated.focusKey,
          material_completed: updated.materialCompleted,
          material_completed_at: updated.materialCompletedAt,
          last_mode: updated.lastMode,
          last_section_id: updated.lastSectionId,
          read_progress_pct: updated.readProgressPct,
          last_read_at: updated.lastReadAt ?? now
        },
        { onConflict: 'user_id,material_id' }
      );
    } catch (err) {
      console.warn('[materialsProgressService] Falha ao persistir checklist:', err);
    }
  }

  return updated;
}

export async function saveMaterialReadingTelemetry(
  params: {
    focusKey: string;
    materialId?: string | null;
    mode: MaterialVersionMode;
    sectionId?: string | null;
    readProgressPct?: number;
  },
  userId?: string | null
): Promise<MaterialReadingProgress> {
  const local = readLocalMaterialsProgress(userId);
  const existing = local[params.focusKey];
  const now = new Date().toISOString();
  const effectiveMaterialId = params.materialId || existing?.materialId || params.focusKey;

  const updated: MaterialReadingProgress = {
    focusKey: params.focusKey,
    materialId: effectiveMaterialId,
    materialCompleted: existing?.materialCompleted ?? false,
    materialCompletedAt: existing?.materialCompletedAt ?? null,
    lastReadAt: now,
    lastMode: params.mode,
    lastSectionId: params.sectionId ?? existing?.lastSectionId ?? null,
    readProgressPct:
      typeof params.readProgressPct === 'number'
        ? Math.max(0, Math.min(100, Math.round(params.readProgressPct)))
        : existing?.readProgressPct ?? 0
  };

  local[params.focusKey] = updated;
  writeLocalMaterialsProgress(userId, local);

  if (userId && userId !== 'demo-student') {
    try {
      const supabase = createClient();
      await supabase.from('user_study_progress').upsert(
        {
          user_id: userId,
          material_id: updated.materialId,
          focus_key: updated.focusKey,
          material_completed: updated.materialCompleted,
          material_completed_at: updated.materialCompletedAt,
          last_read_at: updated.lastReadAt,
          last_mode: updated.lastMode,
          last_section_id: updated.lastSectionId,
          read_progress_pct: updated.readProgressPct
        },
        { onConflict: 'user_id,material_id' }
      );
    } catch (err) {
      console.warn('[materialsProgressService] Falha ao salvar telemetria:', err);
    }
  }

  return updated;
}
