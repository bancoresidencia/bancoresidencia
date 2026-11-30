import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { verifyStudentSession } from '@/lib/supabase/studentAuth';
import { getSupabaseAdmin } from '@/lib/supabase/adminClient';
import { extractTrustedClientIp } from '@/utils/security';
import { LEGAL_VERSIONS } from '@/config/legal';

/**
 * POST /api/account/consent
 * Registra prova jurídica de aceite dos Termos de Uso, Política de Privacidade
 * e declaração de maioridade/supervisão legal (LGPD Art. 7º, VI).
 */
export async function POST(req: NextRequest) {
  try {
    const { user, authorized } = await verifyStudentSession(req);
    if (!authorized || !user) {
      return NextResponse.json({ error: 'Sessão inválida.' }, { status: 401 });
    }

    const body = (await req.json().catch(() => ({}))) as {
      isAdultOrSupervised?: unknown;
    };
    const isAdultOrSupervised = body.isAdultOrSupervised !== false;
    const now = new Date().toISOString();
    const clientIp = extractTrustedClientIp(req);
    const userAgent = (req.headers.get('user-agent') || '').slice(0, 300);
    const emailHash = crypto
      .createHash('sha256')
      .update((user.email || user.id).toLowerCase().trim())
      .digest('hex');

    const db = getSupabaseAdmin();

    await db
      .from('profiles')
      .update({
        terms_version: LEGAL_VERSIONS.terms,
        terms_accepted_at: now,
        is_adult_or_supervised: isAdultOrSupervised,
      })
      .eq('id', user.id);

    await db.from('legal_consents').insert({
      user_id: user.id,
      user_email_hash: emailHash,
      terms_version: LEGAL_VERSIONS.terms,
      privacy_version: LEGAL_VERSIONS.privacy,
      is_adult_or_supervised: isAdultOrSupervised,
      accepted_ip: clientIp,
      user_agent: userAgent,
      accepted_at: now,
    });

    return NextResponse.json({
      success: true,
      termsVersion: LEGAL_VERSIONS.terms,
      acceptedAt: now,
    });
  } catch {
    return NextResponse.json(
      { error: 'Não foi possível registrar o aceite dos termos.' },
      { status: 500 }
    );
  }
}
