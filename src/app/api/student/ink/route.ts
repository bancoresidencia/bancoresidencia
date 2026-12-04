import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { verifyStudentSession } from '@/lib/supabase/studentAuth';
import { safeErrorMessage } from '@/utils/security';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const auth = await verifyStudentSession(req);
    if (!auth.authorized || !auth.user) {
      return NextResponse.json({ success: false, error: auth.error || 'Unauthorized' }, { status: auth.status || 401 });
    }
    const user = auth.user;
    const supabase = await createClient();

    const { searchParams } = new URL(req.url);
    const prefix = searchParams.get('prefix')?.trim();
    const documentId = searchParams.get('document_id')?.trim();
    const attemptParam = searchParams.get('attempt_number');

    // Consulta em lote por prefixo (ex.: material:{materialId}:{mode}:) para evitar N+1 em documentos longos
    if (prefix) {
      if (prefix.length < 4 || prefix.length > 160 || !/^[a-zA-Z0-9:_-]+$/.test(prefix)) {
        return NextResponse.json({ success: false, error: 'Invalid prefix' }, { status: 400 });
      }

      const { data, error } = await supabase
        .from('student_question_ink')
        .select('document_id, attempt_number, strokes, updated_at')
        .eq('user_id', user.id)
        .like('document_id', `${prefix}%`)
        .eq('attempt_number', attemptParam !== null && !isNaN(Number(attemptParam)) ? Number(attemptParam) : 1)
        .order('document_id', { ascending: true });

      if (error) {
        return NextResponse.json({ success: false, error: safeErrorMessage(error, 'Erro ao consultar anotações.') }, { status: 500 });
      }

      const documents: Record<string, unknown[]> = {};
      for (const row of data ?? []) {
        documents[row.document_id] = Array.isArray(row.strokes) ? row.strokes : [];
      }

      return NextResponse.json({
        success: true,
        prefix,
        documents
      });
    }

    if (!documentId || documentId.startsWith('[')) {
      return NextResponse.json({ success: false, error: 'Invalid document_id' }, { status: 400 });
    }

    const query = supabase
      .from('student_question_ink')
      .select('document_id, attempt_number, strokes, updated_at')
      .eq('user_id', user.id)
      .eq('document_id', documentId);

    if (attemptParam !== null && !isNaN(Number(attemptParam))) {
      const { data, error } = await query
        .eq('attempt_number', Number(attemptParam))
        .maybeSingle();

      if (error) {
        return NextResponse.json({ success: false, error: safeErrorMessage(error, 'Erro ao consultar anotações.') }, { status: 500 });
      }

      return NextResponse.json({
        success: true,
        document_id: documentId,
        attempt_number: Number(attemptParam),
        strokes: data?.strokes ?? []
      });
    }

    // Retorna todos os registros da questão ordenados por tentativa
    const { data, error } = await query.order('attempt_number', { ascending: true });
    if (error) {
      return NextResponse.json({ success: false, error: safeErrorMessage(error, 'Erro ao consultar anotações.') }, { status: 500 });
    }

    const attempts = data ?? [];
    const latestAttempt = attempts.length > 0 ? attempts[attempts.length - 1] : null;

    return NextResponse.json({
      success: true,
      document_id: documentId,
      current_attempt: latestAttempt?.attempt_number ?? 1,
      available_attempts: attempts.map(a => a.attempt_number),
      strokes: latestAttempt?.strokes ?? []
    });
  } catch (err: unknown) {
    return NextResponse.json({ success: false, error: safeErrorMessage(err, 'Erro interno ao consultar anotações.') }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await verifyStudentSession(req);
    if (!auth.authorized || !auth.user) {
      return NextResponse.json({ success: false, error: auth.error || 'Unauthorized' }, { status: auth.status || 401 });
    }
    const user = auth.user;
    const supabase = await createClient();

    const body = await req.json();
    const { document_id: rawDocId, attempt_number = 1, strokes } = body;
    const document_id = typeof rawDocId === 'string' ? rawDocId.trim() : '';

    if (!document_id || document_id.startsWith('[')) {
      return NextResponse.json({ success: false, error: 'Invalid document_id' }, { status: 400 });
    }

    if (!Array.isArray(strokes)) {
      return NextResponse.json({ success: false, error: 'strokes must be an array' }, { status: 400 });
    }

    // Limite de segurança anti-DoS de traços
    if (strokes.length > 800) {
      return NextResponse.json({ success: false, error: 'Exceeded maximum strokes limit (800)' }, { status: 413 });
    }

    const attemptNum = Number(attempt_number) || 1;

    const { error: upsertErr } = await supabase
      .from('student_question_ink')
      .upsert(
        {
          user_id: user.id,
          document_id,
          attempt_number: attemptNum,
          strokes,
          updated_at: new Date().toISOString()
        },
        { onConflict: 'user_id, document_id, attempt_number' }
      );

    if (upsertErr) {
      return NextResponse.json({ success: false, error: safeErrorMessage(upsertErr, 'Erro ao salvar anotações.') }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      document_id,
      attempt_number: attemptNum,
      count: strokes.length
    });
  } catch (err: unknown) {
    return NextResponse.json({ success: false, error: safeErrorMessage(err, 'Erro interno ao salvar anotações.') }, { status: 500 });
  }
}
