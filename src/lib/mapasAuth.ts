import { NextRequest, NextResponse } from 'next/server';
import { verifyStudentSession } from '@/lib/supabase/studentAuth';
import { getSupabaseAdmin } from '@/lib/supabase/adminClient';
import { isRateLimited } from '@/lib/rateLimiter';
import { hasActiveProOrAdminAccess } from '@/lib/serverQuestionCache';
import { RECURRENCE_MODALIDADES, type RecurrenceModalidade } from '@/types/recurrenceMap';

export interface AuthorizedMapasContext {
  userId: string;
}

export async function authorizeMapasSubscriberRequest(
  req: NextRequest,
  rateScope: string
): Promise<{ context?: AuthorizedMapasContext; errorResponse?: NextResponse }> {
  const auth = await verifyStudentSession(req);
  if (!auth.authorized || !auth.user) {
    return {
      errorResponse: NextResponse.json(
        { success: false, error: auth.error || 'Acesso não autorizado.' },
        { status: auth.status || 401 }
      )
    };
  }

  const [minuteLimited, dailyLimited, profileRes] = await Promise.all([
    isRateLimited(`${rateScope}_min`, auth.user.id, 60, 60),
    isRateLimited(`${rateScope}_day`, auth.user.id, 1200, 86400),
    getSupabaseAdmin()
      .from('profiles')
      .select('role, subscription_plan, subscription_status, subscription_expires_at')
      .eq('id', auth.user.id)
      .maybeSingle()
  ]);

  if (minuteLimited || dailyLimited) {
    return {
      errorResponse: NextResponse.json(
        { success: false, error: 'Limite de consultas ao Mapa de Recorrência atingido. Aguarde.' },
        { status: 429, headers: { 'Retry-After': dailyLimited ? '3600' : '60' } }
      )
    };
  }

  if (!hasActiveProOrAdminAccess(profileRes.data)) {
    return {
      errorResponse: NextResponse.json(
        {
          success: false,
          error: 'Aba Mapas de Recorrência exclusiva para assinantes Pro ou Premium.'
        },
        { status: 403 }
      )
    };
  }

  return { context: { userId: auth.user.id } };
}

export function parseRecurrenceModalidade(raw: string | null): RecurrenceModalidade {
  if (!raw) return 'ALL';
  const trimmed = raw.trim();
  const match = RECURRENCE_MODALIDADES.find((m) => m === trimmed);
  return match ?? 'ALL';
}

export function parseYearParam(raw: string | null): number | null {
  if (!raw) return null;
  const parsed = Number.parseInt(raw.trim(), 10);
  if (!Number.isFinite(parsed) || parsed < 1990 || parsed > 2100) return null;
  return parsed;
}
