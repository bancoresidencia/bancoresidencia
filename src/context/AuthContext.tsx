'use client';

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { UserAccount, UpdateProfileData } from '@/types/auth';
import { createClient } from '@/lib/supabase/client';
import { isPlanId } from '@/config/plans';
import {
  validatePasswordRequirements,
  sanitizeProfileDisplayName,
  sanitizeProfileAvatarUrl
} from '@/utils/security';
import { clearAllSyncJournalsForUser } from '@/utils/crossDeviceSync';

const STORAGE_CURRENT_USER_KEY = 'bancoresidencia_current_user';

const STORAGE_CACHED_USER_KEY = 'bancoresidencia_cached_user_session';

const AUTH_PROFILE_TIMEOUT_MS = 5000;
const AUTH_SESSION_TIMEOUT_MS = 6000;

interface MinimalSupabaseUser {
  id: string;
  email?: string;
  created_at?: string;
  user_metadata?: Record<string, unknown>;
  app_metadata?: Record<string, unknown>;
}

export function hasSupabaseAuthCookie(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    return document.cookie
      .split(';')
      .some((entry) => {
        const name = entry.trim().split('=')[0] || '';
        return name.startsWith('sb-') || name.includes('auth-token');
      });
  } catch {
    return false;
  }
}

function buildFallbackAccountFromSessionUser(supabaseUser: MinimalSupabaseUser): UserAccount {
  const name =
    (supabaseUser.user_metadata?.name as string) ||
    (supabaseUser.user_metadata?.full_name as string) ||
    (supabaseUser.email ? supabaseUser.email.split('@')[0] : 'Médico Residente');

  const avatarUrl =
    (supabaseUser.user_metadata?.avatar_url as string) ||
    (supabaseUser.user_metadata?.picture as string) ||
    '';

  const subscriptionPlan =
    (supabaseUser.app_metadata?.subscription_plan as 'free' | 'pro' | 'premium') || 'free';
  const subscriptionStatus =
    (supabaseUser.app_metadata?.subscription_status as
      | 'active'
      | 'trialing'
      | 'canceled'
      | 'past_due'
      | 'inactive'
      | 'refunded') || 'inactive';
  const subscriptionDuration =
    (supabaseUser.app_metadata?.subscription_duration as
      | 'monthly'
      | 'semiannual'
      | 'annual'
      | 'biennial') || undefined;
  const subscriptionExpiresAt =
    (supabaseUser.app_metadata?.subscription_expires_at as string) || undefined;
  const guaranteeExpiresAt =
    (supabaseUser.app_metadata?.guarantee_expires_at as string) || undefined;

  return {
    id: supabaseUser.id,
    name,
    email: supabaseUser.email || '',
    role: 'student',
    avatarUrl,
    specialtyTarget: (supabaseUser.user_metadata?.specialty_target as string) || 'Clínica Médica',
    college: (supabaseUser.user_metadata?.college as string) || '',
    graduationYear: (supabaseUser.user_metadata?.graduation_year as number) || 2026,
    dailyGoal: 30,
    accuracyGoal: 80,
    targetExamName: (supabaseUser.user_metadata?.target_exam_name as string) || undefined,
    targetExamDate: (supabaseUser.user_metadata?.target_exam_date as string) || undefined,
    subscriptionPlan,
    subscriptionStatus,
    subscriptionDuration,
    subscriptionExpiresAt,
    guaranteeExpiresAt,
    createdAt: supabaseUser.created_at || new Date().toISOString()
  };
}

function resolveWithTimeout<T>(promise: PromiseLike<T>, ms: number): Promise<T | null> {
  return new Promise((resolve) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(null);
      }
    }, ms);

    Promise.resolve(promise)
      .then((value) => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve(value);
        }
      })
      .catch(() => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve(null);
        }
      });
  });
}

type PasswordAuthResult =
  | { status: 'authenticated' }
  | { status: 'confirmation-required'; email: string }
  | { status: 'error'; message: string };

interface AuthContextType {
  user: UserAccount | null;
  isAuthenticated: boolean;
  isAdmin: boolean;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<PasswordAuthResult>;
  loginWithGoogle: () => Promise<{ success: boolean; message?: string }>;
  loginWithGoogleIdToken: (idToken: string, nonce?: string) => Promise<{ success: boolean; message?: string }>;
  register: (data: {
    name: string;
    email: string;
    password: string;
    checkoutPlan?: string;
    specialtyTarget?: string;
    college?: string;
    graduationYear?: number;
  }) => Promise<PasswordAuthResult>;
  logout: () => Promise<void>;
  updateProfile: (data: UpdateProfileData) => Promise<{ success: boolean; message?: string }>;
  updatePassword: (currentPassword: string, newPassword: string) => Promise<{ success: boolean; message?: string }>;
  updateAvatar: (avatarUrl: string) => Promise<{ success: boolean; message?: string }>;
  refreshUser: () => Promise<void>;
}


type SupabaseBrowserClient = ReturnType<typeof createClient>;

interface GuestAnswerRecord {
  letter?: string;
  isCorrect?: boolean;
  timestamp?: number;
  specialty?: string;
  tema?: string;
  foco?: string;
  subfoco?: string;
  difficulty?: string;
  banca?: string;
  year?: number | string;
  errorReason?: string;
  studentNotes?: string;
  statusRetrial?: string;
  attempts?: unknown[];
}

interface GuestFlashcardProgress {
  state?: string;
  repetitions?: number;
  intervalDays?: number;
  easeFactor?: number;
  stability?: number;
  difficulty?: number;
  retrievability?: number;
  lapses?: number;
  lastReviewDate?: string;
  nextReviewDate?: string;
}

interface GuestDailyLog {
  total?: number;
  feitos?: number;
  revisao?: number;
  durationSeconds?: number;
}

interface GuestDeck {
  id: string;
  name?: string;
  title?: string;
  description?: string;
  cardIds?: string[];
}

interface GuestCard {
  id: string;
  front?: string;
  back?: string;
  specialty?: string;
  theme?: string;
  focus?: string;
  comment?: string;
  priority?: string;
}

interface GuestStudySession {
  id: string;
  startTime?: string;
  endTime?: string;
  durationSeconds?: number;
  taxonomy?: Record<string, unknown>;
  studyType?: string;
  questionsCount?: number;
  correctCount?: number;
  incorrectCount?: number;
  accuracy?: number | null;
  sessionSource?: string;
  notes?: string | null;
  createdAt?: string;
}

interface GuestScheduledTask {
  id: string;
  title?: string;
  category?: string;
  date?: string;
  startTime?: string;
  endTime?: string;
  startMinutes?: number;
  endMinutes?: number;
  source?: string;
  description?: string;
  isCalendarTask?: boolean;
  isCompleted?: boolean;
  createdAt?: string;
}

function migrateGuestAnswersToUser(userId: string, supabaseClient: SupabaseBrowserClient) {
  if (typeof window === 'undefined' || !userId) return;
  try {
    const guestAnswersRaw = localStorage.getItem('bancoresidencia_user_answers_guest') || localStorage.getItem('bancoresidencia_user_answers');
    if (!guestAnswersRaw) return;

    let guestAnswers: Record<string, GuestAnswerRecord>;
    try {
      guestAnswers = JSON.parse(guestAnswersRaw);
    } catch {
      return;
    }
    if (!guestAnswers || typeof guestAnswers !== 'object' || Object.keys(guestAnswers).length === 0) return;

    const userKey = `bancoresidencia_user_answers_${userId}`;
    let existingUserAnswers: Record<string, GuestAnswerRecord> = {};
    try {
      const existingRaw = localStorage.getItem(userKey);
      if (existingRaw) existingUserAnswers = JSON.parse(existingRaw);
    } catch { }

    const merged = { ...guestAnswers, ...existingUserAnswers };
    localStorage.setItem(userKey, JSON.stringify(merged));

    const payload = Object.entries(guestAnswers).map(([qid, ans]: [string, GuestAnswerRecord]) => ({
      user_id: userId,
      question_id: qid,
      selected_option: ans.letter,
      is_correct: ans.isCorrect,
      answered_at: new Date(ans.timestamp || Date.now()).toISOString(),
      specialty: ans.specialty || null,
      tema: ans.tema || null,
      foco: ans.foco || null,
      subfoco: ans.subfoco || null,
      difficulty: ans.difficulty || null,
      banca: ans.banca || null,
      year: ans.year ? Number(ans.year) : null,
      error_reason: ans.errorReason || null,
      student_notes: ans.studentNotes || null,
      status_retrial: ans.statusRetrial || (ans.isCorrect ? 'recuperado' : 'pendente'),
      attempts: ans.attempts || [{ letter: ans.letter, isCorrect: ans.isCorrect, timestamp: ans.timestamp || Date.now() }]
    }));

    if (payload.length > 0) {
      supabaseClient
        .from('user_answers')
        .upsert(payload, { onConflict: 'user_id,question_id' })
        .then(() => { }, () => { });
    }

    localStorage.removeItem('bancoresidencia_user_answers_guest');
  } catch (err) {
    console.warn('[AuthContext] Aviso na migração de respostas de visitante:', err);
  }
}

function migrateGuestFlashcardsToUser(userId: string, supabaseClient: SupabaseBrowserClient) {
  if (typeof window === 'undefined' || !userId) return;
  try {
    // 1. Migra Progresso FSRS
    const guestProgressRaw = localStorage.getItem('bancoresidencia_flashcards_progress_v1');
    if (guestProgressRaw) {
      try {
        const guestProgress = JSON.parse(guestProgressRaw) as Record<string, GuestFlashcardProgress>;
        if (guestProgress && typeof guestProgress === 'object' && Object.keys(guestProgress).length > 0) {
          const userKey = `bancoresidencia_flashcards_progress_${userId}`;
          const existingRaw = localStorage.getItem(userKey);
          const existing = existingRaw ? JSON.parse(existingRaw) : {};
          const merged = { ...guestProgress, ...existing };
          localStorage.setItem(userKey, JSON.stringify(merged));

          const payload = Object.entries(guestProgress).map(([cid, p]: [string, GuestFlashcardProgress]) => ({
            user_id: userId,
            card_id: cid,
            state: p.state || 'new',
            repetitions: p.repetitions || 0,
            interval_days: Math.round(p.intervalDays || 0),
            ease_factor: p.easeFactor || 2.5,
            stability: p.stability || 1.0,
            difficulty: p.difficulty || 5.0,
            retrievability: p.retrievability || 1.0,
            lapses: p.lapses || 0,
            last_reviewed_at: p.lastReviewDate || null,
            next_review_date: p.nextReviewDate || new Date().toISOString()
          }));

          if (payload.length > 0) {
            supabaseClient
              .from('user_flashcard_progress')
              .upsert(payload, { onConflict: 'user_id,card_id' })
              .then(() => { }, () => { });
          }
          localStorage.removeItem('bancoresidencia_flashcards_progress_v1');
        }
      } catch { }
    }

    // 2. Migra Logs Diários do Heatmap
    const guestLogsRaw = localStorage.getItem('bancoresidencia_daily_review_logs_v1');
    if (guestLogsRaw) {
      try {
        const guestLogs = JSON.parse(guestLogsRaw) as Record<string, GuestDailyLog>;
        if (guestLogs && typeof guestLogs === 'object' && Object.keys(guestLogs).length > 0) {
          const userKey = `bancoresidencia_daily_review_logs_${userId}`;
          const existingRaw = localStorage.getItem(userKey);
          const existing = existingRaw ? JSON.parse(existingRaw) : {};
          const merged = { ...guestLogs, ...existing };
          localStorage.setItem(userKey, JSON.stringify(merged));

          const payload = Object.entries(guestLogs).map(([dStr, l]: [string, GuestDailyLog]) => ({
            user_id: userId,
            date: dStr,
            total: l.total || 0,
            feitos: l.feitos || 0,
            revisao: l.revisao || 0,
            duration_seconds: l.durationSeconds || 0,
            updated_at: new Date().toISOString()
          }));

          if (payload.length > 0) {
            supabaseClient
              .from('user_flashcard_daily_logs')
              .upsert(payload, { onConflict: 'user_id,date' })
              .then(() => { }, () => { });
          }
          localStorage.removeItem('bancoresidencia_daily_review_logs_v1');
        }
      } catch { }
    }

    // 3. Migra Baralhos Autorais de Visitante
    const guestDecksRaw = localStorage.getItem('bancoresidencia_custom_flashcard_decks');
    if (guestDecksRaw) {
      try {
        const guestDecks = JSON.parse(guestDecksRaw) as GuestDeck[];
        if (Array.isArray(guestDecks) && guestDecks.length > 0) {
          const userKey = `bancoresidencia_custom_decks_${userId}`;
          const existingRaw = localStorage.getItem(userKey);
          const existing: GuestDeck[] = existingRaw ? JSON.parse(existingRaw) : [];
          const merged = [...guestDecks, ...existing.filter((e: GuestDeck) => !guestDecks.some((g: GuestDeck) => g.id === e.id))];
          localStorage.setItem(userKey, JSON.stringify(merged));

          const payload = guestDecks.map((d: GuestDeck) => ({
            id: d.id === 'deck-padrao' ? `deck-padrao_${userId}` : `${d.id}_${userId.slice(0, 8)}`,
            user_id: userId,
            title: d.name || d.title,
            description: d.description || '',
            card_ids: d.cardIds || [],
            updated_at: new Date().toISOString()
          }));

          if (payload.length > 0) {
            supabaseClient
              .from('user_flashcard_decks')
              .upsert(payload, { onConflict: 'id' })
              .then(() => { }, () => { });
          }
          localStorage.removeItem('bancoresidencia_custom_flashcard_decks');
        }
      } catch { }
    }

    // 4. Migra Cartões Criados pelo Visitante
    const guestCardsRaw = localStorage.getItem('bancoresidencia_user_created_cards');
    if (guestCardsRaw) {
      try {
        const guestCards = JSON.parse(guestCardsRaw) as GuestCard[];
        if (Array.isArray(guestCards) && guestCards.length > 0) {
          const userKey = `bancoresidencia_user_cards_${userId}`;
          const existingRaw = localStorage.getItem(userKey);
          const existing: GuestCard[] = existingRaw ? JSON.parse(existingRaw) : [];
          const merged = [...guestCards, ...existing.filter((e: GuestCard) => !guestCards.some((g: GuestCard) => g.id === e.id))];
          localStorage.setItem(userKey, JSON.stringify(merged));

          const payload = guestCards.map((c: GuestCard) => ({
            id: String(c.id || '').includes(userId.slice(0, 8)) ? c.id : `${c.id}_${userId.slice(0, 8)}`,
            user_id: userId,
            front: c.front,
            back: c.back,
            specialty: c.specialty || '',
            theme: c.theme || '',
            focus: c.focus || '',
            comment: c.comment || '',
            priority: c.priority || 'standard',
            updated_at: new Date().toISOString()
          }));

          if (payload.length > 0) {
            supabaseClient
              .from('user_created_flashcards')
              .upsert(payload, { onConflict: 'id' })
              .then(() => { }, () => { });
          }
          localStorage.removeItem('bancoresidencia_user_created_cards');
        }
      } catch { }
    }
  } catch (err) {
    console.warn('[AuthContext] Erro na migração de flashcards do visitante:', err);
  }
}

function migrateGuestAgendaToUser(userId: string, supabaseClient: SupabaseBrowserClient) {
  if (typeof window === 'undefined' || !userId) return;
  try {
    // 1. Migra Sessões de Estudo
    const guestSessionsRaw = localStorage.getItem('bancoresidencia_study_sessions_guest') || localStorage.getItem('bancoresidencia_study_sessions');
    if (guestSessionsRaw) {
      try {
        const guestSessions = JSON.parse(guestSessionsRaw) as GuestStudySession[];
        if (Array.isArray(guestSessions) && guestSessions.length > 0) {
          const userKey = `bancoresidencia_study_sessions_${userId}`;
          const existingRaw = localStorage.getItem(userKey);
          const existing: GuestStudySession[] = existingRaw ? JSON.parse(existingRaw) : [];
          const existingIds = new Set(existing.map((e: GuestStudySession) => e.id));
          const toAdd = guestSessions.filter((g: GuestStudySession) => !existingIds.has(g.id)).map((g: GuestStudySession) => ({
            ...g,
            userId
          }));
          const merged = [...toAdd, ...existing];
          localStorage.setItem(userKey, JSON.stringify(merged));

          const payload = toAdd.map((s: GuestStudySession) => ({
            id: s.id,
            user_id: userId,
            start_time: s.startTime,
            end_time: s.endTime,
            duration_seconds: s.durationSeconds || 0,
            taxonomy: s.taxonomy || {},
            study_type: s.studyType || 'questoes',
            questions_count: s.questionsCount || 0,
            correct_count: s.correctCount || 0,
            incorrect_count: s.incorrectCount || 0,
            accuracy: s.accuracy || null,
            session_source: s.sessionSource || 'manual',
            notes: s.notes || null,
            created_at: s.createdAt || new Date().toISOString()
          }));

          if (payload.length > 0) {
            supabaseClient
              .from('user_study_sessions')
              .upsert(payload, { onConflict: 'id' })
              .then(() => { }, () => { });
          }
          localStorage.removeItem('bancoresidencia_study_sessions_guest');
          localStorage.removeItem('bancoresidencia_study_sessions');
        }
      } catch { }
    }

    // 2. Migra Tarefas Agendadas da Agenda
    const guestTasksRaw = localStorage.getItem('bancoresidencia_user_scheduled_tasks_guest') || localStorage.getItem('bancoresidencia_user_scheduled_tasks');
    if (guestTasksRaw) {
      try {
        const guestTasks = JSON.parse(guestTasksRaw) as GuestScheduledTask[];
        if (Array.isArray(guestTasks) && guestTasks.length > 0) {
          const userKey = `bancoresidencia_user_scheduled_tasks_${userId}`;
          const existingRaw = localStorage.getItem(userKey);
          const existing: GuestScheduledTask[] = existingRaw ? JSON.parse(existingRaw) : [];
          const existingIds = new Set(existing.map((e: GuestScheduledTask) => e.id));
          const toAdd = guestTasks.filter((t: GuestScheduledTask) => !existingIds.has(t.id));
          const merged = [...toAdd, ...existing];
          localStorage.setItem(userKey, JSON.stringify(merged));

          const payload = toAdd.map((t: GuestScheduledTask) => ({
            id: t.id,
            user_id: userId,
            title: t.title,
            category: t.category || 'estudo',
            date: t.date || new Date().toISOString().split('T')[0],
            start_time: t.startTime,
            end_time: t.endTime,
            start_minutes: t.startMinutes || 0,
            end_minutes: t.endMinutes || 60,
            source: t.source || 'plataforma',
            description: t.description || '',
            is_calendar_task: t.isCalendarTask ?? true,
            is_completed: false,
            updated_at: new Date().toISOString()
          }));

          if (payload.length > 0) {
            supabaseClient
              .from('user_scheduled_tasks')
              .upsert(payload, { onConflict: 'id' })
              .then(() => { }, () => { });
          }
          localStorage.removeItem('bancoresidencia_user_scheduled_tasks_guest');
          localStorage.removeItem('bancoresidencia_user_scheduled_tasks');
        }
      } catch { }
    }
  } catch (err) {
    console.warn('[AuthContext] Erro na migração de agenda do visitante:', err);
  }
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserAccount | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const supabase = createClient();

  const setPersistedUser = useCallback(
    (account: UserAccount | null | ((prev: UserAccount | null) => UserAccount | null)) => {
      setUser((prev) => {
        const next = typeof account === 'function' ? account(prev) : account;
        if (typeof window !== 'undefined') {
          try {
            if (next) {
              const {
                phone: _omittedPhone,
                role: _omittedRole,
                subscriptionPlan: _omittedPlan,
                subscriptionStatus: _omittedStatus,
                subscriptionExpiresAt: _omittedExpires,
                ...safeCachedUser
              } = next;
              void _omittedPhone;
              void _omittedRole;
              void _omittedPlan;
              void _omittedStatus;
              void _omittedExpires;
              localStorage.setItem(STORAGE_CACHED_USER_KEY, JSON.stringify(safeCachedUser));
            } else {
              localStorage.removeItem(STORAGE_CACHED_USER_KEY);
            }
          } catch { }
        }
        return next;
      });
    },
    []
  );

  const mapSupabaseUserToAccount = useCallback(async (supabaseUser: MinimalSupabaseUser): Promise<UserAccount> => {
    try {
      const profileResponse = await resolveWithTimeout(
        supabase
          .from('profiles')
          .select(
            'id, name, role, avatar_url, specialty_target, college, graduation_year, daily_goal, accuracy_goal, phone, state, target_exam_name, target_exam_date, preferences, subscription_plan, subscription_status, subscription_duration, subscription_expires_at, guarantee_expires_at, referral_code, referred_by_code, created_at'
          )
          .eq('id', supabaseUser.id)
          .maybeSingle(),
        AUTH_PROFILE_TIMEOUT_MS
      );
      const profile = profileResponse?.data ?? null;

      const rawRole = profile?.role || 'student';
      const role: 'admin' | 'curator' | 'curador' | 'superadmin' | 'student' =
        rawRole as 'admin' | 'curator' | 'curador' | 'superadmin' | 'student';

      const targetExamName =
        (supabaseUser.user_metadata?.target_exam_name as string) ||
        ((profile as Record<string, unknown>)?.target_exam_name as string) ||
        (typeof window !== 'undefined' ? localStorage.getItem(`user_target_exam_name_${supabaseUser.id}`) : null) ||
        undefined;

      const targetExamDate =
        ((profile as Record<string, unknown>)?.target_exam_date as string) ||
        (supabaseUser.user_metadata?.target_exam_date as string) ||
        (typeof window !== 'undefined' ? localStorage.getItem(`user_target_exam_date_${supabaseUser.id}`) : null) ||
        undefined;

      const preferences = ((profile as Record<string, unknown>)?.preferences as Record<string, unknown>) || undefined;

      if (typeof window !== 'undefined') {
        if (targetExamName && targetExamDate) {
          localStorage.setItem(`user_target_exam_name_${supabaseUser.id}`, targetExamName);
          localStorage.setItem(`user_target_exam_date_${supabaseUser.id}`, targetExamDate);
          localStorage.setItem('user_target_exam_name', targetExamName);
          localStorage.setItem('user_target_exam_date', targetExamDate);
        }
        if (preferences) {
          if (preferences.themeMode === 'dark' || preferences.themeMode === 'light') {
            localStorage.setItem('banco_theme_mode', preferences.themeMode as string);
          }
          if (typeof preferences.accentColor === 'string') {
            localStorage.setItem('banco_accent_color', preferences.accentColor as string);
          }
          if (typeof preferences.fontSize === 'string') {
            localStorage.setItem('bancoresidencia_question_font_size', preferences.fontSize as string);
          }
          window.dispatchEvent(new CustomEvent('bancoresidencia_preferences_synced', { detail: preferences }));
        }
      };

      const name =
        profile?.name ||
        (supabaseUser.user_metadata?.name as string) ||
        (supabaseUser.user_metadata?.full_name as string) ||
        (supabaseUser.email ? supabaseUser.email.split('@')[0] : 'Médico Residente');

      const avatarUrl =
        profile?.avatar_url ||
        (supabaseUser.user_metadata?.avatar_url as string) ||
        (supabaseUser.user_metadata?.picture as string) ||
        '';

      // Segurança crítica: NUNCA ler plano/status/vencimento de user_metadata (editável pelo cliente).
      // Confia exclusivamente na tabela public.profiles (protegida por trigger) ou app_metadata (server-only).
      const subscriptionPlan =
        (profile as Record<string, unknown>)?.subscription_plan as 'free' | 'pro' | 'premium' ||
        (supabaseUser.app_metadata?.subscription_plan as 'free' | 'pro' | 'premium') ||
        'free';

      const subscriptionStatus =
        (profile as Record<string, unknown>)?.subscription_status as 'active' | 'trialing' | 'canceled' | 'past_due' | 'inactive' | 'refunded' ||
        (supabaseUser.app_metadata?.subscription_status as 'active' | 'trialing' | 'canceled' | 'past_due' | 'inactive' | 'refunded') ||
        'inactive';

      const subscriptionDuration =
        (profile as Record<string, unknown>)?.subscription_duration as 'monthly' | 'semiannual' | 'annual' | 'biennial' ||
        (supabaseUser.app_metadata?.subscription_duration as 'monthly' | 'semiannual' | 'annual' | 'biennial') ||
        undefined;

      const subscriptionExpiresAt =
        ((profile as Record<string, unknown>)?.subscription_expires_at as string) ||
        (supabaseUser.app_metadata?.subscription_expires_at as string) ||
        undefined;

      const guaranteeExpiresAt =
        ((profile as Record<string, unknown>)?.guarantee_expires_at as string) ||
        (supabaseUser.app_metadata?.guarantee_expires_at as string) ||
        undefined;

      return {
        id: supabaseUser.id,
        name,
        email: supabaseUser.email || '',
        role,
        avatarUrl,
        specialtyTarget: profile?.specialty_target || (supabaseUser.user_metadata?.specialty_target as string) || 'Clínica Médica',
        college: profile?.college || (supabaseUser.user_metadata?.college as string) || '',
        graduationYear: profile?.graduation_year || (supabaseUser.user_metadata?.graduation_year as number) || 2026,
        dailyGoal: profile?.daily_goal || 30,
        accuracyGoal: profile?.accuracy_goal || 80,
        phone: profile?.phone || '',
        state: profile?.state || '',
        targetExamName,
        targetExamDate,
        preferences,
        subscriptionPlan,
        subscriptionStatus,
        subscriptionDuration,
        subscriptionExpiresAt,
        guaranteeExpiresAt,
        referralCode: profile?.referral_code || undefined,
        referredByCode: profile?.referred_by_code || undefined,
        createdAt: profile?.created_at || supabaseUser.created_at || new Date().toISOString()
      };
    } catch {
      return buildFallbackAccountFromSessionUser(supabaseUser);
    }
  }, [supabase]);

  // Sincroniza sessão inicial e ouve alterações de autenticação
  useEffect(() => {
    let isMounted = true;

    // Hidratação otimista apenas se houver cookie de sessão Supabase real no navegador.
    // Evita usuário fantasma na UI e loops / -> /dashboard -> / quando cookies expiraram ou foram limpos.
    try {
      if (hasSupabaseAuthCookie()) {
        const cached = localStorage.getItem(STORAGE_CACHED_USER_KEY);
        if (cached) {
          const parsed = JSON.parse(cached);
          if (parsed && typeof parsed === 'object' && parsed.id) {
            setUser({
              ...(parsed as UserAccount),
              role: 'student',
              subscriptionPlan: 'free',
              subscriptionStatus: 'inactive',
              subscriptionExpiresAt: undefined
            });
            setIsLoading(false);
          }
        }
      } else {
        localStorage.removeItem(STORAGE_CACHED_USER_KEY);
      }
    } catch { }

    async function initSession() {
      try {
        // 1. Processa código de autenticação OAuth se presente na URL (?code=...)
        if (typeof window !== 'undefined') {
          const urlParams = new URLSearchParams(window.location.search);
          const authCode = urlParams.get('code');
          if (authCode) {
            try {
              const { data: exchangeData, error: exchangeError } = await supabase.auth.exchangeCodeForSession(authCode);
              if (!exchangeError && exchangeData?.session?.user) {
                // Limpa o ?code da barra de endereços mantendo a URL limpa
                const cleanUrl = window.location.pathname + (window.location.hash || '');
                window.history.replaceState({}, document.title, cleanUrl);

                const account = await mapSupabaseUserToAccount(exchangeData.session.user);
                if (isMounted) {
                  setPersistedUser(account);
                  setIsLoading(false);
                  return;
                }
              } else if (exchangeError) {
                console.warn('[AuthContext] Erro ao trocar código OAuth:', exchangeError.message);
              }
            } catch (exchangeErr) {
              console.warn('[AuthContext] Falha na troca do código OAuth:', exchangeErr);
            }
          }
        }

        // 2. Busca a sessão existente com timeout defensivo (imune a Web Lock preso)
        const sessionResponse = await resolveWithTimeout(
          supabase.auth.getSession(),
          AUTH_SESSION_TIMEOUT_MS
        );
        const session = sessionResponse?.data?.session ?? null;

        if (session?.user && isMounted) {
          const account = await mapSupabaseUserToAccount(session.user);
          if (isMounted) setPersistedUser(account);
        } else if (isMounted && sessionResponse !== null) {
          // Só limpa estado quando getSession respondeu sem sessão (não por timeout transitório)
          localStorage.removeItem(STORAGE_CURRENT_USER_KEY);
          setPersistedUser(null);
        }
      } catch {
        if (isMounted) setPersistedUser(null);
      } finally {
        if (isMounted) setIsLoading(false);
      }
    }

    initSession();

    // IMPORTANTE: callback de onAuthStateChange deve ser síncrono (sem await em queries Supabase)
    // para evitar deadlock no Web Lock interno do @supabase/auth-js.
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (session?.user) {
        const sessionUser = session.user;
        if (event !== 'INITIAL_SESSION') {
          if (isMounted) {
            setPersistedUser((prev) =>
              prev && prev.id === sessionUser.id ? prev : buildFallbackAccountFromSessionUser(sessionUser)
            );
            setIsLoading(false);
          }

          setTimeout(() => {
            if (!isMounted) return;
            void mapSupabaseUserToAccount(sessionUser).then((account) => {
              if (isMounted) {
                setPersistedUser(account);
                setIsLoading(false);
              }
            });
          }, 0);
        }
        const uid = sessionUser.id;
        setTimeout(() => {
          migrateGuestAnswersToUser(uid, supabase);
          migrateGuestFlashcardsToUser(uid, supabase);
          migrateGuestAgendaToUser(uid, supabase);
        }, 0);
      } else if (event === 'SIGNED_OUT') {
        if (isMounted) {
          setPersistedUser(null);
          setIsLoading(false);
        }
        localStorage.removeItem(STORAGE_CURRENT_USER_KEY);
        localStorage.removeItem(STORAGE_CACHED_USER_KEY);
      }
    });

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, [supabase, mapSupabaseUserToAccount, setPersistedUser]);

  const login = async (email: string, password: string): Promise<PasswordAuthResult> => {
    const normalizedEmail = email.trim().toLowerCase();

    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: normalizedEmail,
        password
      });

      if (error) {
        if (error.code === 'email_not_confirmed') {
          return { status: 'confirmation-required', email: normalizedEmail };
        }
        return {
          status: 'error',
          message: error.code === 'invalid_credentials'
            ? 'E-mail ou senha inválidos.'
            : 'Não foi possível entrar. Tente novamente em instantes.'
        };
      }

      const sessionUser = data.session?.user;
      if (!sessionUser) {
        return { status: 'error', message: 'Não foi possível iniciar a sessão.' };
      }

      const account = await mapSupabaseUserToAccount(sessionUser);
      setPersistedUser(account);
      setIsLoading(false);
      localStorage.removeItem(STORAGE_CURRENT_USER_KEY);
      migrateGuestAnswersToUser(sessionUser.id, supabase);
      migrateGuestFlashcardsToUser(sessionUser.id, supabase);
      migrateGuestAgendaToUser(sessionUser.id, supabase);
      return { status: 'authenticated' };
    } catch {
      return { status: 'error', message: 'Erro de conexão com o servidor de autenticação.' };
    }
  };

  const loginWithGoogle = async (): Promise<{ success: boolean; message?: string }> => {
    try {
      // Define URL de retorno com prioridade para o domínio de produção oficial
      const canonicalAppUrl = (process.env.NEXT_PUBLIC_APP_URL || 'https://hippocampusresidencia.com.br').replace(/\/$/, '');
      let redirectUrl = canonicalAppUrl;
      if (typeof window !== 'undefined') {
        if (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') {
          redirectUrl = window.location.origin;
        } else {
          redirectUrl = window.location.origin || canonicalAppUrl;
        }
      }

      // Ao logar com Google, direciona o aluno para o Dashboard
      const callbackNext = '/dashboard';
      if (typeof window !== 'undefined') {
        try {
          localStorage.removeItem('pending_checkout_plan');
          sessionStorage.removeItem('pending_checkout_plan');
        } catch { }
      }

      const finalRedirectTo = `${redirectUrl}/auth/callback?next=${encodeURIComponent(callbackNext)}`;

      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: finalRedirectTo
        }
      });

      if (error) {
        return { success: false, message: error.message };
      }

      return { success: true };
    } catch {
      return { success: false, message: 'Falha ao conectar com o serviço de autenticação Google.' };
    }
  };

  const loginWithGoogleIdToken = async (
    idToken: string,
    nonce?: string
  ): Promise<{ success: boolean; message?: string }> => {
    try {
      if (!idToken) {
        return { success: false, message: 'Token de autenticação Google inválido.' };
      }

      if (typeof window !== 'undefined') {
        try {
          localStorage.removeItem('pending_checkout_plan');
          sessionStorage.removeItem('pending_checkout_plan');
        } catch { }
      }

      const { data, error } = await supabase.auth.signInWithIdToken({
        provider: 'google',
        token: idToken,
        ...(nonce ? { nonce } : {})
      });

      if (error) {
        console.error('[Google Auth] signInWithIdToken error:', error.message, error);
        return {
          success: false,
          message:
            process.env.NODE_ENV === 'development'
              ? `Não foi possível autenticar com o Google: ${error.message}`
              : 'Não foi possível autenticar com o Google. Tente novamente.'
        };
      }

      const sessionUser = data.session?.user;
      if (!sessionUser) {
        return { success: false, message: 'Não foi possível iniciar a sessão.' };
      }

      const account = await mapSupabaseUserToAccount(sessionUser);
      setPersistedUser(account);
      setIsLoading(false);
      localStorage.removeItem(STORAGE_CURRENT_USER_KEY);
      migrateGuestAnswersToUser(sessionUser.id, supabase);
      migrateGuestFlashcardsToUser(sessionUser.id, supabase);
      migrateGuestAgendaToUser(sessionUser.id, supabase);
      return { success: true };
    } catch {
      return { success: false, message: 'Falha ao conectar com o serviço de autenticação Google.' };
    }
  };

  const register = async (data: {
    name: string;
    email: string;
    password: string;
    checkoutPlan?: string;
    specialtyTarget?: string;
    college?: string;
    graduationYear?: number;
  }): Promise<PasswordAuthResult> => {
    const normalizedEmail = data.email.trim().toLowerCase();

    const validation = validatePasswordRequirements(data.password);
    if (!validation.isValid) {
      return { status: 'error', message: validation.errorMessage || 'A senha não atende aos requisitos de segurança.' };
    }

    try {
      const safeName = sanitizeProfileDisplayName(data.name);
      if (!safeName) {
        return { status: 'error', message: 'Informe um nome válido.' };
      }

      const { data: res, error } = await supabase.auth.signUp({
        email: normalizedEmail,
        password: data.password,
        options: {
          data: {
            name: safeName,
            specialty_target: data.specialtyTarget || 'Clínica Médica',
            college: data.college || '',
            graduation_year: data.graduationYear || new Date().getFullYear(),
            ...(isPlanId(data.checkoutPlan) && { signup_checkout_plan: data.checkoutPlan })
          }
        }
      });

      const existingAccountMessage =
        'Este e-mail já está cadastrado. Faça login ou recupere sua senha.';

      if (error) {
        if (error.code === 'user_already_exists' || error.code === 'email_exists') {
          return { status: 'error', message: existingAccountMessage };
        }
        return {
          status: 'error',
          message: error.status === 429
            ? 'Aguarde alguns instantes antes de tentar novamente.'
            : 'Não foi possível concluir o cadastro. Revise seus dados e tente novamente.'
        };
      }

      // Quando "Confirm email" está ativo no Supabase, o signUp com e-mail já cadastrado
      // retorna um usuário ofuscado sem erro, com session=null e identities=[].
      if (Array.isArray(res.user?.identities) && res.user.identities.length === 0) {
        return { status: 'error', message: existingAccountMessage };
      }

      if (!res.session) {
        return { status: 'confirmation-required', email: normalizedEmail };
      }

      const account = await mapSupabaseUserToAccount(res.session.user);
      setPersistedUser(account);
      setIsLoading(false);
      return { status: 'authenticated' };
    } catch {
      return { status: 'error', message: 'Falha ao conectar com o serviço de cadastro.' };
    }
  };

  const logout = async () => {
    const currentUserId = user?.id;
    localStorage.removeItem(STORAGE_CURRENT_USER_KEY);
    localStorage.removeItem(STORAGE_CACHED_USER_KEY);
    setPersistedUser(null);

    // Higienização completa de dados sensíveis da conta no navegador (evita vazamento entre contas no mesmo dispositivo)
    if (typeof window !== 'undefined') {
      try {
        if (currentUserId) {
          clearAllSyncJournalsForUser(currentUserId);
          localStorage.removeItem(`bancoresidencia_user_answers_${currentUserId}`);
          localStorage.removeItem(`bancoresidencia_folders_${currentUserId}`);
          localStorage.removeItem(`bancoresidencia_lists_${currentUserId}`);
          localStorage.removeItem(`bancoresidencia_bookmarks_${currentUserId}`);
          localStorage.removeItem(`bancoresidencia_bookmarks_journal_init_${currentUserId}`);
          localStorage.removeItem(`bancoresidencia_folders_journal_init_${currentUserId}`);
          localStorage.removeItem(`bancoresidencia_lists_journal_init_${currentUserId}`);
          localStorage.removeItem(`bancoresidencia_custom_decks_${currentUserId}`);
          localStorage.removeItem(`bancoresidencia_personalized_decks_${currentUserId}`);
          localStorage.removeItem(`bancoresidencia_user_cards_${currentUserId}`);
          localStorage.removeItem(`bancoresidencia_user_card_edits_${currentUserId}`);
          localStorage.removeItem(`bancoresidencia_flashcards_progress_${currentUserId}`);
          localStorage.removeItem(`bancoresidencia_daily_review_logs_${currentUserId}`);
          localStorage.removeItem(`bancoresidencia_last_flashcard_session_${currentUserId}`);
          localStorage.removeItem(`bancoresidencia_last_read_summary_${currentUserId}`);
          localStorage.removeItem(`banco_active_review_session_${currentUserId}`);
          localStorage.removeItem(`bancoresidencia_study_sessions_${currentUserId}`);
          localStorage.removeItem(`bancoresidencia_user_scheduled_tasks_${currentUserId}`);
          localStorage.removeItem(`bancoresidencia_google_events_${currentUserId}`);
          localStorage.removeItem(`bancoresidencia_exported_slots_${currentUserId}`);
          localStorage.removeItem(`bancoresidencia_real_calendar_events_${currentUserId}`);
          localStorage.removeItem(`bancoresidencia_custom_daily_goal_${currentUserId}`);
          localStorage.removeItem(`bancoresidencia_study_timer_state_${currentUserId}`);
          localStorage.removeItem(`user_target_exam_name_${currentUserId}`);
          localStorage.removeItem(`user_target_exam_date_${currentUserId}`);
          for (let i = localStorage.length - 1; i >= 0; i--) {
            const k = localStorage.key(i);
            if (k && k.startsWith(`bancoresidencia_platform_active_time_${currentUserId}_`)) {
              localStorage.removeItem(k);
            }
          }
        }
        localStorage.removeItem('bancoresidencia_user_answers');
        localStorage.removeItem('bancoresidencia_user_answers_guest');
        localStorage.removeItem('br_bookmarked_questions');
        localStorage.removeItem('bancoresidencia_bookmarks_guest');
        localStorage.removeItem('bancoresidencia_folders_guest');
        localStorage.removeItem('bancoresidencia_lists_guest');
        localStorage.removeItem('bancoresidencia_flashcards_progress_v1');
        localStorage.removeItem('bancoresidencia_custom_flashcard_decks');
        localStorage.removeItem('bancoresidencia_personalized_flashcard_decks');
        localStorage.removeItem('bancoresidencia_user_created_flashcards');
        localStorage.removeItem('bancoresidencia_user_created_cards');
        localStorage.removeItem('bancoresidencia_user_card_edits');
        localStorage.removeItem('bancoresidencia_user_created_study_materials');
        localStorage.removeItem('bancoresidencia_daily_review_logs');
        localStorage.removeItem('bancoresidencia_daily_review_logs_v1');
        localStorage.removeItem('bancoresidencia_last_flashcard_session');
        localStorage.removeItem('bancoresidencia_last_read_summary');
        localStorage.removeItem('bancoresidencia_study_sessions');
        localStorage.removeItem('bancoresidencia_study_sessions_guest');
        localStorage.removeItem('bancoresidencia_user_scheduled_tasks');
        localStorage.removeItem('bancoresidencia_user_scheduled_tasks_guest');
        localStorage.removeItem('bancoresidencia_real_calendar_events');
        localStorage.removeItem('bancoresidencia_exported_slots');
        localStorage.removeItem('bancoresidencia_google_calendar_connected');
        localStorage.removeItem('bancoresidencia_google_access_token');
        localStorage.removeItem('bancoresidencia_google_last_sync');
        localStorage.removeItem('bancoresidencia_google_calendar_account');
        localStorage.removeItem('bancoresidencia_study_timer_state');
        localStorage.removeItem('bancoresidencia_study_sessions');
        localStorage.removeItem('bancoresidencia_user_scheduled_tasks');
        localStorage.removeItem('user_target_exam_name');
        localStorage.removeItem('user_target_exam_date');

        // Remove grifos de materiais de estudo vinculados à conta desconectada
        if (currentUserId) {
          const highlightPrefix = `bancoresidencia_study_highlights_user_${currentUserId}_`;
          const keysToRemove: string[] = [];
          for (let i = 0; i < localStorage.length; i++) {
            const k = localStorage.key(i);
            if (k && k.startsWith(highlightPrefix)) {
              keysToRemove.push(k);
            }
          }
          keysToRemove.forEach((k) => localStorage.removeItem(k));
        }
        sessionStorage.removeItem('bancoresidencia_gcal_oauth_state');
      } catch { }
    }

    try {
      await supabase.auth.signOut();
    } catch {
      // ignore
    }
  };

  const updateProfile = async (data: UpdateProfileData): Promise<{ success: boolean; message?: string }> => {
    if (!user) return { success: false, message: 'Usuário não autenticado.' };

    try {
      const updatePayload: Record<string, unknown> = {};
      if (data.name !== undefined) {
        const cleanName = sanitizeProfileDisplayName(data.name);
        if (!cleanName) {
          return { success: false, message: 'Informe um nome válido sem caracteres especiais proibidos.' };
        }
        updatePayload.name = cleanName;
      }
      if (data.specialtyTarget !== undefined) updatePayload.specialty_target = data.specialtyTarget;
      if (data.college !== undefined) updatePayload.college = data.college;
      if (data.graduationYear !== undefined) updatePayload.graduation_year = data.graduationYear;
      if (data.dailyGoal !== undefined) updatePayload.daily_goal = data.dailyGoal;
      if (data.accuracyGoal !== undefined) updatePayload.accuracy_goal = data.accuracyGoal;
      if (data.phone !== undefined) updatePayload.phone = data.phone;
      if (data.state !== undefined) updatePayload.state = data.state;
      if (data.avatarUrl !== undefined) {
        const cleanAvatarUrl = sanitizeProfileAvatarUrl(data.avatarUrl);
        if (cleanAvatarUrl === null) {
          return { success: false, message: 'URL de avatar inválida. Utilize apenas endereços HTTPS seguros.' };
        }
        updatePayload.avatar_url = cleanAvatarUrl;
      }
      if (data.targetExamName !== undefined) updatePayload.target_exam_name = data.targetExamName;
      if (data.targetExamDate !== undefined) updatePayload.target_exam_date = data.targetExamDate;
      if (data.preferences !== undefined) updatePayload.preferences = data.preferences;
      if (data.referralCode !== undefined) updatePayload.referral_code = data.referralCode;
      if (data.referredByCode !== undefined) updatePayload.referred_by_code = data.referredByCode;

      if (Object.keys(updatePayload).length > 0) {
        const { error } = await supabase
          .from('profiles')
          .update(updatePayload)
          .eq('id', user.id);

        if (error) {
          return { success: false, message: error.message };
        }
      }

      if (data.targetExamName || data.targetExamDate) {
        const metadataUpdate: Record<string, string> = {};
        if (data.targetExamName) metadataUpdate.target_exam_name = data.targetExamName;
        if (data.targetExamDate) metadataUpdate.target_exam_date = data.targetExamDate;
        await supabase.auth.updateUser({ data: metadataUpdate }).catch(() => { });
        if (typeof window !== 'undefined') {
          if (data.targetExamName) {
            localStorage.setItem(`user_target_exam_name_${user.id}`, data.targetExamName);
            localStorage.setItem('user_target_exam_name', data.targetExamName);
          }
          if (data.targetExamDate) {
            localStorage.setItem(`user_target_exam_date_${user.id}`, data.targetExamDate);
            localStorage.setItem('user_target_exam_date', data.targetExamDate);
          }
          window.dispatchEvent(new Event('bancoresidencia_target_exam_changed'));
        }
      }

      setPersistedUser((prev) => (prev ? { ...prev, ...data } : null));
      return { success: true, message: 'Perfil atualizado com sucesso!' };
    } catch {
      return { success: false, message: 'Erro ao atualizar dados do perfil.' };
    }
  };

  const updatePassword = async (currentPassword: string, newPassword: string): Promise<{ success: boolean; message?: string }> => {
    if (!user) return { success: false, message: 'Usuário não autenticado.' };

    if (!currentPassword) {
      return { success: false, message: 'Senha atual é obrigatória.' };
    }

    const validation = validatePasswordRequirements(newPassword);
    if (!validation.isValid) {
      return { success: false, message: validation.errorMessage || 'A nova senha não atende aos requisitos de segurança.' };
    }

    try {
      if (user.email) {
        const { error: reauthError } = await supabase.auth.signInWithPassword({
          email: user.email,
          password: currentPassword,
        });
        if (reauthError) {
          return { success: false, message: 'Senha atual incorreta.' };
        }
      }

      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) {
        return { success: false, message: error.message };
      }
      // Encerra todas as outras sessões ativas em outros dispositivos após troca de senha
      await supabase.auth.signOut({ scope: 'others' }).catch(() => { });
      return { success: true, message: 'Senha alterada com sucesso! Outras sessões foram desconectadas.' };
    } catch {
      return { success: false, message: 'Erro ao conectar ao servidor para alterar senha.' };
    }
  };

  const updateAvatar = async (avatarUrl: string): Promise<{ success: boolean; message?: string }> => {
    return updateProfile({ avatarUrl });
  };

  const refreshUser = useCallback(async () => {
    try {
      const { data: { user: currentUser } } = await supabase.auth.getUser();
      if (currentUser) {
        const updated = await mapSupabaseUserToAccount(currentUser);
        setPersistedUser(updated);
      }
    } catch (err) {
      console.error('Erro ao recarregar usuário:', err);
    }
  }, [supabase, mapSupabaseUserToAccount, setPersistedUser]);

  // Revalida perfil/plano entre dispositivos ao retornar à aba ou reconectar rede
  useEffect(() => {
    if (typeof window === 'undefined' || !user?.id) return;
    let lastProfileRefresh = Date.now();

    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastProfileRefresh >= 60000) {
        lastProfileRefresh = Date.now();
        refreshUser();
      }
    };

    const handleOnline = () => {
      lastProfileRefresh = Date.now();
      refreshUser();
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('online', handleOnline);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('online', handleOnline);
    };
  }, [user?.id, refreshUser]);

  const isAdmin = Boolean(
    user &&
    (user.role === 'admin' ||
      user.role === 'curator' ||
      user.role === 'curador' ||
      user.role === 'superadmin')
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: !!user,
        isAdmin,
        isLoading,
        login,
        loginWithGoogle,
        loginWithGoogleIdToken,
        register,
        logout,
        updateProfile,
        updatePassword,
        updateAvatar,
        refreshUser
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth deve ser utilizado dentro de um AuthProvider');
  }
  return context;
};
