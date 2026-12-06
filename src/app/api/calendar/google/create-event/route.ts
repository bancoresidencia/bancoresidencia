import { NextRequest, NextResponse } from 'next/server';
import { verifyStudentSession } from '@/lib/supabase/studentAuth';
import { safeErrorMessage } from '@/utils/security';
import {
  getValidGoogleAccessToken,
  createGoogleCalendarEvent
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
    const { title, startTime, endTime, description, location, date } = body;

    if (!title || !startTime || !endTime) {
      return NextResponse.json(
        { error: 'Campos "title", "startTime" e "endTime" são obrigatórios.' },
        { status: 400 }
      );
    }

    const accessToken = await getValidGoogleAccessToken(user.id);
    const createdEvent = await createGoogleCalendarEvent(accessToken, {
      title,
      startTime,
      endTime,
      description: description || '',
      location,
      date
    });

    return NextResponse.json({
      success: true,
      event: createdEvent
    });
  } catch (err: unknown) {
    console.error('[GoogleCalendarCreateEvent] Erro:', err);
    return NextResponse.json(
      { error: safeErrorMessage(err, 'Falha ao criar evento no Google Calendar.') },
      { status: 500 }
    );
  }
}
