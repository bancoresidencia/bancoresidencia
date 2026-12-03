import { NextRequest, NextResponse } from 'next/server';
import { getMaterialDetailBySlug } from '@/services/materialsCatalogService';

export const dynamic = 'force-dynamic';

interface RouteContext {
  params: Promise<{ slug: string }>;
}

export async function GET(_req: NextRequest, context: RouteContext) {
  try {
    const { slug } = await context.params;
    const cleanSlug = decodeURIComponent(slug || '').trim();

    if (!cleanSlug || cleanSlug.length > 240 || !/^[a-z0-9_-]+$/i.test(cleanSlug)) {
      return NextResponse.json({ success: false, error: 'Invalid material slug' }, { status: 400 });
    }

    const detail = await getMaterialDetailBySlug(cleanSlug);
    if (!detail) {
      return NextResponse.json({ success: false, error: 'Material focus not found' }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      material: detail
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal Server Error';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
