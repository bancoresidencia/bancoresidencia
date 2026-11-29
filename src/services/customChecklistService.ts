import { createClient } from '@/lib/supabase/client';
import {
  ChecklistMode,
  CustomChecklistItem,
  UserChecklistPreference,
  UserCustomChecklist
} from '@/types/studySchedule';

interface LocalCustomChecklistsState {
  checklists: UserCustomChecklist[];
  preference: UserChecklistPreference;
}

interface DbCustomChecklistRow {
  id: string;
  user_id: string;
  title: string;
  description: string | null;
  items: CustomChecklistItem[];
  created_at: string;
  updated_at: string;
}

interface DbChecklistPreferenceRow {
  user_id: string;
  checklist_mode: ChecklistMode;
  active_custom_checklist_id: string | null;
  updated_at: string;
}

const DEFAULT_PREFERENCE: UserChecklistPreference = {
  checklistMode: 'official',
  activeCustomChecklistId: null
};

function getStorageKey(userId?: string | null): string {
  return userId
    ? `bancoresidencia_custom_checklists_${userId}`
    : 'bancoresidencia_custom_checklists_guest';
}

export function readLocalCustomChecklists(userId?: string | null): LocalCustomChecklistsState {
  if (typeof window === 'undefined') {
    return { checklists: [], preference: DEFAULT_PREFERENCE };
  }
  try {
    const raw = localStorage.getItem(getStorageKey(userId));
    if (!raw) return { checklists: [], preference: DEFAULT_PREFERENCE };
    const parsed = JSON.parse(raw) as Partial<LocalCustomChecklistsState>;
    const checklists = Array.isArray(parsed.checklists) ? parsed.checklists : [];
    const pref = parsed.preference;
    const checklistMode: ChecklistMode = pref?.checklistMode === 'custom' ? 'custom' : 'official';
    return {
      checklists,
      preference: {
        checklistMode,
        activeCustomChecklistId: pref?.activeCustomChecklistId || checklists[0]?.id || null
      }
    };
  } catch {
    return { checklists: [], preference: DEFAULT_PREFERENCE };
  }
}

export function writeLocalCustomChecklists(
  userId: string | null | undefined,
  state: LocalCustomChecklistsState
): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(getStorageKey(userId), JSON.stringify(state));
  } catch (err) {
    console.warn('[customChecklistService] Falha ao gravar cache local:', err);
  }
}

function toUserCustomChecklist(row: DbCustomChecklistRow): UserCustomChecklist {
  return {
    id: row.id,
    userId: row.user_id,
    title: row.title,
    description: row.description,
    items: Array.isArray(row.items) ? row.items : [],
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

export async function loadCustomChecklistsState(
  userId?: string | null
): Promise<LocalCustomChecklistsState> {
  const local = readLocalCustomChecklists(userId);
  if (!userId || userId === 'demo-student') return local;

  try {
    const supabase = createClient();
    const {
      data: { session }
    } = await supabase.auth.getSession();
    if (!session?.user || session.user.id !== userId) return local;

    const [listsRes, prefRes] = await Promise.all([
      supabase
        .from('user_custom_checklists')
        .select('*')
        .eq('user_id', userId)
        .order('updated_at', { ascending: false }),
      supabase
        .from('user_checklist_preferences')
        .select('*')
        .eq('user_id', userId)
        .maybeSingle()
    ]);

    if (listsRes.error && prefRes.error) {
      return local;
    }

    const remoteChecklists = !listsRes.error && listsRes.data
      ? (listsRes.data as unknown as DbCustomChecklistRow[]).map(toUserCustomChecklist)
      : local.checklists;

    let preference = local.preference;
    if (!prefRes.error && prefRes.data) {
      const row = prefRes.data as unknown as DbChecklistPreferenceRow;
      preference = {
        checklistMode: row.checklist_mode === 'custom' ? 'custom' : 'official',
        activeCustomChecklistId: row.active_custom_checklist_id || remoteChecklists[0]?.id || null
      };
    }

    const merged: LocalCustomChecklistsState = {
      checklists: remoteChecklists.length > 0 ? remoteChecklists : local.checklists,
      preference
    };

    writeLocalCustomChecklists(userId, merged);
    return merged;
  } catch (err) {
    console.warn('[customChecklistService] Falha ao carregar checklists remotos:', err);
    return local;
  }
}

export async function saveCustomChecklist(
  checklist: UserCustomChecklist,
  userId?: string | null
): Promise<UserCustomChecklist> {
  const now = new Date().toISOString();
  const updated: UserCustomChecklist = {
    ...checklist,
    userId: userId || checklist.userId || 'guest',
    updatedAt: now
  };

  const local = readLocalCustomChecklists(userId);
  const exists = local.checklists.some((c) => c.id === updated.id);
  local.checklists = exists
    ? local.checklists.map((c) => (c.id === updated.id ? updated : c))
    : [updated, ...local.checklists];
  writeLocalCustomChecklists(userId, local);

  if (userId && userId !== 'demo-student') {
    try {
      const supabase = createClient();
      const payload: DbCustomChecklistRow = {
        id: updated.id,
        user_id: userId,
        title: updated.title,
        description: updated.description || null,
        items: updated.items,
        created_at: updated.createdAt,
        updated_at: updated.updatedAt
      };
      await supabase.from('user_custom_checklists').upsert(payload);
    } catch (err) {
      console.warn('[customChecklistService] Falha ao salvar checklist no Supabase:', err);
    }
  }

  return updated;
}

export async function deleteCustomChecklist(
  checklistId: string,
  userId?: string | null
): Promise<boolean> {
  const local = readLocalCustomChecklists(userId);
  local.checklists = local.checklists.filter((c) => c.id !== checklistId);
  if (local.preference.activeCustomChecklistId === checklistId) {
    local.preference.activeCustomChecklistId = local.checklists[0]?.id || null;
  }
  writeLocalCustomChecklists(userId, local);

  if (userId && userId !== 'demo-student') {
    try {
      const supabase = createClient();
      await supabase
        .from('user_custom_checklists')
        .delete()
        .eq('id', checklistId)
        .eq('user_id', userId);
    } catch (err) {
      console.warn('[customChecklistService] Falha ao excluir checklist no Supabase:', err);
    }
  }

  return true;
}

export async function saveChecklistPreference(
  preference: UserChecklistPreference,
  userId?: string | null
): Promise<UserChecklistPreference> {
  const local = readLocalCustomChecklists(userId);
  local.preference = preference;
  writeLocalCustomChecklists(userId, local);

  if (userId && userId !== 'demo-student') {
    try {
      const supabase = createClient();
      const payload: DbChecklistPreferenceRow = {
        user_id: userId,
        checklist_mode: preference.checklistMode,
        active_custom_checklist_id: preference.activeCustomChecklistId,
        updated_at: new Date().toISOString()
      };
      await supabase
        .from('user_checklist_preferences')
        .upsert(payload, { onConflict: 'user_id' });
    } catch (err) {
      console.warn('[customChecklistService] Falha ao salvar preferência no Supabase:', err);
    }
  }

  return preference;
}

