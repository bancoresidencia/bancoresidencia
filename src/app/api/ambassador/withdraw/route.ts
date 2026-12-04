import { NextRequest, NextResponse } from 'next/server';
import { verifyStudentSession } from '@/lib/supabase/studentAuth';
import { requestBackendAmbassadorWithdrawal } from '@/services/ambassadorService';
import { isRateLimited } from '@/lib/rateLimiter';
import { isValidBrazilianCpf } from '@/utils/checkoutSecurity';
import { safeErrorMessage } from '@/utils/security';

const VALID_PIX_KEY_TYPES = new Set(['cpf', 'email', 'phone', 'random']);

function isValidPixKeyForType(key: string, type: 'cpf' | 'email' | 'phone' | 'random'): boolean {
  if (type === 'cpf') return isValidBrazilianCpf(key);
  if (type === 'email') return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(key) && key.length <= 140;
  if (type === 'phone') {
    const digits = key.replace(/\D/g, '');
    return digits.length >= 10 && digits.length <= 13;
  }
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(key);
}

export async function POST(req: NextRequest) {
  try {
    const auth = await verifyStudentSession(req);
    const authUser = auth.user;

    if (!auth.authorized || !authUser) {
      return NextResponse.json(
        { error: auth.error || 'Acesso não autorizado: faça login para solicitar o saque.', success: false },
        { status: auth.status || 401 }
      );
    }

    const effectiveUserId = authUser.id;
    if (await isRateLimited('ambassador_withdraw_user', effectiveUserId, 5, 60)) {
      return NextResponse.json(
        { error: 'Muitas solicitações de saque em pouco tempo. Aguarde um minuto.', success: false },
        { status: 429, headers: { 'Retry-After': '60' } }
      );
    }

    const body = await req.json();
    const { amount, pixKey, pixKeyType } = body;

    if (typeof amount !== 'number' || !Number.isFinite(amount) || amount <= 0 || amount > 100_000) {
      return NextResponse.json(
        { error: 'Informe um valor numérico válido para o saque.', success: false },
        { status: 400 }
      );
    }

    if (!pixKey || typeof pixKey !== 'string' || !pixKey.trim() || pixKey.trim().length > 140) {
      return NextResponse.json(
        { error: 'Informe uma chave PIX válida.', success: false },
        { status: 400 }
      );
    }

    const safePixType =
      typeof pixKeyType === 'string' && VALID_PIX_KEY_TYPES.has(pixKeyType)
        ? (pixKeyType as 'cpf' | 'email' | 'phone' | 'random')
        : 'cpf';

    const trimmedPixKey = pixKey.trim();
    if (!isValidPixKeyForType(trimmedPixKey, safePixType)) {
      return NextResponse.json(
        { error: `Formato de chave PIX inválido para o tipo "${safePixType}".`, success: false },
        { status: 400 }
      );
    }

    const res = await requestBackendAmbassadorWithdrawal(
      effectiveUserId,
      parseFloat(amount.toFixed(2)),
      trimmedPixKey,
      safePixType
    );

    if (!res.success) {
      return NextResponse.json(res, { status: 400 });
    }

    return NextResponse.json(res);
  } catch (err: unknown) {
    console.error('Erro ao processar solicitação de saque:', err);
    return NextResponse.json(
      { error: safeErrorMessage(err, 'Falha ao solicitar saque.'), success: false },
      { status: 500 }
    );
  }
}
