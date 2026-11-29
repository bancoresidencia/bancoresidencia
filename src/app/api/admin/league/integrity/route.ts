import { NextRequest, NextResponse } from 'next/server';
import { verifyAdminSession } from '@/lib/supabase/adminAuth';
import { getSupabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabase/adminClient';
import { getRankingSnapshot } from '@/services/rankingService';
import { safeErrorMessage } from '@/utils/security';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const auth = await verifyAdminSession(req, { requireStrictAdmin: true });
    if (!auth.authorized) {
      return NextResponse.json({ success: false, error: auth.error || 'Acesso negado.' }, { status: auth.status });
    }
    if (!isSupabaseAdminConfigured()) {
      return NextResponse.json({ success: false, error: 'Supabase admin não configurado.' }, { status: 503 });
    }

    const db = getSupabaseAdmin();
    const statusFilter = req.nextUrl.searchParams.get('status')?.trim();
    const monthFilter = req.nextUrl.searchParams.get('month')?.trim();

    let query = db
      .from('league_integrity_flags')
      .select('id, user_id, league_month, status, risk_score, reasons, evidence, auto_quarantined, detected_at, reviewed_by, reviewed_at, admin_notes, cooldown_until')
      .order('risk_score', { ascending: false })
      .order('detected_at', { ascending: false })
      .limit(200);

    if (statusFilter && statusFilter !== 'all') {
      query = query.eq('status', statusFilter);
    }
    if (monthFilter) {
      query = query.eq('league_month', monthFilter);
    }

    const { data: flags, error } = await query;
    if (error) {
      return NextResponse.json(
        { success: false, error: safeErrorMessage(error, 'Falha ao consultar alertas de integridade.') },
        { status: 500 },
      );
    }

    const rows = (flags ?? []) as unknown as Array<Record<string, unknown>>;
    const userIds = [...new Set(rows.map((r) => String(r.user_id)))];
    const profilesById = new Map<string, { name: string; username: string | null; email: string | null; college: string | null }>();

    if (userIds.length > 0) {
      const { data: profs } = await db
        .from('profiles')
        .select('id, name, username, email, college')
        .in('id', userIds);
      for (const p of (profs ?? []) as unknown as Array<Record<string, unknown>>) {
        profilesById.set(String(p.id), {
          name: String(p.name ?? 'Estudante'),
          username: p.username ? String(p.username) : null,
          email: p.email ? String(p.email) : null,
          college: p.college ? String(p.college) : null,
        });
      }
    }

    // KPIs globais
    const { data: allStatuses } = await db.from('league_integrity_flags').select('status');
    const summary = {
      quarantined: 0,
      cleared: 0,
      suspendedMonth: 0,
      suspendedPermanent: 0,
    };
    for (const row of (allStatuses ?? []) as Array<{ status: string }>) {
      if (row.status === 'quarantined') summary.quarantined++;
      else if (row.status === 'cleared') summary.cleared++;
      else if (row.status === 'suspended_month') summary.suspendedMonth++;
      else if (row.status === 'suspended_permanent') summary.suspendedPermanent++;
    }

    const enriched = rows.map((row) => {
      const prof = profilesById.get(String(row.user_id));
      return {
        id: String(row.id),
        userId: String(row.user_id),
        studentName: prof?.name ?? 'Estudante',
        username: prof?.username ?? null,
        college: prof?.college ?? null,
        leagueMonth: String(row.league_month),
        status: String(row.status),
        riskScore: Number(row.risk_score ?? 0),
        reasons: Array.isArray(row.reasons) ? row.reasons : [],
        evidence: (row.evidence ?? {}) as Record<string, unknown>,
        autoQuarantined: Boolean(row.auto_quarantined),
        detectedAt: String(row.detected_at),
        reviewedAt: row.reviewed_at ? String(row.reviewed_at) : null,
        adminNotes: row.admin_notes ? String(row.admin_notes) : null,
        cooldownUntil: row.cooldown_until ? String(row.cooldown_until) : null,
      };
    });

    return NextResponse.json(
      { success: true, summary, flags: enriched },
      { headers: { 'Cache-Control': 'private, no-store' } },
    );
  } catch (err: unknown) {
    return NextResponse.json(
      { success: false, error: safeErrorMessage(err, 'Erro interno ao carregar integridade.') },
      { status: 500 },
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await verifyAdminSession(req, { requireStrictAdmin: true });
    if (!auth.authorized) {
      return NextResponse.json({ success: false, error: auth.error || 'Acesso negado.' }, { status: auth.status });
    }

    const snapshot = await getRankingSnapshot(true);
    return NextResponse.json({
      success: true,
      leagueMonth: snapshot.leagueMonth,
      scannedUsers: snapshot.allByUserId.size,
      newFlagsDetected: snapshot.autoFlags.length,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { success: false, error: safeErrorMessage(err, 'Erro ao executar varredura de integridade.') },
      { status: 500 },
    );
  }
}
