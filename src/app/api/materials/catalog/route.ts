import { NextResponse } from 'next/server';
import { getMaterialsCatalog } from '@/services/materialsCatalogService';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const catalog = await getMaterialsCatalog();
    return NextResponse.json({
      success: true,
      ...catalog
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal Server Error';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
