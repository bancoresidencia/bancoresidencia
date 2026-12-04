import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { verifyStudentSession } from '@/lib/supabase/studentAuth';
import { getSupabaseAdmin } from '@/lib/supabase/adminClient';
import { isRateLimited } from '@/lib/rateLimiter';
import { recordAuditEvent } from '@/lib/audit';
import { extractTrustedClientIpFromHeaders } from '@/utils/security';

/**
 * GET /api/account/reactivate
 * Consulta se a conta autenticada está pendente de exclusão (dentro da carência de 30 dias).
 */
export async function GET(req: NextRequest) {
  try {
    const { user, authorized } = await verifyStudentSession(req, { allowSoftDeleted: true });
    if (!authorized || !user) {
      return NextResponse.json({ error: 'Sessão inválida.' }, { status: 401 });
    }

    const { data: profile, error } = await getSupabaseAdmin()
      .from('profiles')
      .select('deleted_at, deletion_scheduled_for')
      .eq('id', user.id)
      .maybeSingle();

    if (error || !profile) {
      return NextResponse.json({ pendingDeletion: false });
    }

    const pendingDeletion = Boolean(profile.deleted_at);
    const expired =
      Boolean(profile.deletion_scheduled_for) &&
      Date.parse(profile.deletion_scheduled_for) <= Date.now();

    return NextResponse.json({
      pendingDeletion,
      expired,
      deletedAt: profile.deleted_at,
      deletionScheduledFor: profile.deletion_scheduled_for,
    });
  } catch {
    return NextResponse.json({ error: 'Não foi possível consultar o status da conta.' }, { status: 500 });
  }
}

/**
 * POST /api/account/reactivate
 * Cancela a exclusão e reativa a conta durante a janela de carência de 30 dias.
 * Aceita:
 *  - Token de cancelamento enviado no e-mail ({ token })
 *  - Ou sessão autenticada do próprio usuário ({})
 */
export async function POST(req: NextRequest) {
  try {
    const clientIp = extractTrustedClientIpFromHeaders(req.headers);
    if (await isRateLimited('account_reactivate_ip', clientIp, 10, 3600)) {
      return NextResponse.json(
        { error: 'Muitas tentativas de reativação em pouco tempo. Aguarde antes de tentar novamente.' },
        { status: 429, headers: { 'Retry-After': '3600' } }
      );
    }

    const body = (await req.json().catch(() => ({}))) as { token?: unknown };
    const rawToken = typeof body.token === 'string' ? body.token.trim() : '';
    const db = getSupabaseAdmin();

    let targetUserId: string | null = null;
    let scheduledFor: string | null = null;

    if (rawToken) {
      if (rawToken.length < 32 || rawToken.length > 128) {
        return NextResponse.json({ error: 'Link de cancelamento inválido ou expirado.' }, { status: 400 });
      }
      const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
      const { data: profile } = await db
        .from('profiles')
        .select('id, deleted_at, deletion_scheduled_for')
        .eq('deletion_cancel_token_hash', tokenHash)
        .maybeSingle();

      if (!profile || !profile.deleted_at) {
        return NextResponse.json(
          { error: 'Link de cancelamento inválido, já utilizado ou expirado.' },
          { status: 404 }
        );
      }
      targetUserId = profile.id;
      scheduledFor = profile.deletion_scheduled_for;
    } else {
      const { user, authorized } = await verifyStudentSession(req, { allowSoftDeleted: true });
      if (!authorized || !user) {
        return NextResponse.json(
          { error: 'Faça login novamente para confirmar a reativação da sua conta.' },
          { status: 401 }
        );
      }

      const { data: profile } = await db
        .from('profiles')
        .select('id, deleted_at, deletion_scheduled_for')
        .eq('id', user.id)
        .maybeSingle();

      if (!profile?.deleted_at) {
        return NextResponse.json({
          success: true,
          message: 'Sua conta já está ativa.',
        });
      }

      targetUserId = profile.id;
      scheduledFor = profile.deletion_scheduled_for;
    }

    if (scheduledFor && Date.parse(scheduledFor) <= Date.now()) {
      return NextResponse.json(
        {
          error:
            'O prazo de carência de 30 dias já foi encerrado. Caso ainda possua período Premium vigente, entre em contato pelo WhatsApp de suporte com seu comprovante e dados pessoais.',
        },
        { status: 410 }
      );
    }

    const { error: updateErr } = await db
      .from('profiles')
      .update({
        deleted_at: null,
        deletion_scheduled_for: null,
        deletion_cancel_token_hash: null,
      })
      .eq('id', targetUserId);

    if (updateErr) {
      return NextResponse.json(
        { error: 'Não foi possível reativar sua conta no momento.' },
        { status: 500 }
      );
    }

    await recordAuditEvent({
      userId: targetUserId,
      userRole: 'student',
      action: 'LGPD_SOFT_DELETE_CANCELLED',
      entityType: 'user',
      entityId: targetUserId || 'unknown',
      newValues: {
        reactivated_at: new Date().toISOString(),
        method: rawToken ? 'email_token' : 'login_confirmation',
      },
      reason: 'Cancelamento de exclusão e reativação de conta dentro da carência LGPD',
      ipAddress: clientIp,
      userAgent: req.headers.get('user-agent'),
    }).catch(() => {});

    return NextResponse.json({
      success: true,
      message: 'Exclusão cancelada! Sua conta e todo o seu histórico foram reativados com sucesso.',
    });
  } catch {
    return NextResponse.json(
      { error: 'Erro interno ao tentar reativar a conta.' },
      { status: 500 }
    );
  }
}
