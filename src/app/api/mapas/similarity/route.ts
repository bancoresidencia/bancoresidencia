import { NextRequest, NextResponse } from 'next/server';
import {
  authorizeMapasSubscriberRequest,
  parseRecurrenceModalidade
} from '@/lib/mapasAuth';
import { getInstitutionSimilarityMap } from '@/services/recurrenceMapService';
import type { SimilarityComparisonLevel } from '@/types/recurrenceMap';
import { safeErrorMessage } from '@/utils/security';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const auth = await authorizeMapasSubscriberRequest(req, 'mapas_similarity');
    if (auth.errorResponse) return auth.errorResponse;

    const { searchParams } = new URL(req.url);
    const institutionKey = searchParams.get('institution')?.trim() || '';
    if (!institutionKey || institutionKey.length > 60) {
      return NextResponse.json(
        { success: false, error: 'Parâmetro institution é obrigatório.' },
        { status: 400 }
      );
    }

    const compareWith = searchParams.get('compareWith')?.trim() || undefined;
    const modalidade = parseRecurrenceModalidade(searchParams.get('modalidade'));
    const levelRaw = Number.parseInt(searchParams.get('level') || '2', 10);
    const comparisonLevel: SimilarityComparisonLevel = levelRaw === 3 ? 3 : 2;

    const payload = await getInstitutionSimilarityMap({
      institutionKey,
      compareWith,
      modalidade,
      comparisonLevel
    });

    return NextResponse.json({ success: true, data: payload });
  } catch (err: unknown) {
    return NextResponse.json(
      { success: false, error: safeErrorMessage(err, 'Erro ao consultar similaridade entre instituições.') },
      { status: 500 }
    );
  }
}
