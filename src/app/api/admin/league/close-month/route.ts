import { NextRequest, NextResponse } from 'next/server';
import { verifyAdminSession } from '@/lib/supabase/adminAuth';
import { closeMonthlyLeagueSnapshot } from '@/services/rankingService';
import { safeErrorMessage } from '@/utils/security';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const auth = await verifyAdminSession(req, { requireStrictAdmin: true });
    if (!auth.authorized) {
      return NextResponse.json({ success: false, error: auth.error || 'Acesso negado.' }, { status: auth.status });
    }

    const body = (await req.json().catch(() => ({}))) as { leagueMonth?: string };
    const leagueMonth = body.leagueMonth?.trim();
    if (leagueMonth && !/^\d{4}-\d{2}$/.test(leagueMonth)) {
      return NextResponse.json({ success: false, error: 'Formato de mês inválido (use YYYY-MM).' }, { status: 400 });
    }

    const result = await closeMonthlyLeagueSnapshot(leagueMonth);
    return NextResponse.json({
      success: true,
      ...result,
      message: `Liga ${result.leagueMonth} fechada com ${result.insertedCount} medalha(s) consolidada(s).`,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { success: false, error: safeErrorMessage(err, 'Erro ao fechar liga mensal.') },
      { status: 500 },
    );
  }
}
