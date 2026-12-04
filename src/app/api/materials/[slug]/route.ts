import { NextRequest, NextResponse } from 'next/server';
import { getMaterialDetailBySlug } from '@/services/materialsCatalogService';
import { verifyStudentSession } from '@/lib/supabase/studentAuth';
import { getSupabaseAdmin } from '@/lib/supabase/adminClient';
import { isRateLimited } from '@/lib/rateLimiter';
import { hasActiveProOrAdminAccess } from '@/lib/serverQuestionCache';
import { injectZeroWidthWatermark } from '@/utils/watermark';
import { safeErrorMessage } from '@/utils/security';

export const dynamic = 'force-dynamic';

interface RouteContext {
  params: Promise<{ slug: string }>;
}

export async function GET(req: NextRequest, context: RouteContext) {
  try {
    const auth = await verifyStudentSession(req);
    if (!auth.authorized || !auth.user) {
      return NextResponse.json(
        { success: false, error: auth.error || 'Acesso não autorizado.' },
        { status: auth.status || 401 }
      );
    }

    const [minuteLimited, dailyLimited, profileRes] = await Promise.all([
      isRateLimited('materials_detail_min', auth.user.id, 15, 60),
      isRateLimited('materials_detail_day', auth.user.id, 100, 86400),
      getSupabaseAdmin()
        .from('profiles')
        .select('role, subscription_plan, subscription_status, subscription_expires_at')
        .eq('id', auth.user.id)
        .maybeSingle()
    ]);

    if (minuteLimited || dailyLimited) {
      return NextResponse.json(
        { success: false, error: 'Limite de acesso aos materiais atingido. Aguarde antes de continuar.' },
        { status: 429, headers: { 'Retry-After': dailyLimited ? '3600' : '60' } }
      );
    }

    if (!hasActiveProOrAdminAccess(profileRes.data)) {
      return NextResponse.json(
        { success: false, error: 'Acesso completo aos materiais teóricos exclusivo para assinantes Pro ou Premium.' },
        { status: 403 }
      );
    }

    const { slug } = await context.params;
    const cleanSlug = decodeURIComponent(slug || '').trim();

    if (!cleanSlug || cleanSlug.length > 240 || !/^[a-z0-9_-]+$/i.test(cleanSlug)) {
      return NextResponse.json({ success: false, error: 'Invalid material slug' }, { status: 400 });
    }

    const detail = await getMaterialDetailBySlug(cleanSlug);
    if (!detail) {
      return NextResponse.json({ success: false, error: 'Material focus not found' }, { status: 404 });
    }

    const watermarkedDetail = {
      ...detail,
      summaryMarkdown: detail.summaryMarkdown
        ? injectZeroWidthWatermark(detail.summaryMarkdown, auth.user.id)
        : detail.summaryMarkdown,
      bookMarkdown: detail.bookMarkdown
        ? injectZeroWidthWatermark(detail.bookMarkdown, auth.user.id)
        : detail.bookMarkdown
    };

    return NextResponse.json({
      success: true,
      material: watermarkedDetail
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { success: false, error: safeErrorMessage(err, 'Erro ao carregar material de estudo.') },
      { status: 500 }
    );
  }
}
