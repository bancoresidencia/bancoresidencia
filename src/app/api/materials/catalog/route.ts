import { NextRequest, NextResponse } from 'next/server';
import { getMaterialsCatalog } from '@/services/materialsCatalogService';
import { verifyStudentSession } from '@/lib/supabase/studentAuth';
import { isRateLimited } from '@/lib/rateLimiter';
import { safeErrorMessage } from '@/utils/security';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const auth = await verifyStudentSession(req);
    if (!auth.authorized || !auth.user) {
      return NextResponse.json(
        { success: false, error: auth.error || 'Acesso não autorizado.' },
        { status: auth.status || 401 }
      );
    }

    if (await isRateLimited('materials_catalog_user', auth.user.id, 30, 60)) {
      return NextResponse.json(
        { success: false, error: 'Muitas consultas ao catálogo de materiais. Aguarde um instante.' },
        { status: 429, headers: { 'Retry-After': '60' } }
      );
    }

    const catalog = await getMaterialsCatalog();
    return NextResponse.json({
      success: true,
      ...catalog
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { success: false, error: safeErrorMessage(err, 'Erro ao carregar catálogo de materiais.') },
      { status: 500 }
    );
  }
}
