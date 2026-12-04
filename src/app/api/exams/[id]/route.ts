import { NextRequest, NextResponse } from 'next/server';
import { getCertifiedExamById } from '@/services/certifiedExamsService';
import { verifyStudentSession } from '@/lib/supabase/studentAuth';
import { getSupabaseAdmin } from '@/lib/supabase/adminClient';
import { isRateLimited } from '@/lib/rateLimiter';
import { hasActiveProOrAdminAccess } from '@/lib/serverQuestionCache';

export const dynamic = 'force-dynamic';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(
  request: NextRequest,
  context: RouteContext
) {
  try {
    const auth = await verifyStudentSession(request);
    if (!auth.authorized || !auth.user) {
      return NextResponse.json(
        { success: false, error: auth.error || 'Faça login para acessar os cadernos oficiais.' },
        { status: auth.status || 401 }
      );
    }

    const [minuteLimited, dailyLimited, profileRes] = await Promise.all([
      isRateLimited('exams_detail_min', auth.user.id, 20, 60),
      isRateLimited('exams_detail_day', auth.user.id, 100, 86400),
      getSupabaseAdmin()
        .from('profiles')
        .select('role, subscription_plan, subscription_status, subscription_expires_at')
        .eq('id', auth.user.id)
        .maybeSingle()
    ]);

    if (minuteLimited || dailyLimited) {
      return NextResponse.json(
        { success: false, error: 'Limite de acesso aos cadernos oficiais atingido. Aguarde antes de continuar.' },
        { status: 429, headers: { 'Retry-After': dailyLimited ? '3600' : '60' } }
      );
    }

    if (!hasActiveProOrAdminAccess(profileRes.data)) {
      return NextResponse.json(
        { success: false, error: 'Cadernos oficiais completos disponíveis exclusivamente para assinantes Pro ou Premium.' },
        { status: 403 }
      );
    }

    const { id } = await context.params;

    if (!id || typeof id !== 'string') {
      return NextResponse.json(
        { success: false, error: 'Identificador do caderno não informado.' },
        { status: 400 }
      );
    }

    const exam = getCertifiedExamById(id);

    if (!exam) {
      return NextResponse.json(
        { success: false, error: `Caderno oficial com identificador '${id}' não encontrado.` },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      exam
    });
  } catch (error) {
    console.error('[/api/exams/[id]] Erro ao carregar caderno oficial:', error);
    return NextResponse.json(
      { success: false, error: 'Falha interna ao recuperar dados do caderno oficial.' },
      { status: 500 }
    );
  }
}
