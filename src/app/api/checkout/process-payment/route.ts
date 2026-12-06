import nodeCrypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { verifyStudentSession } from '@/lib/supabase/studentAuth';
import { getPaymentService } from '@/lib/mercadopago';
import { getSupabaseAdmin } from '@/lib/supabase/adminClient';
import { isPlanId } from '@/config/plans';
import { getEffectivePlan } from '@/services/planPricingService';
import { normalizeReferralCode } from '@/config/ambassadorConfig';
import { validateBackendReferralCoupon } from '@/services/ambassadorService';
import { synchronizePayment } from '@/services/paymentFulfillmentService';
import { isRateLimited } from '@/lib/rateLimiter';
import { extractTrustedClientIp } from '@/utils/security';
import {
  CHECKOUT_RATE_LIMIT_IP_MAX,
  CHECKOUT_RATE_LIMIT_USER_MAX,
  CHECKOUT_RATE_LIMIT_WINDOW_S,
  sanitizeMeliSessionId,
  validateCheckoutIdentification
} from '@/utils/checkoutSecurity';

import { checkoutOrderId } from '@/utils/checkoutOrderId';

export async function POST(req: NextRequest) {
  try {
    // 1. Validar autenticação do usuário e bloqueio de conta em exclusão LGPD
    const auth = await verifyStudentSession(req);
    if (!auth.authorized || !auth.user) {
      return NextResponse.json(
        { error: auth.error || 'Usuário não autenticado. Faça login para continuar.' },
        { status: auth.status || 401 }
      );
    }
    const user = auth.user;

    // 1.1 Blindagem anti-card-testing: rate limiting persistente por usuário e por IP (fallback em memória, nunca fail-open)
    const clientIp = extractTrustedClientIp(req);
    const [userLimited, ipLimited] = await Promise.all([
      isRateLimited('checkout_user', user.id, CHECKOUT_RATE_LIMIT_USER_MAX, CHECKOUT_RATE_LIMIT_WINDOW_S, 'memory'),
      isRateLimited('checkout_ip', clientIp, CHECKOUT_RATE_LIMIT_IP_MAX, CHECKOUT_RATE_LIMIT_WINDOW_S, 'memory'),
    ]);
    if (userLimited || ipLimited) {
      return NextResponse.json(
        {
          error: 'Muitas tentativas de pagamento em pouco tempo. Por segurança, aguarde alguns minutos antes de tentar novamente.',
          success: false
        },
        { status: 429, headers: { 'Retry-After': '120' } }
      );
    }

    const body = await req.json();
    const { planId, paymentData, couponCode } = body;

    if (!isPlanId(planId)) {
      return NextResponse.json(
        { error: 'Plano inválido selecionado.' },
        { status: 400 }
      );
    }

    const ALLOWED_PAYMENT_METHODS = new Set([
      'pix', 'visa', 'master', 'amex', 'elo', 'hipercard', 'diners', 'cabal', 'debvisa', 'debmaster'
    ]);
    if (!paymentData || typeof paymentData !== 'object' || typeof paymentData.payment_method_id !== 'string' || !ALLOWED_PAYMENT_METHODS.has(paymentData.payment_method_id)) {
      return NextResponse.json(
        { error: 'Método de pagamento inválido ou não suportado.' },
        { status: 400 }
      );
    }

    const selectedPlan = await getEffectivePlan(planId);
    const paymentService = getPaymentService();
    const supabaseAdmin = getSupabaseAdmin();

    const isPix = paymentData.payment_method_id === 'pix';

    // Validação estrita server-side de Cupom de Desconto / Código de Indicação (bloqueia cupons falsos e auto-indicação)
    let discountPercent = 0;
    let validatedCoupon: string | null = null;
    let referrerId: string | null = null;

    if (couponCode && typeof couponCode === 'string' && couponCode.trim()) {
      const cleanCoupon = normalizeReferralCode(couponCode);
      const validation = await validateBackendReferralCoupon(
        cleanCoupon,
        user.id,
        (user.user_metadata?.name as string) || undefined
      );

      if (!validation.valid) {
        return NextResponse.json(
          { error: validation.message || 'Cupom de indicação inválido ou não elegível.' },
          { status: 400 }
        );
      }

      discountPercent = validation.discountPercent;
      validatedCoupon = cleanCoupon;
      referrerId = validation.referrerId || null;
    }

    const discountFactor = discountPercent > 0 ? (1 - discountPercent / 100) : 1;
    const amount = parseFloat((selectedPlan.totalPrice * discountFactor).toFixed(2));
    if (!Number.isFinite(amount) || amount < 1 || amount > 100_000) {
      return NextResponse.json({ error: 'Valor de cobrança inválido para este plano.' }, { status: 400 });
    }

    // 2. Montar objeto para o Mercado Pago com Idempotência Determinística
    if (typeof body.clientRequestId !== 'string' || !/^[a-f0-9-]{36}$/i.test(body.clientRequestId)) {
      return NextResponse.json({ error: 'Atualize a página para iniciar o pagamento.' }, { status: 400 });
    }
    const installments = Number(paymentData.installments ?? 1);
    const parsedIssuerId =
      paymentData.issuer_id !== undefined && paymentData.issuer_id !== null && paymentData.issuer_id !== ''
        ? Number(paymentData.issuer_id)
        : undefined;
    if (
      !Number.isInteger(installments) ||
      installments < 1 ||
      installments > selectedPlan.maxInstallments ||
      (parsedIssuerId !== undefined && (!Number.isInteger(parsedIssuerId) || parsedIssuerId <= 0)) ||
      (!isPix && (typeof paymentData.token !== 'string' || paymentData.token.trim().length === 0))
    ) {
      return NextResponse.json({ error: 'Confira os dados do pagamento.' }, { status: 400 });
    }

    // 2.1 Validação rigorosa de CPF/CNPJ (dígitos verificadores reais + bloqueio de sequências repetidas)
    const idValidation = validateCheckoutIdentification(paymentData.payer?.identification, { isPix });
    if (!idValidation.valid || !idValidation.type || !idValidation.number) {
      return NextResponse.json(
        { success: false, resetAttempt: true, error: idValidation.error || 'CPF/CNPJ inválido.' },
        { status: 400 }
      );
    }

    const cpfHash = nodeCrypto.createHash('sha256').update(idValidation.number).digest('hex').slice(0, 24);
    if (await isRateLimited('checkout_cpf', cpfHash, CHECKOUT_RATE_LIMIT_USER_MAX, CHECKOUT_RATE_LIMIT_WINDOW_S, 'memory')) {
      return NextResponse.json(
        {
          error: 'Muitas tentativas para este documento em pouco tempo. Aguarde alguns minutos.',
          success: false
        },
        { status: 429, headers: { 'Retry-After': '120' } }
      );
    }

    const meliSessionId = sanitizeMeliSessionId(body.deviceSessionId || req.headers.get('x-meli-session-id'));
    const rawFirstName =
      typeof paymentData.payer?.first_name === 'string' && paymentData.payer.first_name.trim()
        ? paymentData.payer.first_name.trim()
        : (user.user_metadata?.name as string | undefined)?.split(' ')[0] || 'Dr(a).';
    const rawLastName =
      typeof paymentData.payer?.last_name === 'string' && paymentData.payer.last_name.trim()
        ? paymentData.payer.last_name.trim()
        : (user.user_metadata?.name as string | undefined)?.split(' ').slice(1).join(' ') || 'Residente';
    const payerFirstName = rawFirstName.slice(0, 80);
    const payerLastName = rawLastName.slice(0, 80);

    const orderId = checkoutOrderId(user.id, body.clientRequestId);
    const idempotencyKey = orderId;
    const rawPayerEmail =
      typeof paymentData.payer?.email === 'string' && paymentData.payer.email.trim()
        ? paymentData.payer.email.trim().toLowerCase()
        : (user.email || '').trim().toLowerCase();
    const payerEmail =
      rawPayerEmail.length <= 180 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(rawPayerEmail)
        ? rawPayerEmail
        : user.email;
    if (!payerEmail) {
      return NextResponse.json({ error: 'E-mail do pagador inválido.' }, { status: 400 });
    }
    const { data: inserted } = await supabaseAdmin.from('orders').upsert({ id: orderId, user_id: user.id, plan_id: planId,
      plan_name: selectedPlan.name, amount, currency: 'BRL', status: 'pending', installments,
      payment_method: paymentData.payment_method_id, raw_data: { coupon_code: validatedCoupon, referrer_id: referrerId } },
      { onConflict: 'id', ignoreDuplicates: true }).select('id').throwOnError();
    const { data: receipt } = await supabaseAdmin.from('orders').select('created_at,access_until,mp_payment_id,user_id,plan_id,amount,payment_method,raw_data,installments')
      .eq('id',orderId).eq('user_id',user.id).single().throwOnError();
    if (receipt.plan_id !== planId || Number(receipt.amount) !== amount || receipt.payment_method !== paymentData.payment_method_id ||
        receipt.installments !== installments || receipt.raw_data?.coupon_code !== validatedCoupon) {
      return NextResponse.json({ error: 'Esta tentativa já está vinculada a outra compra.' }, { status: 409 });
    }
    const paymentPayload: Parameters<typeof paymentService.create>[0] = {
      body: {
        external_reference: orderId,
        transaction_amount: amount,
        statement_descriptor: 'HIPPOCAMPUS',
        description: validatedCoupon
          ? `Hippocampus — ${selectedPlan.name} (Cupom: ${validatedCoupon})`
          : `Hippocampus — ${selectedPlan.name}`,
        payment_method_id: paymentData.payment_method_id,
        token: paymentData.token,
        installments,
        issuer_id: parsedIssuerId,
        payer: {
          email: payerEmail,
          first_name: payerFirstName,
          last_name: payerLastName,
          identification: {
            type: idValidation.type,
            number: idValidation.number
          }
        },
        additional_info: {
          ip_address: clientIp !== 'unknown-ip' ? clientIp : undefined,
          items: [
            {
              id: selectedPlan.id,
              title: selectedPlan.name,
              description: `Assinatura ${selectedPlan.name} — Hippocampus Residência Médica`,
              category_id: 'learnings',
              quantity: 1,
              unit_price: amount
            }
          ],
          payer: {
            first_name: payerFirstName,
            last_name: payerLastName,
            registration_date: user.created_at
          }
        },
        metadata: {
          user_id: user.id,
          plan_id: selectedPlan.id,
          plan_name: selectedPlan.name,
          duration_days: selectedPlan.durationDays,
          coupon_code: validatedCoupon,
          discount_percent: discountPercent,
          original_amount: selectedPlan.totalPrice,
          expected_amount: amount
        }
      },
      requestOptions: {
        idempotencyKey,
        ...(meliSessionId ? { meliSessionId } : {})
      }
    };

    // 3. Executar cobrança na API do Mercado Pago
    let gatewayId = receipt.mp_payment_id;
    if (!gatewayId && !inserted?.length) {
      const prior = await paymentService.search({ options: { external_reference: orderId, limit: 1 } });
      gatewayId = prior.results?.[0]?.id;
      if (!gatewayId && Date.now() - Date.parse(receipt.created_at) >= 24 * 3600 * 1000) {
        return NextResponse.json({ error: 'Tentativa antiga. Consulte o suporte para verificar o pedido antes de pagar novamente.' }, { status: 409 });
      }
    }
    const submit = async () => {
      try {
        return await paymentService.create(paymentPayload);
      } catch (error) {
        const code = typeof error === 'object' && error && 'status' in error ? Number(error.status) : 0;
        if (code !== 400 && code !== 422) throw error;
        return null;
      }
    };
    const mpResponse = gatewayId ? await paymentService.get({ id: gatewayId }) : await submit();
    if (!mpResponse) {
      return NextResponse.json({ success: false, resetAttempt: true, error: 'O Mercado Pago recusou os dados. Confira os campos e tente novamente.' }, { status: 422 });
    }
    const paymentId = String(mpResponse.id || '');
    if (!paymentId) throw new Error('payment_id_missing');
    if (String(mpResponse.external_reference) !== orderId || mpResponse.metadata?.user_id !== user.id) throw new Error('payment_reference_mismatch');
    const status = mpResponse.status;
    let isApproved = false;
    try {
      const result = await synchronizePayment(mpResponse);
      isApproved = result.active;
    } catch {
      console.error('[checkout] Falha de conciliação', { orderId, paymentId });
    }
    const pointOfInteraction = mpResponse.point_of_interaction;
    const pixData = pointOfInteraction?.transaction_data;

    const safeStatusDetail =
      status === 'rejected'
        ? 'cc_rejected_other_reason'
        : mpResponse.status_detail;

    return NextResponse.json({
      success: true,
      paymentId,
      status,
      statusDetail: safeStatusDetail,
      isPix,
      amount,
      discountPercent,
      couponCode: validatedCoupon,
      plan: selectedPlan,
      pix: isPix ? {
        qrCode: pixData?.qr_code,
        qrCodeBase64: pixData?.qr_code_base64,
        ticketUrl: pixData?.ticket_url
      } : null,
      isApproved
    });

  } catch {
    return NextResponse.json(
      { error: 'Não foi possível confirmar a operação. Consulte novamente usando a mesma tentativa.', success: false },
      { status: 500 }
    );
  }
}
