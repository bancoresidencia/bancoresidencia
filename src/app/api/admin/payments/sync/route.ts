import { NextRequest, NextResponse } from 'next/server';
import { verifyAdminSession } from '@/lib/supabase/adminAuth';
import { getSupabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabase/adminClient';
import { getPaymentService } from '@/lib/mercadopago';
import { synchronizePayment } from '@/services/paymentFulfillmentService';
import { recordAuditEvent } from '@/lib/audit';
import { UUID_REGEX, extractTrustedClientIpFromHeaders, safeErrorMessage } from '@/utils/security';

export const dynamic = 'force-dynamic';

interface SyncPaymentBody {
  orderId?: string;
  mpPaymentId?: string;
}

export async function POST(req: NextRequest) {
  try {
    const auth = await verifyAdminSession(req, { requireStrictAdmin: true });
    if (!auth.authorized) {
      return NextResponse.json(
        { success: false, error: auth.error || 'Acesso restrito exclusivamente a administradores.' },
        { status: auth.status || 403 }
      );
    }

    const body = (await req.json()) as SyncPaymentBody;
    let targetPaymentId: string | null =
      typeof body.mpPaymentId === 'string' && body.mpPaymentId.trim() ? body.mpPaymentId.trim() : null;

    if (targetPaymentId && !/^\d{1,32}$/.test(targetPaymentId)) {
      return NextResponse.json(
        { success: false, error: 'Formato de mpPaymentId inválido.' },
        { status: 400 }
      );
    }

    if (body.orderId && (typeof body.orderId !== 'string' || !UUID_REGEX.test(body.orderId.trim()))) {
      return NextResponse.json(
        { success: false, error: 'Formato de orderId inválido.' },
        { status: 400 }
      );
    }

    if (!targetPaymentId && !body.orderId) {
      return NextResponse.json(
        { success: false, error: 'Identificador do pagamento (mpPaymentId ou orderId) obrigatório.' },
        { status: 400 }
      );
    }

    if (!isSupabaseAdminConfigured()) {
      return NextResponse.json(
        { success: false, error: 'Banco de dados administrativo indisponível.' },
        { status: 503 }
      );
    }

    const supabase = getSupabaseAdmin();

    if (!targetPaymentId && body.orderId) {
      const { data: order, error: orderErr } = await supabase
        .from('orders')
        .select('mp_payment_id')
        .eq('id', body.orderId)
        .single();

      if (orderErr || !order?.mp_payment_id || !/^\d{1,32}$/.test(String(order.mp_payment_id).trim())) {
        return NextResponse.json(
          { success: false, error: 'Pedido não possui mp_payment_id válido registrado para conciliação.' },
          { status: 400 }
        );
      }
      targetPaymentId = String(order.mp_payment_id).trim();
    }

    if (!targetPaymentId) {
      return NextResponse.json(
        { success: false, error: 'Identificador do pagamento (mpPaymentId ou orderId) obrigatório.' },
        { status: 400 }
      );
    }

    // 1. Busca status atual no Mercado Pago
    let paymentData;
    try {
      const paymentService = getPaymentService();
      paymentData = await paymentService.get({ id: targetPaymentId });
    } catch (mpErr: unknown) {
      const msg = mpErr instanceof Error ? mpErr.message : 'Falha na API do gateway';
      console.error('[AdminPaymentSync] Erro na API do Mercado Pago:', msg);
      return NextResponse.json(
        { success: false, error: safeErrorMessage(mpErr, 'Falha ao consultar gateway de pagamento.') },
        { status: 502 }
      );
    }

    if (!paymentData || !paymentData.id) {
      return NextResponse.json(
        { success: false, error: 'Pagamento não localizado no Mercado Pago.' },
        { status: 404 }
      );
    }

    // 2. Sincroniza pedido e ativação do plano no Supabase
    const syncResult = await synchronizePayment(paymentData);

    await recordAuditEvent({
      userId: auth.user?.id || null,
      userEmail: auth.user?.email || null,
      userRole: auth.role || 'admin',
      action: 'MANUAL_OVERRIDE',
      entityType: 'system',
      entityId: String(paymentData.id),
      newValues: {
        orderId: body.orderId || paymentData.external_reference || null,
        mpPaymentId: String(paymentData.id),
        status: paymentData.status,
        transactionAmount: paymentData.transaction_amount,
        active: syncResult.active
      },
      reason: 'Sincronização manual de pagamento Mercado Pago pelo painel administrativo',
      ipAddress: extractTrustedClientIpFromHeaders(req.headers),
      userAgent: req.headers.get('user-agent')
    }).catch(() => {});

    return NextResponse.json({
      success: true,
      message: 'Pagamento sincronizado e conciliado com sucesso.',
      payment: {
        id: paymentData.id,
        status: paymentData.status,
        date_approved: paymentData.date_approved,
        transaction_amount: paymentData.transaction_amount,
        payment_method_id: paymentData.payment_method_id
      },
      syncResult
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Erro interno';
    console.error('[AdminPaymentSync] Exceção:', msg);
    return NextResponse.json(
      { success: false, error: 'Erro interno ao sincronizar pagamento.' },
      { status: 500 }
    );
  }
}
