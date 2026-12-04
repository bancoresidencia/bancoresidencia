/**
 * Serviço server-only de envio de e-mails transacionais via Resend REST API.
 * Sem dependências externas adicionais; falha de forma segura caso RESEND_API_KEY não esteja configurada.
 */

import { LEGAL_ENTITY, LEGAL_VERSIONS } from '@/config/legal';

interface SendDeletionEmailParams {
  to: string;
  userName?: string | null;
  cancelUrl: string;
  scheduledDeletionDateIso: string;
}

export interface EmailDispatchResult {
  sent: boolean;
  skippedReason?: string;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export async function sendAccountDeletionConfirmationEmail(
  params: SendDeletionEmailParams
): Promise<EmailDispatchResult> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) {
    return { sent: false, skippedReason: 'RESEND_API_KEY_NOT_CONFIGURED' };
  }

  const from =
    process.env.RESEND_FROM_EMAIL?.trim() ||
    `${LEGAL_ENTITY.brandName} <${LEGAL_ENTITY.supportEmail}>`;

  const formattedDate = new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'long',
    timeZone: 'America/Sao_Paulo',
  }).format(new Date(params.scheduledDeletionDateIso));

  let validatedCancelUrl: string;
  try {
    const parsedUrl = new URL(params.cancelUrl);
    if (parsedUrl.protocol !== 'https:' && !(process.env.NODE_ENV !== 'production' && parsedUrl.protocol === 'http:')) {
      return { sent: false, skippedReason: 'INVALID_CANCEL_URL_PROTOCOL' };
    }
    validatedCancelUrl = parsedUrl.toString();
  } catch {
    return { sent: false, skippedReason: 'INVALID_CANCEL_URL' };
  }

  const safeName = escapeHtml((params.userName || 'Estudante').trim().slice(0, 80));
  const safeCancelUrl = escapeHtml(validatedCancelUrl);

  const html = `
    <div style="font-family: Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; max-width: 580px; margin: 0 auto; padding: 24px; color: #18181b; background: #ffffff;">
      <h1 style="font-size: 20px; font-weight: 800; margin: 0 0 12px;">Confirmação de solicitação de exclusão de conta</h1>
      <p style="font-size: 14px; line-height: 1.6; color: #3f3f46;">
        Olá, <strong>${safeName}</strong>. Recebemos o seu pedido de exclusão da conta no <strong>${LEGAL_ENTITY.brandName}</strong>.
      </p>
      <p style="font-size: 14px; line-height: 1.6; color: #3f3f46;">
        Sua conta foi bloqueada imediatamente e todas as sessões ativas foram encerradas. Seus dados permanecerão reservados durante o período de carência de <strong>${LEGAL_VERSIONS.deletionGraceDays} dias</strong> (até <strong>${escapeHtml(formattedDate)}</strong>), após o qual serão excluídos definitivamente, mantendo apenas o que a legislação brasileira (LGPD e Marco Civil da Internet) exige.
      </p>
      <div style="margin: 24px 0; text-align: center;">
        <a href="${safeCancelUrl}" style="display: inline-block; padding: 12px 22px; background: #1d4ed8; color: #ffffff; text-decoration: none; border-radius: 10px; font-size: 14px; font-weight: 700;">
          Cancelar exclusão e reativar minha conta
        </a>
      </div>
      <p style="font-size: 13px; line-height: 1.6; color: #52525b;">
        Você também pode cancelar a exclusão fazendo login novamente na plataforma antes de ${escapeHtml(formattedDate)} e confirmando a reativação.
      </p>
      <p style="font-size: 12px; line-height: 1.6; color: #71717a; border-top: 1px solid #e4e4e7; padding-top: 16px; margin-top: 24px;">
        <strong>Importante sobre período Premium remanescente:</strong> se a exclusão definitiva ocorrer e ainda houver período pago vigente quando você retornar à plataforma, entre em contato pelo WhatsApp oficial de suporte (${LEGAL_ENTITY.whatsappSupportDisplay}) com seu comprovante de pagamento e dados pessoais.<br /><br />
        ${LEGAL_ENTITY.companyName} — CNPJ ${LEGAL_ENTITY.cnpj} • ${LEGAL_ENTITY.supportEmail}
      </p>
    </div>
  `.trim();

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [params.to],
        subject: `Solicitação de exclusão de conta — ${LEGAL_ENTITY.brandName}`,
        html,
      }),
    });

    if (!res.ok) {
      return { sent: false, skippedReason: `RESEND_HTTP_${res.status}` };
    }

    return { sent: true };
  } catch {
    return { sent: false, skippedReason: 'RESEND_NETWORK_ERROR' };
  }
}
