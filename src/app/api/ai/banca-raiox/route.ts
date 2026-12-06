import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase/adminClient';
import { resolveBancaList } from '@/services/questionService';
import { callGeminiAi, parseCleanJson } from '@/lib/gemini';
import {
  AI_PROMPT_INJECTION_GUARD,
  authenticateAiRequest,
  sanitizeAiUntrustedInput,
  stripUnsafeAiHtml,
  wrapUntrustedAiData
} from '@/lib/aiProtection';
import { safeErrorMessage } from '@/utils/security';

export const dynamic = 'force-dynamic';

const raioxCache = new Map<string, { data: Record<string, unknown>; timestamp: number }>();
const CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutos
const MAX_RAIOX_CACHE_ENTRIES = 100;

export async function POST(req: NextRequest) {
  try {
    // Blindagem de segurança: Autenticação obrigatória + Rate Limit estrito por usuário (máx 10/min)
    const auth = await authenticateAiRequest(req, 10);
    if (auth.errorResponse) {
      return auth.errorResponse;
    }

    const body = await req.json().catch(() => null);
    const bancaInput = typeof body?.banca === 'string' ? body.banca.replace(/[\u0000-\u001F<>`]/g, '').trim() : 'ENARE';
    // Canonicaliza removendo sufixos arbitrários após " - " para impedir bypass/evicção do cache global
    const bancaRaw = bancaInput.includes(' - ') ? bancaInput.split(' - ')[0].trim() : bancaInput;

    if (!bancaRaw || bancaRaw.length < 2 || bancaRaw.length > 60 || !/^[\p{L}\p{N}\s.\-\/()]+$/u.test(bancaRaw)) {
      return NextResponse.json({ success: false, error: 'Banca inválida ou excede o limite permitido.' }, { status: 400 });
    }

    const resolved = resolveBancaList([bancaRaw]);
    const bancaFilters = resolved.length > 0 ? resolved : [bancaRaw];
    const canonicalBanca = bancaFilters[0] || bancaRaw;
    const cacheKey = canonicalBanca.toUpperCase();
    const cached = raioxCache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
      return NextResponse.json({ success: true, ...cached.data });
    }

    // 1. Estatísticas reais do banco Supabase (projeção mínima segura)
    const supabase = getSupabaseAdmin();
    const { data: rows, count: totalCount, error } = await supabase
      .from('questions')
      .select('especialidade, tema, difficulty', { count: 'exact' })
      .in('banca', bancaFilters)
      .limit(1500);

    if (error) {
      console.warn('Erro ao consultar estatísticas da banca no Supabase:', error);
    }

    const totalQuestions = totalCount || rows?.length || 0;
    if (totalQuestions === 0) {
      return NextResponse.json(
        { success: false, error: 'Nenhuma questão encontrada para a banca informada.' },
        { status: 404 }
      );
    }
    const specialtyDist: Record<string, number> = {};
    const difficultyDist: Record<string, number> = { 'Fácil': 0, 'Médio': 0, 'Difícil': 0 };
    const temaFrequency: Record<string, number> = {};

    (rows || []).forEach((r) => {
      // Especialidade
      const esp = r.especialidade || 'Outros';
      specialtyDist[esp] = (specialtyDist[esp] || 0) + 1;

      // Dificuldade
      if (r.difficulty && difficultyDist[r.difficulty] !== undefined) {
        difficultyDist[r.difficulty] += 1;
      } else {
        difficultyDist['Médio'] += 1;
      }

      // Tema
      if (r.tema && r.tema.trim()) {
        const t = r.tema.trim();
        temaFrequency[t] = (temaFrequency[t] || 0) + 1;
      }
    });

    const topTemas = Object.entries(temaFrequency)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([tema, count]) => ({
        tema,
        count,
        percent: totalQuestions > 0 ? Math.round((count / (rows?.length || 1)) * 100) : 0
      }));

    // 2. Análise Pedagógica e Qualitativa da Banca com Gemini (systemInstruction isolada)
    const systemInstruction = `${AI_PROMPT_INJECTION_GUARD}

Você é o Diretor Pedagógico e Especialista em Bancas de Residência Médica do Brasil (ENARE, USP, SUS-SP, UNICAMP, AMRIGS, PSU-MG, etc.).
Gere um parecer analítico de altíssimo rendimento para o estudante de medicina com base nos dados estatísticos da banca fornecidos na mensagem do usuário.
Responda ESTRITAMENTE em formato JSON com o seguinte schema:
{
  "estiloEnunciados": "Descrição cirúrgica do tamanho e formato dos enunciados (ex: 'Casos clínicos extensos com parâmetros laboratoriais, gasometrias e achados de imagem' ou 'Questões diretas e conceituais')",
  "perfilGeral": "Parecer tático geral de 2 a 3 frases sobre o perfil de corte e foco da banca examinadora",
  "armadilhasComuns": "A pegadinha ou armadilha clássica mais frequente que essa banca usa para induzir o candidato ao erro",
  "diretrizesPrioritarias": "Diretrizes e consensos mais valorizados (ex: 'Ministério da Saúde, Diretrizes Brasileiras de Hipertensão SBC, FEBRASGO, ATLS')",
  "dicaDeOuro": "A dica definitiva de ouro para pontuar acima do percentil 90 nesta banca específica",
  "dificuldadePredominante": "Média" | "Alta" | "Muito Alta"
}`;

    const safeBanca = sanitizeAiUntrustedInput(bancaRaw, 80);
    const userPrompt = wrapUntrustedAiData(
      'exam_board_statistics',
      [
        `Banca examinadora: ${safeBanca}`,
        `Total de questões no acervo: ${totalQuestions}`,
        `Top temas mapeados: ${topTemas.map((t) => `${t.tema} (${t.count} questões)`).join(', ')}`
      ].join('\n')
    );

    let aiAnalysis: Record<string, string> = {
      estiloEnunciados: 'Casos clínicos com foco em tomada de conduta imediata e diagnóstico diferencial.',
      perfilGeral: `A banca ${canonicalBanca} prioriza situações frequentes de pronto-socorro e ambulatório com foco nas diretrizes nacionais.`,
      armadilhasComuns: 'Alternativas com condutas corretas porém em momentos clínicos trocados.',
      diretrizesPrioritarias: 'Consensos das Sociedades Brasileiras de Especialidades e Ministério da Saúde.',
      dicaDeOuro: 'Foque nos temas de maior prevalência e domine as condutas de primeira linha.',
      dificuldadePredominante: 'Alta'
    };

    let aiSucceeded = false;
    try {
      const rawAi = await callGeminiAi(userPrompt, {
        temperature: 0.2,
        maxOutputTokens: 1024,
        responseMimeType: 'application/json',
        systemInstruction
      });
      const parsedAi = parseCleanJson<Record<string, unknown>>(rawAi);
      const allowedDiffs = new Set(['Média', 'Alta', 'Muito Alta']);
      const diffCandidate = typeof parsedAi?.dificuldadePredominante === 'string' ? parsedAi.dificuldadePredominante.trim() : '';
      aiAnalysis = {
        estiloEnunciados: stripUnsafeAiHtml(parsedAi?.estiloEnunciados, 500) || aiAnalysis.estiloEnunciados,
        perfilGeral: stripUnsafeAiHtml(parsedAi?.perfilGeral, 600) || aiAnalysis.perfilGeral,
        armadilhasComuns: stripUnsafeAiHtml(parsedAi?.armadilhasComuns, 500) || aiAnalysis.armadilhasComuns,
        diretrizesPrioritarias: stripUnsafeAiHtml(parsedAi?.diretrizesPrioritarias, 400) || aiAnalysis.diretrizesPrioritarias,
        dicaDeOuro: stripUnsafeAiHtml(parsedAi?.dicaDeOuro, 500) || aiAnalysis.dicaDeOuro,
        dificuldadePredominante: allowedDiffs.has(diffCandidate) ? diffCandidate : aiAnalysis.dificuldadePredominante
      };
      aiSucceeded = true;
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      console.warn('Falha na análise Gemini para Raio-X da Banca:', msg);
    }

    const payload = {
      banca: canonicalBanca,
      totalQuestions,
      specialties: specialtyDist,
      difficulties: difficultyDist,
      topTemas,
      analysis: aiAnalysis
    };

    // Só persiste no cache global quando a resposta da IA foi validada com sucesso (nunca cacheia fallback de erro)
    if (aiSucceeded) {
      if (raioxCache.size >= MAX_RAIOX_CACHE_ENTRIES) {
        const oldestKey = raioxCache.keys().next().value;
        if (oldestKey) raioxCache.delete(oldestKey);
      }
      raioxCache.set(cacheKey, { data: payload, timestamp: Date.now() });
    }

    return NextResponse.json({
      success: true,
      ...payload
    });
  } catch (err: unknown) {
    console.error('Erro no endpoint Raio-X da Banca:', err);
    return NextResponse.json(
      { success: false, error: safeErrorMessage(err, 'Falha ao processar o Raio-X da banca.') },
      { status: 500 }
    );
  }
}
