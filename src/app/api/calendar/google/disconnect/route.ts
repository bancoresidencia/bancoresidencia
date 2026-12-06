import { NextRequest, NextResponse } from 'next/server';
import { verifyStudentSession } from '@/lib/supabase/studentAuth';
import { getSupabaseAdmin } from '@/lib/supabase/adminClient';
import { safeErrorMessage } from '@/utils/security';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const auth = await verifyStudentSession(req);
    if (!auth.authorized || !auth.user) {
      return NextResponse.json({ error: auth.error || 'Não autorizado.' }, { status: auth.status || 401 });
    }
    const user = auth.user;

    const supabaseAdmin = getSupabaseAdmin();
    await supabaseAdmin
      .from('user_calendar_integrations')
      .delete()
      .eq('user_id', user.id)
      .eq('provider', 'google');

    return NextResponse.json({
      success: true,
      message: 'Google Agenda desconectado com sucesso.'
    });
  } catch (err: unknown) {
    console.error('[GoogleCalendarDisconnect] Erro:', err);
    return NextResponse.json(
      { error: safeErrorMessage(err, 'Falha ao desconectar Google Agenda.') },
      { status: 500 }
    );
  }
}
