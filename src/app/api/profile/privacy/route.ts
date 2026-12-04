import { NextRequest, NextResponse } from 'next/server';
import { verifyStudentSession } from '@/lib/supabase/studentAuth';
import { getSupabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabase/adminClient';
import { isValidUsername, normalizeUsername } from '@/config/leagueConfig';
import { getStudentLeagueMedals, invalidateRankingSnapshotCache } from '@/services/rankingService';
import { safeErrorMessage } from '@/utils/security';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const auth = await verifyStudentSession(req);
    if (!auth.authorized || !auth.user) {
      return NextResponse.json({ success: false, error: 'Não autenticado.' }, { status: 401 });
    }
    if (!isSupabaseAdminConfigured()) {
      return NextResponse.json({ success: false, error: 'Serviço indisponível.' }, { status: 503 });
    }

    const db = getSupabaseAdmin();
    const { data, error } = await db
      .from('profiles')
      .select('username, ranking_opt_out, public_profile_enabled')
      .eq('id', auth.user.id)
      .maybeSingle();

    const medals = await getStudentLeagueMedals(auth.user.id);

    if (error) {
      return NextResponse.json({
        success: true,
        settings: { username: null, rankingOptOut: false, publicProfileEnabled: true },
        medals,
      });
    }

    const row = data as { username?: string | null; ranking_opt_out?: boolean | null; public_profile_enabled?: boolean | null } | null;
    return NextResponse.json(
      {
        success: true,
        settings: {
          username: row?.username ?? null,
          rankingOptOut: Boolean(row?.ranking_opt_out),
          publicProfileEnabled: row?.public_profile_enabled !== false,
        },
        medals,
      },
      { headers: { 'Cache-Control': 'private, no-store' } },
    );
  } catch (err: unknown) {
    return NextResponse.json(
      { success: false, error: safeErrorMessage(err, 'Erro ao carregar preferências de perfil.') },
      { status: 500 },
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const auth = await verifyStudentSession(req);
    if (!auth.authorized || !auth.user) {
      return NextResponse.json({ success: false, error: 'Não autenticado.' }, { status: 401 });
    }
    if (!isSupabaseAdminConfigured()) {
      return NextResponse.json({ success: false, error: 'Serviço indisponível.' }, { status: 503 });
    }

    const body = (await req.json().catch(() => ({}))) as {
      username?: string | null;
      rankingOptOut?: boolean;
      publicProfileEnabled?: boolean;
    };

    const updates: Record<string, unknown> = {};

    if (body.username !== undefined) {
      const normalized = normalizeUsername(body.username);
      if (normalized !== null && !isValidUsername(normalized)) {
        return NextResponse.json(
          {
            success: false,
            error: 'Nome de usuário inválido. Use 3 a 24 caracteres (letras, números, ponto, traço ou sublinhado).',
          },
          { status: 400 },
        );
      }
      updates.username = normalized;
    }

    if (typeof body.rankingOptOut === 'boolean') {
      updates.ranking_opt_out = body.rankingOptOut;
      if (body.rankingOptOut) {
        updates.public_profile_enabled = false;
      }
    }

    if (typeof body.publicProfileEnabled === 'boolean' && body.rankingOptOut !== true) {
      updates.public_profile_enabled = body.publicProfileEnabled;
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json({ success: false, error: 'Nenhuma alteração enviada.' }, { status: 400 });
    }

    const db = getSupabaseAdmin();

    // Checa disponibilidade de username (case-insensitive, escapando curingas LIKE % e _)
    if (typeof updates.username === 'string') {
      const escapedUsername = updates.username.replace(/[\\%_]/g, '\\$&');
      const { data: conflict } = await db
        .from('profiles')
        .select('id')
        .ilike('username', escapedUsername)
        .neq('id', auth.user.id)
        .limit(1);

      if (conflict && conflict.length > 0) {
        return NextResponse.json(
          { success: false, error: 'Este nome de usuário já está em uso. Escolha outro.' },
          { status: 409 },
        );
      }
    }

    const { data, error } = await db
      .from('profiles')
      .update(updates)
      .eq('id', auth.user.id)
      .select('username, ranking_opt_out, public_profile_enabled')
      .single();

    if (error) {
      if (error.code === '23505') {
        return NextResponse.json(
          { success: false, error: 'Este nome de usuário já está em uso. Escolha outro.' },
          { status: 409 },
        );
      }
      return NextResponse.json(
        { success: false, error: safeErrorMessage(error, 'Erro ao salvar preferências de privacidade.') },
        { status: 500 },
      );
    }

    invalidateRankingSnapshotCache();

    const row = data as { username?: string | null; ranking_opt_out?: boolean; public_profile_enabled?: boolean };
    return NextResponse.json({
      success: true,
      settings: {
        username: row.username ?? null,
        rankingOptOut: Boolean(row.ranking_opt_out),
        publicProfileEnabled: row.public_profile_enabled !== false,
      },
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { success: false, error: safeErrorMessage(err, 'Erro interno ao salvar privacidade.') },
      { status: 500 },
    );
  }
}
