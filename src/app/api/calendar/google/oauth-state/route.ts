import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { verifyStudentSession } from '@/lib/supabase/studentAuth';
import { signCalendarOAuthState } from '@/services/googleCalendarServerService';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const auth = await verifyStudentSession(req);
    if (!auth.authorized || !auth.user) {
      return NextResponse.json({ error: auth.error || 'Não autorizado.' }, { status: auth.status || 401 });
    }
    const user = auth.user;

    const body = await req.json().catch(() => ({}));
    const mode = body?.mode === 'popup' ? 'popup' : 'redirect';
    const nonce = crypto.randomBytes(16).toString('hex');
    const state = `${mode}:${nonce}`;
    const signedCookie = signCalendarOAuthState(user.id, state);

    const res = NextResponse.json({ state });
    res.cookies.set('br_gcal_oauth_state', signedCookie, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 600,
      path: '/'
    });
    return res;
  } catch {
    return NextResponse.json({ error: 'Falha ao iniciar estado OAuth.' }, { status: 500 });
  }
}
