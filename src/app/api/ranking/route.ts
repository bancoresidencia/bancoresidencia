import { NextRequest, NextResponse } from 'next/server';
import { computePlatformLeaderboard } from '@/services/rankingService';
import { verifyStudentSession } from '@/lib/supabase/studentAuth';
import { verifyAdminSession } from '@/lib/supabase/adminAuth';
import { isRateLimited } from '@/lib/rateLimiter';
import { getRankingModality } from '@/utils/leaderboard';
import { RANKING_TABS, type RankingTab } from '@/types/ranking';
import { RANKED_LEAGUE_TIERS, type LeagueTierId } from '@/config/leagueConfig';

export const dynamic = 'force-dynamic';

function parseTab(rawTab: string | null): RankingTab {
  if (rawTab === 'official' || rawTab === 'provisional') return 'league';
  return RANKING_TABS.find((value) => value === rawTab) ?? 'league';
}

export async function GET(req: NextRequest) {
  try {
    const auth = await verifyStudentSession(req);
    if (!auth.authorized || !auth.user) {
      return NextResponse.json(
        { success: false, error: 'Faça login na plataforma para visualizar o ranking nacional.' },
        { status: 401 },
      );
    }

    const authenticatedUserId = auth.user.id;
    if (await isRateLimited('ranking_user', authenticatedUserId, 30, 60)) {
      return NextResponse.json(
        { success: false, error: 'Muitas consultas ao ranking em pouco tempo. Aguarde um instante.' },
        { status: 429, headers: { 'Retry-After': '60' } },
      );
    }
    const { searchParams } = req.nextUrl;

    const banca = searchParams.get('banca')?.trim().slice(0, 150);
    const institutions = searchParams
      .getAll('institution')
      .slice(0, 15)
      .map((institution) => institution.trim().slice(0, 150))
      .filter(Boolean);

    const rawModality = searchParams.get('modalidade');
    const modalidade = getRankingModality(rawModality);
    if (rawModality && !modalidade) {
      return NextResponse.json({ success: false, error: 'Recorte de modalidade inválido.' }, { status: 400 });
    }

    const tab = parseTab(searchParams.get('tab'));
    const rawTier = searchParams.get('tier')?.trim().toLowerCase() ?? '';
    const tierFilter = (RANKED_LEAGUE_TIERS.find((t) => t.id === rawTier)?.id ?? '') as LeagueTierId | '';

    const rawLimit = Number.parseInt(searchParams.get('limit') ?? '50', 10);
    const rawOffset = Number.parseInt(searchParams.get('offset') ?? '0', 10);
    const limit = Number.isSafeInteger(rawLimit) ? Math.min(100, Math.max(1, rawLimit)) : 50;
    const offset = Number.isSafeInteger(rawOffset) ? Math.max(0, rawOffset) : 0;

    const admin = searchParams.get('refresh') === 'true' ? await verifyAdminSession(req) : null;
    const forceRefresh = Boolean(admin?.authorized && admin.user?.id === authenticatedUserId);

    const result = await computePlatformLeaderboard(
      {
        banca,
        institutions,
        modalidade,
        tab,
        tierFilter,
        currentUserId: authenticatedUserId,
        limit,
        offset,
        includePlatformScores: searchParams.get('platformScores') !== 'false',
      },
      forceRefresh,
    );

    return NextResponse.json(result, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (err: unknown) {
    console.error('[API Ranking]', err instanceof Error ? err.message : 'Falha interna.');
    return NextResponse.json(
      { success: false, error: 'O ranking está temporariamente indisponível.' },
      { status: 503 },
    );
  }
}
