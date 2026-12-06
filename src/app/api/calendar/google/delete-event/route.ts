import { NextRequest, NextResponse } from 'next/server';
import { verifyStudentSession } from '@/lib/supabase/studentAuth';
import { safeErrorMessage } from '@/utils/security';
import {
  getValidGoogleAccessToken,
  deleteGoogleCalendarEvent
} from '@/services/googleCalendarServerService';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const auth = await verifyStudentSession(req);
    if (!auth.authorized || !auth.user) {
      return NextResponse.json({ error: auth.error || 'Não autorizado.' }, { status: auth.status || 401 });
    }
    const user = auth.user;

    const body = await req.json();
    const { eventId } = body;

    if (!eventId) {
      return NextResponse.json(
        { error: 'Parâmetro "eventId" é obrigatório.' },
        { status: 400 }
      );
    }

    const accessToken = await getValidGoogleAccessToken(user.id);
    await deleteGoogleCalendarEvent(accessToken, eventId);

    return NextResponse.json({
      success: true,
      message: 'Evento excluído do Google Agenda com sucesso.'
    });
  } catch (err: unknown) {
    console.error('[GoogleCalendarDeleteEvent] Erro:', err);
    return NextResponse.json(
      { error: safeErrorMessage(err, 'Falha ao excluir evento no Google Calendar.') },
      { status: 500 }
    );
  }
}
