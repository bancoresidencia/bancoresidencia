import { NextResponse } from 'next/server';
import { verifyStudentSession } from '@/lib/supabase/studentAuth';
import { validateBackendReferralCoupon } from '@/services/ambassadorService';
import { isRateLimited } from '@/lib/rateLimiter';
import { COUPON_RATE_LIMIT_USER_MAX, COUPON_RATE_LIMIT_WINDOW_S } from '@/utils/checkoutSecurity';

export async function POST(request: Request) {
  try {
    const auth = await verifyStudentSession(request);
    if (!auth.authorized || !auth.user) {
      return NextResponse.json(
        { message: auth.error || 'Entre na sua conta para aplicar um cupom.' },
        { status: auth.status || 401 }
      );
    }
    const user = auth.user;
    if (await isRateLimited('coupon_user', user.id, COUPON_RATE_LIMIT_USER_MAX, COUPON_RATE_LIMIT_WINDOW_S)) {
      return NextResponse.json(
        { message: 'Muitas consultas de cupom em pouco tempo. Aguarde um instante.' },
        { status: 429, headers: { 'Retry-After': '60' } }
      );
    }
    const { code } = await request.json();
    if (typeof code !== 'string' || code.length > 20) return NextResponse.json({ message: 'Código inválido.' }, { status: 400 });
    const result = await validateBackendReferralCoupon(code, user.id, user.user_metadata?.name);
    return NextResponse.json(
      {
        valid: result.valid,
        discountPercent: result.discountPercent,
        referrerName: result.referrerName,
        message: result.message
      },
      { status: result.valid ? 200 : 422 }
    );
  } catch {
    return NextResponse.json({ message: 'Não foi possível verificar o cupom.' }, { status: 503 });
  }
}
