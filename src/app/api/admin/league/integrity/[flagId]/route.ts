import { NextRequest, NextResponse } from 'next/server';
import { verifyAdminSession } from '@/lib/supabase/adminAuth';
import { getSupabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabase/adminClient';
import { LEAGUE_ANTICHEAT_CONFIG } from '@/config/leagueConfig';
import { invalidateRankingSnapshotCache } from '@/services/rankingService';
import { safeErrorMessage } from '@/utils/security';

export const dynamic = 'force-dynamic';

const VALID_DECISIONS = new Set(['cleared', 'suspended_month', 'suspended_permanent', 'quarantined']);

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ flagId: string }> },
) {
  try {
    const auth = await verifyAdminSession(req, { requireStrictAdmin: true });
    if (!auth.authorized || !auth.user) {
      return NextResponse.json({ success: false, error: auth.error || 'Acesso negado.' }, { status: auth.status });
    }
    if (!isSupabaseAdminConfigured()) {
      return NextResponse.json({ success: false, error: 'Supabase admin não configurado.' }, { status: 503 });
    }

    const { flagId } = await context.params;
    const body = (await req.json().catch(() => ({}))) as {
      status?: string;
      notes?: string;
    };

    const newStatus = body.status?.trim();
    const notes = body.notes?.trim().slice(0, 1000) ?? '';
    if (!newStatus || !VALID_DECISIONS.has(newStatus)) {
      return NextResponse.json({ success: false, error: 'Status de decisão inválido.' }, { status: 400 });
    }

    const db = getSupabaseAdmin();
    const { data: existing, error: fetchError } = await db
      .from('league_integrity_flags')
      .select('id, user_id, status')
      .eq('id', flagId)
      .maybeSingle();

    if (fetchError || !existing) {
      return NextResponse.json({ success: false, error: 'Alerta de integridade não encontrado.' }, { status: 404 });
    }

    const nowIso = new Date().toISOString();
    const cooldownUntil =
      newStatus === 'cleared'
        ? new Date(Date.now() + LEAGUE_ANTICHEAT_CONFIG.CLEARED_COOLDOWN_DAYS * 86_400_000).toISOString()
        : null;

    const { error: updateError } = await db
      .from('league_integrity_flags')
      .update({
        status: newStatus,
        reviewed_by: auth.user.id,
        reviewed_at: nowIso,
        admin_notes: notes || null,
        cooldown_until: cooldownUntil,
        updated_at: nowIso,
      })
      .eq('id', flagId);

    if (updateError) {
      return NextResponse.json(
        { success: false, error: safeErrorMessage(updateError, 'Erro ao atualizar decisão.') },
        { status: 500 },
      );
    }

    await db.from('league_integrity_audit_log').insert({
      flag_id: flagId,
      user_id: (existing as { user_id: string }).user_id,
      admin_id: auth.user.id,
      previous_status: (existing as { status: string }).status,
      new_status: newStatus,
      notes: notes || null,
    });

    invalidateRankingSnapshotCache();

    return NextResponse.json({ success: true, status: newStatus, cooldownUntil });
  } catch (err: unknown) {
    return NextResponse.json(
      { success: false, error: safeErrorMessage(err, 'Erro interno ao registrar decisão.') },
      { status: 500 },
    );
  }
}
