import { NextRequest, NextResponse } from 'next/server';
import sharp from 'sharp';
import { verifyAdminSession } from '@/lib/supabase/adminAuth';
import { getSupabaseAdmin } from '@/lib/supabase/adminClient';
import { isRateLimited } from '@/lib/rateLimiter';
import { extractTrustedClientIp, safeErrorMessage } from '@/utils/security';

export const dynamic = 'force-dynamic';

const ALLOWED_RASTER_FORMATS = new Set(['png', 'jpeg', 'webp', 'gif']);

function looksLikeTextOrSvg(buffer: Buffer): boolean {
  const head = buffer.subarray(0, 256).toString('utf8').trimStart().toLowerCase();
  return head.startsWith('<svg') || head.startsWith('<?xml') || head.startsWith('<html') || head.startsWith('<!doctype');
}

export async function POST(req: NextRequest) {
  try {
    const auth = await verifyAdminSession(req);
    if (!auth.authorized) {
      return NextResponse.json(
        { success: false, error: auth.error || 'Acesso negado: apenas administradores.' },
        { status: auth.status }
      );
    }

    const rateKey = auth.user?.id || extractTrustedClientIp(req);
    if (await isRateLimited('admin_medevo_upload', rateKey, 60, 60)) {
      return NextResponse.json(
        { success: false, error: 'Limite temporário de uploads atingido. Aguarde um instante.' },
        { status: 429, headers: { 'Retry-After': '60' } }
      );
    }

    const formData = await req.formData();
    const file = formData.get('file') as File | null;
    const questionId = formData.get('questionId') as string | null;

    if (!file) {
      return NextResponse.json(
        { success: false, error: 'Nenhum arquivo enviado.' },
        { status: 400 }
      );
    }

    const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB limit
    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json(
        { success: false, error: 'Arquivo excede o limite máximo permitido de 5MB.' },
        { status: 400 }
      );
    }

    const ALLOWED_EXTS = new Set(['png', 'jpg', 'jpeg', 'webp']);
    const ALLOWED_MIME = new Set(['image/png', 'image/jpeg', 'image/webp']);

    const ext = (file.name.split('.').pop() || '').toLowerCase();
    if (!ALLOWED_EXTS.has(ext) || !ALLOWED_MIME.has(file.type)) {
      return NextResponse.json(
        { success: false, error: 'Formato de arquivo não permitido. Apenas PNG, JPG, JPEG e WEBP são aceitos.' },
        { status: 400 }
      );
    }

    const rawBuffer = Buffer.from(await file.arrayBuffer());
    if (rawBuffer.length === 0 || rawBuffer.length > MAX_FILE_SIZE) {
      return NextResponse.json(
        { success: false, error: 'Arquivo vazio ou excede o limite máximo permitido de 5MB.' },
        { status: 400 }
      );
    }

    if (looksLikeTextOrSvg(rawBuffer)) {
      return NextResponse.json(
        { success: false, error: 'Arquivos vetoriais SVG, XML ou HTML não são permitidos.' },
        { status: 400 }
      );
    }

    // Validação binária real (magic bytes + allowlist raster) e recodificação WebP estrita via Sharp
    let cleanWebpBuffer: Buffer;
    try {
      const meta = await sharp(rawBuffer, { limitInputPixels: 40_000_000 }).metadata();
      if (!meta.format || !ALLOWED_RASTER_FORMATS.has(meta.format)) {
        return NextResponse.json(
          { success: false, error: 'Formato binário de imagem não suportado.' },
          { status: 400 }
        );
      }
      cleanWebpBuffer = await sharp(rawBuffer, { limitInputPixels: 40_000_000 })
        .webp({ quality: 88, effort: 4 })
        .toBuffer();
    } catch {
      return NextResponse.json(
        { success: false, error: 'Arquivo corrompido ou não corresponde a uma imagem válida.' },
        { status: 400 }
      );
    }

    const safeQId = (questionId || 'question').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80);
    const storagePath = `remedied/${safeQId}_${Date.now()}.webp`;

    const supabaseAdmin = getSupabaseAdmin();
    const { error } = await supabaseAdmin.storage
      .from('questoes')
      .upload(storagePath, cleanWebpBuffer, {
        contentType: 'image/webp',
        upsert: true
      });

    if (error) {
      console.error('Erro no upload Supabase Storage:', error);
      return NextResponse.json(
        { success: false, error: safeErrorMessage(error, 'Falha ao gravar imagem no armazenamento.') },
        { status: 500 }
      );
    }

    const publicUrl = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/questoes/${storagePath}`;

    return NextResponse.json({
      success: true,
      publicUrl,
      storagePath
    });
  } catch (err: unknown) {
    console.error('Erro no upload /api/admin/medevo/upload:', err);
    return NextResponse.json(
      { success: false, error: safeErrorMessage(err, 'Erro interno no upload.') },
      { status: 500 }
    );
  }
}
