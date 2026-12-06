import { NextRequest, NextResponse } from 'next/server';
import { callGeminiAi, parseCleanJson } from '@/lib/gemini';
import { reconcileAIFilters } from '@/utils/taxonomyMatcher';
import {
  AI_PROMPT_INJECTION_GUARD,
  authenticateAiRequest,
  sanitizeAiUntrustedInput,
  stripUnsafeAiHtml,
  wrapUntrustedAiData
} from '@/lib/aiProtection';
import { safeErrorMessage } from '@/utils/security';

export const dynamic = 'force-dynamic';

const KNOWN_SPECIALTIES = [
  'Clínica Médica',
  'Cirurgia Geral',
  'Pediatria',
  'Ginecologia',
  'Obstetrícia',
  'Medicina Preventiva e Social'
];

const KNOWN_BANCAS = [
  'ENARE', 'USP-SP', 'SUS-SP', 'UNICAMP', 'PSU-MG', 'AMRIGS', 'SURCE',
  'UNIFESP', 'UERJ', 'INEP Revalida', 'SES-PE', 'SES-DF', 'Einstein',
  'Santa Casa de SP', 'IAMSPE', 'UFRJ', 'FUVEST', 'FMABC', 'UFPR'
];

export async function POST(req: NextRequest) {
  try {
    // Blindagem de segurança: Autenticação obrigatória + Rate Limit estrito por usuário (máx 15/min)
    const auth = await authenticateAiRequest(req, 15);
    if (auth.errorResponse) {
      return auth.errorResponse;
    }

    const body = await req.json();
    const rawPrompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';

    if (!rawPrompt || rawPrompt.length < 3) {
      return NextResponse.json(
        { success: false, error: 'Por favor, descreva o que você deseja estudar.' },
        { status: 400 }
      );
    }

    if (rawPrompt.length > 500) {
      return NextResponse.json(
        { success: false, error: 'O texto excede o limite máximo permitido de 500 caracteres.' },
        { status: 400 }
      );
    }

    const prompt = sanitizeAiUntrustedInput(rawPrompt, 500);
    const currentYear = new Date().getFullYear();

    const systemInstruction = `${AI_PROMPT_INJECTION_GUARD}

Você é o assistente inteligente de busca e filtros do Banco de Questões de Residência Médica (133.000 questões médicas oficiais).
Sua missão é analisar criteriosamente a intenção do estudante informada na mensagem do usuário e converter para filtros formais da plataforma.

REGRAS OBRIGATÓRIAS:
1. QUANTIDADE: Extraia a quantidade EXATA de questões solicitada pelo usuário no texto (ex: se pediu "10 questões", retorne quantidade: 10; se pediu "25", retorne 25; se pediu "5", retorne 5). Se não houver quantidade mencionada, retorne null.
2. TAXONOMIA DA PLATAFORMA:
   - Especialidades válidas: ${JSON.stringify(KNOWN_SPECIALTIES)}
     (Mapeie termos como "Preventiva", "SUS", "Saúde Coletiva" para "Medicina Preventiva e Social". Termos como "Cirurgia" para "Cirurgia Geral". "Gineco" para "Ginecologia". "Obstetrícia" / "Parto" para "Obstetrícia".)
   - Bancas comuns: ${JSON.stringify(KNOWN_BANCAS)}
   - Modalidades válidas: "Residência Médica" ou "Revalida" (se o estudante mencionar Revalida, defina modalidades: ["Revalida"]. Caso contrário, default ["Residência Médica"]).
   - Dificuldades válidas: "Fácil", "Médio", "Difícil" ou "Todas".
   - Tipos de questão válidos: "Múltipla escolha", "Discursiva" ou "Todas".
   - Anos da prova: Considere o ano atual ${currentYear}. Se o aluno pedir "últimos 3 anos", retorne [${currentYear - 1}, ${currentYear - 2}, ${currentYear - 3}]. Se pedir "últimos 5 anos", retorne os 5 anos mais recentes. Se citar anos específicos (ex: 2023 e 2024), liste-os.
   - Temas, Focos e Subfocos: Identifique o tema, foco clínico ou subfoco com a maior aproximação técnica médica possível (ex: "pré-eclâmpsia", "sepse", "trauma abdominal", "cetoacidose", "asfixia perinatal", "desidratação").
   - Search (busca textual): Se o estudante citar tópicos farmacológicos, sinais clínicos específicos, síndromes raras, drogas ou diretrizes (ex: "sulfato de magnésio", "noradrenalina", "ATLS", "Glasgow", "escore de Alvarado", "manobra de Kristeller"), preencha o campo "search".

Responda ESTRITAMENTE em formato JSON com o seguinte schema:
{
  "summary": "Resumo clínico amigável e direto em 1 frase curta do que foi identificado",
  "quantidade": 10,
  "filters": {
    "especialidades": ["Nome da Especialidade se identificada"],
    "temas": ["Nome do Tema médico se identificado"],
    "focos": ["Foco clínico mais específico se houver (ex: Endometriose, Adenomiose, Pré-Eclâmpsia, Dengue)"],
    "subfocos": ["Subfoco específico se houver"],
    "subSubfocos": ["Subsubfoco de 5º nível se houver"],
    "apenasComImagem": false,
    "instituicoes": ["Sigla da banca se citada"],
    "modalidades": ["Residência Médica"],
    "anos": [2024, 2023],
    "dificuldade": "Todas",
    "tipoQuestao": "Todas",
    "search": "termo médico para busca se aplicável, ou string vazia"
  }
}`;

    const userPrompt = `Converta o objetivo de estudo abaixo em filtros JSON:\n${wrapUntrustedAiData('study_objective', prompt)}`;

    const rawResponse = await callGeminiAi(userPrompt, {
      temperature: 0.1,
      maxOutputTokens: 768,
      responseMimeType: 'application/json',
      systemInstruction
    });

    const parsed = parseCleanJson<{
      summary?: string;
      quantidade?: number;
      filters?: Record<string, unknown>;
    }>(rawResponse);

    // Reconcilia os filtros retornados com a taxonomia oficial do banco de dados (busca por semelhante)
    const reconciled = reconcileAIFilters(
      {
        ...(parsed.filters && typeof parsed.filters === 'object' && !Array.isArray(parsed.filters) ? parsed.filters : {}),
        quantidade: parsed.quantidade
      },
      prompt
    );

    return NextResponse.json({
      success: true,
      summary: stripUnsafeAiHtml(parsed.summary, 220) || 'Filtros identificados com sucesso.',
      quantidade: reconciled.quantidade,
      filters: reconciled.filters
    });
  } catch (err: unknown) {
    console.error('Erro no endpoint Smart Filter:', err);
    return NextResponse.json(
      {
        success: false,
        error: safeErrorMessage(err, 'Falha ao processar o filtro com Inteligência Artificial.')
      },
      { status: 500 }
    );
  }
}

