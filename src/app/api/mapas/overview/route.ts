import { NextRequest, NextResponse } from 'next/server';
import {
  authorizeMapasSubscriberRequest,
  parseRecurrenceModalidade,
  parseYearParam
} from '@/lib/mapasAuth';
import { getRecurrenceOverview } from '@/services/recurrenceMapService';
import { safeErrorMessage } from '@/utils/security';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const auth = await authorizeMapasSubscriberRequest(req, 'mapas_overview');
    if (auth.errorResponse) return auth.errorResponse;

    const { searchParams } = new URL(req.url);
    const scopeParam = searchParams.get('scope');
    const institutionParam = searchParams.get('institution') || '';
    const modalidade = parseRecurrenceModalidade(searchParams.get('modalidade'));
    const yearFrom = parseYearParam(searchParams.get('yearFrom'));
    const yearTo = parseYearParam(searchParams.get('yearTo'));

    const scopeType =
      scopeParam === 'institution' && institutionParam.trim().length > 0
        ? 'institution'
        : 'general';

    const payload = await getRecurrenceOverview({
      scopeType,
      institutionKey: institutionParam.trim() || undefined,
      modalidade,
      yearFrom,
      yearTo
    });

    return NextResponse.json({ success: true, data: payload });
  } catch (err: unknown) {
    return NextResponse.json(
      { success: false, error: safeErrorMessage(err, 'Erro ao carregar visão geral do mapa.') },
      { status: 500 }
    );
  }
}
