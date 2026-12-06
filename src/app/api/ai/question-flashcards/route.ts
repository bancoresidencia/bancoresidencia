import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase/adminClient';
import { authenticateAiRequest } from '@/lib/aiProtection';
import { callGeminiAi, parseCleanJson } from '@/lib/gemini';
import { findCanonicalQuestionByIdOrCode } from '@/services/canonicalQuestionStore';
import {
  buildSemanticQuestionFlashcardsPrompt,
  clampFlashcardSuggestionCount,
  QuestionFlashcardOptionInput,
  validateAndNormalizeSuggestions
} from '@/services/questionFlashcardEngine';
import { unpackStructuredCommentary } from '@/utils/textSanitizer';
import { isPrivilegedRole, safeErrorMessage, validateQuestionId } from '@/utils/security';

export const dynamic = 'force-dynamic';
export const maxDuration = 45;

const SEMANTIC_QUESTION_COLUMNS =
  'id, code, statement, options, correct_answer, commentary, especialidade, tema, foco, subfoco, sub_subfoco, banca, year';

interface CanonicalSemanticQuestionRow extends Record<string, unknown> {
  id: string;
  code?: string | null;
  statement?: string | null;
  options?: unknown;
  correct_answer?: string | null;
  commentary?: string | null;
  especialidade?: string | null;
  tema?: string | null;
  foco?: string | null;
  subfoco?: string | null;
  sub_subfoco?: string | null;
  banca?: string | null;
  year?: number | null;
}

function normalizeQuestionOptions(rawOptions: unknown): QuestionFlashcardOptionInput[] {
  if (!Array.isArray(rawOptions)) return [];
  const letters = ['A', 'B', 'C', 'D', 'E'];
  return rawOptions
    .slice(0, 5)
    .map((item, idx) => {
      if (typeof item === 'string') {
        return { letter: letters[idx] || String(idx + 1), text: item };
      }
      if (item && typeof item === 'object') {
        const rec = item as Record<string, unknown>;
        return {
          letter: typeof rec.letter === 'string' && rec.letter.trim() ? rec.letter.trim() : letters[idx] || String(idx + 1),
          text: typeof rec.text === 'string' ? rec.text : '',
          explanation: typeof rec.explanation === 'string' ? rec.explanation : undefined
        };
      }
      return { letter: letters[idx] || String(idx + 1), text: '' };
    })
    .filter((o) => Boolean(o.text.trim()));
}

export async function POST(req: NextRequest) {
  try {
    // 1. Autenticação obrigatória + rate limit por usuário (10/min) + cota diária do plano gratuito
    const auth = await authenticateAiRequest(req, 10);
    if (auth.errorResponse || !auth.user) {
      return auth.errorResponse;
    }

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json(
        { success: false, error: 'Corpo da requisição inválido.' },
        { status: 400 }
      );
    }

    const rawQuestionId = typeof body.questionId === 'string' ? body.questionId.trim() : '';
    if (!validateQuestionId(rawQuestionId)) {
      return NextResponse.json(
        { success: false, error: 'Identificador de questão inválido.' },
        { status: 400 }
      );
    }

    const requestedCount = clampFlashcardSuggestionCount(body.count);
    const supabaseAdmin = getSupabaseAdmin();

    // 2. Busca canônica da questão no servidor (nunca confia em gabarito/comentário vindo do cliente)
    const [{ row }, profileResult] = await Promise.all([
      findCanonicalQuestionByIdOrCode<CanonicalSemanticQuestionRow>(
        supabaseAdmin,
        rawQuestionId,
        SEMANTIC_QUESTION_COLUMNS
      ),
      supabaseAdmin
        .from('profiles')
        .select('role')
        .eq('id', auth.user.id)
        .maybeSingle()
    ]);

    if (!row) {
      return NextResponse.json(
        { success: false, error: 'Questão não encontrada no banco oficial.' },
        { status: 404 }
      );
    }

    // 3. Blindagem estrita: sugestão automática liberada APENAS após o aluno responder à questão
    const isPrivileged = isPrivilegedRole(profileResult.data?.role);
    if (!isPrivileged) {
      const { data: userAnswerRow, error: answerError } = await supabaseAdmin
        .from('user_answers')
        .select('question_id')
        .eq('user_id', auth.user.id)
        .eq('question_id', row.id)
        .maybeSingle();

      if (answerError) {
        return NextResponse.json(
          { success: false, error: 'Não foi possível verificar o status da sua resposta.' },
          { status: 503 }
        );
      }

      if (!userAnswerRow) {
        return NextResponse.json(
          {
            success: false,
            requiresAnswer: true,
            error: 'Responda à questão antes de solicitar sugestões automáticas de flashcards.'
          },
          { status: 403 }
        );
      }
    }

    const rawOptions = normalizeQuestionOptions(row.options);
    const unpacked = unpackStructuredCommentary(row.commentary || '', rawOptions);
    const enrichedOptions = normalizeQuestionOptions(unpacked.options);

    // 4. Motor semântico de extração de conceitos e síntese de flashcards (1 a 5)
    const { systemInstruction, userPrompt } = buildSemanticQuestionFlashcardsPrompt({
      questionId: row.id,
      statement: row.statement || '',
      options: enrichedOptions,
      correctAnswer: row.correct_answer || '',
      commentary: unpacked.commentary || row.commentary || '',
      especialidade: row.especialidade,
      tema: row.tema,
      foco: row.foco,
      subfoco: row.subfoco,
      subSubfoco: row.sub_subfoco,
      banca: row.banca,
      year: row.year ? Number(row.year) : null,
      requestedCount
    });

    const rawAiResponse = await callGeminiAi(userPrompt, {
      temperature: 0.2,
      maxOutputTokens: 2048,
      responseMimeType: 'application/json',
      systemInstruction
    });

    const parsedJson = parseCleanJson<Record<string, unknown>>(rawAiResponse);
    const validated = validateAndNormalizeSuggestions(parsedJson, requestedCount);

    if (validated.suggestions.length === 0) {
      return NextResponse.json(
        {
          success: false,
          error: 'Não foi possível extrair sugestões válidas desta questão. Tente novamente.'
        },
        { status: 502 }
      );
    }

    return NextResponse.json({
      success: true,
      semanticSummary: validated.semanticSummary,
      requestedCount,
      suggestions: validated.suggestions
    });
  } catch (err: unknown) {
    console.error('[API /api/ai/question-flashcards] Erro ao sugerir flashcards:', err);
    return NextResponse.json(
      {
        success: false,
        error: safeErrorMessage(err, 'Falha ao gerar sugestões automáticas de flashcards.')
      },
      { status: 500 }
    );
  }
}
