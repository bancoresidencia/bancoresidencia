import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { verifyStudentSession } from '@/lib/supabase/studentAuth';
import { getSupabaseAdmin } from '@/lib/supabase/adminClient';
import { createClient } from '@/lib/supabase/server';
import { isRateLimited } from '@/lib/rateLimiter';
import { recordAuditEvent } from '@/lib/audit';
import { extractTrustedClientIpFromHeaders } from '@/utils/security';
import { LEGAL_ENTITY, LEGAL_VERSIONS } from '@/config/legal';
import { sendAccountDeletionConfirmationEmail } from '@/services/resendEmailService';

/**
 * POST /api/account/delete
 * Executa Soft Delete (LGPD):
 * 1. Marca deleted_at e deletion_scheduled_for (+30 dias) em profiles
 * 2. Gera token seguro de cancelamento (salvo apenas como hash SHA-256)
 * 3. Encerra todas as sessões ativas do usuário
 * 4. Envia e-mail de confirmação via Resend com link de cancelamento
 */
export async function POST(req: NextRequest) {
  try {
    const { user, authorized, status, error: authError } = await verifyStudentSession(req);
    if (!authorized || !user) {
      return NextResponse.json(
        { error: authError || 'Sessão inválida. Faça login novamente.' },
        { status: status || 401 }
      );
    }

    if (await isRateLimited('account_delete', user.id, 3, 3600)) {
      return NextResponse.json(
        { error: 'Muitas solicitações de exclusão em pouco tempo. Aguarde antes de tentar novamente.' },
        { status: 429, headers: { 'Retry-After': '3600' } }
      );
    }

    const body = (await req.json().catch(() => ({}))) as { confirmText?: unknown };
    const confirmText = typeof body.confirmText === 'string' ? body.confirmText.trim().toUpperCase() : '';
    if (confirmText !== 'EXCLUIR') {
      return NextResponse.json(
        { error: 'Para confirmar a exclusão da conta, digite EXCLUIR.' },
        { status: 400 }
      );
    }

    const db = getSupabaseAdmin();
    const now = new Date();
    const scheduledFor = new Date(
      now.getTime() + LEGAL_VERSIONS.deletionGraceDays * 24 * 60 * 60 * 1000
    );

    const rawCancelToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(rawCancelToken).digest('hex');

    const { data: profile } = await db
      .from('profiles')
      .select('name, email, deleted_at')
      .eq('id', user.id)
      .maybeSingle();

    if (profile?.deleted_at) {
      return NextResponse.json(
        { error: 'Esta conta já possui uma solicitação de exclusão ativa.' },
        { status: 409 }
      );
    }

    const { error: updateErr } = await db
      .from('profiles')
      .update({
        deleted_at: now.toISOString(),
        deletion_scheduled_for: scheduledFor.toISOString(),
        deletion_cancel_token_hash: tokenHash,
        ranking_opt_out: true,
        public_profile_enabled: false,
      })
      .eq('id', user.id);

    if (updateErr) {
      return NextResponse.json(
        { error: 'Não foi possível registrar a solicitação de exclusão. Tente novamente.' },
        { status: 500 }
      );
    }

    // Auditoria canônica sem PII direta
    await recordAuditEvent({
      userId: user.id,
      userRole: 'student',
      action: 'LGPD_SOFT_DELETE_REQUESTED',
      entityType: 'user',
      entityId: user.id,
      newValues: {
        deleted_at: now.toISOString(),
        deletion_scheduled_for: scheduledFor.toISOString(),
        grace_days: LEGAL_VERSIONS.deletionGraceDays,
      },
      reason: 'Solicitação de exclusão de conta (LGPD Art. 18, VI)',
      ipAddress: extractTrustedClientIpFromHeaders(req.headers),
      userAgent: req.headers.get('user-agent'),
    }).catch(() => {});

    // Envia e-mail de confirmação com link de cancelamento (via Resend)
    const appOrigin = (process.env.NEXT_PUBLIC_APP_URL || LEGAL_ENTITY.siteUrl).replace(/\/$/, '');
    const cancelUrl = `${appOrigin}/reativar-conta?token=${encodeURIComponent(rawCancelToken)}`;
    const recipientEmail = user.email || profile?.email || null;

    let emailSent = false;
    if (recipientEmail) {
      const dispatch = await sendAccountDeletionConfirmationEmail({
        to: recipientEmail,
        userName: profile?.name || (user.user_metadata?.name as string | undefined),
        cancelUrl,
        scheduledDeletionDateIso: scheduledFor.toISOString(),
      });
      emailSent = dispatch.sent;
    }

    // Encerra todas as sessões ativas (global + cookies locais)
    try {
      await db.auth.admin.signOut(user.id, 'global');
    } catch {
      // Fallback para signOut local abaixo
    }
    try {
      const supabaseServer = await createClient();
      await supabaseServer.auth.signOut();
    } catch {
      // Ignora erro de limpeza local
    }

    return NextResponse.json({
      success: true,
      deletedAt: now.toISOString(),
      deletionScheduledFor: scheduledFor.toISOString(),
      graceDays: LEGAL_VERSIONS.deletionGraceDays,
      emailSent,
      message: `Sua conta foi bloqueada e agendada para exclusão definitiva em ${LEGAL_VERSIONS.deletionGraceDays} dias. Você pode cancelar a exclusão fazendo login novamente ou clicando no link enviado por e-mail.`,
    });
  } catch {
    return NextResponse.json(
      { error: 'Erro interno ao processar a exclusão da conta.' },
      { status: 500 }
    );
  }
}
