import { NextRequest, NextResponse } from 'next/server';
import { verifyStudentSession } from '@/lib/supabase/studentAuth';
import { getPublicStudentProfile } from '@/services/rankingService';

export const dynamic = 'force-dynamic';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ studentId: string }> },
) {
  try {
    const auth = await verifyStudentSession(req);
    if (!auth.authorized || !auth.user) {
      return NextResponse.json(
        { success: false, error: 'Faça login para visualizar perfis da comunidade.' },
        { status: 401 },
      );
    }

    const { studentId } = await context.params;
    const handle = decodeURIComponent(studentId ?? '').trim().slice(0, 80);
    if (!handle) {
      return NextResponse.json({ success: false, error: 'Identificador inválido.' }, { status: 400 });
    }

    const profile = await getPublicStudentProfile(handle, auth.user.id);
    if (!profile) {
      return NextResponse.json(
        { success: false, error: 'Este perfil é privado ou não está disponível no momento.' },
        { status: 404 },
      );
    }

    return NextResponse.json(
      { success: true, profile },
      { headers: { 'Cache-Control': 'private, no-store' } },
    );
  } catch (err: unknown) {
    console.error('[API Public Profile]', err instanceof Error ? err.message : 'Erro interno');
    return NextResponse.json(
      { success: false, error: 'Não foi possível carregar o perfil do estudante.' },
      { status: 503 },
    );
  }
}
