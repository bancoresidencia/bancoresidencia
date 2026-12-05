import { NextRequest, NextResponse } from 'next/server';
import {
  authorizeMapasSubscriberRequest,
  parseRecurrenceModalidade,
  parseYearParam
} from '@/lib/mapasAuth';
import { getTaxonomyChildrenMetrics } from '@/services/recurrenceMapService';
import type { TaxonomyLevel } from '@/types/recurrenceMap';
import { safeErrorMessage } from '@/utils/security';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const auth = await authorizeMapasSubscriberRequest(req, 'mapas_nodes');
    if (auth.errorResponse) return auth.errorResponse;

    const { searchParams } = new URL(req.url);
    const parentKey = searchParams.get('parentKey')?.trim() || null;
    const search = searchParams.get('search')?.trim() || undefined;
    const levelRaw = Number.parseInt(searchParams.get('level') || '', 10);
    const level: TaxonomyLevel | undefined =
      levelRaw >= 1 && levelRaw <= 5 ? (levelRaw as TaxonomyLevel) : undefined;
    const scopeParam = searchParams.get('scope');
    const institutionParam = searchParams.get('institution') || '';
    const modalidade = parseRecurrenceModalidade(searchParams.get('modalidade'));
    const yearFrom = parseYearParam(searchParams.get('yearFrom'));
    const yearTo = parseYearParam(searchParams.get('yearTo'));
    const limitRaw = Number.parseInt(searchParams.get('limit') || '120', 10);

    const scopeType =
      scopeParam === 'institution' && institutionParam.trim().length > 0
        ? 'institution'
        : 'general';

    const payload = await getTaxonomyChildrenMetrics({
      parentKey,
      level,
      search,
      scopeType,
      institutionKey: institutionParam.trim() || undefined,
      modalidade,
      yearFrom,
      yearTo,
      limit: Number.isFinite(limitRaw) ? limitRaw : 120
    });

    return NextResponse.json({ success: true, data: payload });
  } catch (err: unknown) {
    return NextResponse.json(
      { success: false, error: safeErrorMessage(err, 'Erro ao consultar nós taxonômicos.') },
      { status: 500 }
    );
  }
}
