import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase/adminClient';
import { callVertexAi } from '@/lib/vertexAi';
import { callGeminiAi } from '@/lib/gemini';
import { medicalKnowledgeService, KnowledgeChunk } from '@/services/medicalKnowledgeService';
import { guidelinesKnowledgeService } from '@/services/guidelinesKnowledgeService';
import { verifyAdminSession } from '@/lib/supabase/adminAuth';
import { sanitizePostgrestTerm, extractTrustedClientIpFromHeaders, safeErrorMessage } from '@/utils/security';
import { recordAuditEvent } from '@/lib/audit';
import { isAiRateLimited, AI_PROMPT_INJECTION_GUARD, sanitizeAiUntrustedInput, wrapUntrustedAiData } from '@/lib/aiProtection';
import { FocusExamAnalytics } from '@/types/analytics';
import { StudyMaterialItem } from '@/types/flashcards';

export const dynamic = 'force-dynamic';
export const maxDuration = 60; // Janela exclusiva de 60s dedicada 100% à qualidade do resumo

export interface StudyGeneratorRequest {
  especialidade: string;
  tema: string;
  foco: string;
  mode?: 'hybrid' | 'vertex_only' | 'aistudio_only';
  customGuidelineText?: string;
}

export interface ExamStatItem {
  name: string;
  shortName: string;
  percentage: number;
  questionCount: number;
  priority: 'Crítica' | 'Alta' | 'Média';
  color: string;
  themeClue: string;
}

const PALETTE = ['#3B82F6', '#10B981', '#EC4899', '#8B5CF6', '#F59E0B', '#06B6D4', '#64748B'];

export async function POST(req: NextRequest) {
  try {
    // Blindagem Crítica: A geração de resumos permanentes via Vertex AI Pro é estritamente restrita a Administradores/Curadores autenticados (sem porta M2M paralela x-admin-key)
    const clientIp = extractTrustedClientIpFromHeaders(req.headers);
    const auth = await verifyAdminSession(req);
    if (!auth.authorized) {
      return NextResponse.json(
        {
          success: false,
          error: auth.error || 'Acesso restrito exclusivamente a administradores e curadores médicos.'
        },
        { status: auth.status || 403 }
      );
    }
    const actorId = auth.user?.id || 'admin_session';
    const isM2M = Boolean(auth.isM2M);

    // Rate limit serverless-safe persistente no Supabase:
    // Protege contra Denial of Wallet em chamadas M2M automatizadas e administradores interativos
    if (isM2M) {
      if (await isAiRateLimited(`study_gen_m2m_${clientIp}`, 15)) {
        return NextResponse.json(
          { success: false, error: 'Limite M2M de geração de resumos atingido (15/min). Aguarde 1 minuto.' },
          { status: 429, headers: { 'Retry-After': '60' } }
        );
      }
    } else {
      if (await isAiRateLimited(`study_gen_${actorId}`, 5)) {
        return NextResponse.json(
          { success: false, error: 'Limite de geração de resumos atingido. Aguarde 1 minuto antes de solicitar novamente.' },
          { status: 429, headers: { 'Retry-After': '60' } }
        );
      }
    }
    const isPrivilegedUser = true;

    const body: StudyGeneratorRequest = await req.json();
    const {
      especialidade: rawEsp,
      tema: rawTema,
      foco: rawFoco,
      mode = 'hybrid',
      customGuidelineText: rawGuideline
    } = body;

    const especialidade = typeof rawEsp === 'string' ? rawEsp.trim().slice(0, 120) : '';
    const tema = typeof rawTema === 'string' ? rawTema.trim().slice(0, 120) : '';
    const foco = typeof rawFoco === 'string' ? rawFoco.trim().slice(0, 120) : '';
    const customGuidelineText = typeof rawGuideline === 'string' ? rawGuideline.slice(0, 30000) : undefined;

    if (!especialidade || !tema || !foco) {
      return NextResponse.json(
        { success: false, error: 'Especialidade, tema e foco são campos obrigatórios.' },
        { status: 400 }
      );
    }

    // =========================================================================
    // ETAPA 1: CENSO ESTATÍSTICO DAS QUESTÕES (SUPABASE)
    // Tolerância zero a dados falsos: se não houver dados, o resumo registra erro
    // =========================================================================
    let totalQuestions = 0;
    const subfocoMap = new Map<string, number>();
    let hasCensusError = false;
    const supabase = getSupabaseAdmin();

    try {
      const { data: questions, count } = await supabase
        .from('questions')
        .select('id, subfoco, banca, difficulty', { count: 'exact' })
        .or(`foco.ilike.%${sanitizePostgrestTerm(foco)}%,tema.ilike.%${sanitizePostgrestTerm(tema)}%`)
        .limit(1000);

      totalQuestions = count || questions?.length || 0;

      if (questions && questions.length > 0) {
        questions.forEach((q) => {
          const sub = (q.subfoco || 'Manejo Geral & Diagnóstico').trim();
          subfocoMap.set(sub, (subfocoMap.get(sub) || 0) + 1);
        });
      } else {
        hasCensusError = true;
      }
    } catch (dbErr) {
      console.warn('[StudyGenerator] Falha ao consultar questões no Supabase:', dbErr);
      hasCensusError = true;
    }

    const examStats: ExamStatItem[] = [];
    if (!hasCensusError && subfocoMap.size > 0 && totalQuestions > 0) {
      const sorted = Array.from(subfocoMap.entries()).sort((a, b) => b[1] - a[1]).slice(0, 7);
      sorted.forEach(([name, count], idx) => {
        const pct = Math.round((count / totalQuestions) * 100);
        examStats.push({
          name,
          shortName: name.length > 22 ? name.substring(0, 20) + '...' : name,
          percentage: pct,
          questionCount: count,
          priority: pct >= 30 ? 'Crítica' : pct >= 15 ? 'Alta' : 'Média',
          color: PALETTE[idx % PALETTE.length],
          themeClue: `Foco de cobrança frequente em bancas nacionais (ENARE, USP, etc.)`
        });
      });
    }

    // =========================================================================
    // ETAPA 2: RECUPERAÇÃO SEMÂNTICA TEMPORAL (1.337 DIRETRIZES + 350 LIVROS)
    // Priorização compulsória de consensos recentes (2024–2026 sobre antigos)
    // =========================================================================
    let retrievedChunksText = '';

    // 1. Busca no acervo de 1.337 Diretrizes Oficiais locais com time-decay
    try {
      const localGuidelines = await guidelinesKnowledgeService.retrieveTopGuidelines({
        especialidade,
        tema,
        foco,
        maxChunks: 4
      });

      if (localGuidelines.formattedText) {
        retrievedChunksText += localGuidelines.formattedText;
      }
    } catch (locErr) {
      console.warn('[StudyGenerator] Erro ao recuperar diretrizes locais:', locErr);
    }

    // 2. Busca complementar na base de 350 Livros Oficiais
    try {
      const specBooks = medicalKnowledgeService.getBooksBySpecialty(especialidade);
      if (specBooks && specBooks.length > 0) {
        const matchingBook = specBooks.find(b => 
          b.theme.toLowerCase().includes(foco.toLowerCase()) || 
          b.theme.toLowerCase().includes(tema.toLowerCase())
        );

        if (matchingBook) {
          const bookContent = await medicalKnowledgeService.fetchBookContent(matchingBook.storagePath);
          if (bookContent && bookContent.chunks) {
            const relevant = bookContent.chunks
              .filter((c: KnowledgeChunk) => 
                c.content.toLowerCase().includes(foco.toLowerCase()) || 
                c.content.toLowerCase().includes(tema.toLowerCase())
              )
              .slice(0, 4);

            if (relevant.length > 0) {
              const bookChunks = relevant.map((c: KnowledgeChunk) => `[TRATADO DE REFERÊNCIA: ${matchingBook.theme}]\n${c.content}`).join('\n\n');
              retrievedChunksText += (retrievedChunksText ? '\n\n---\n\n' : '') + bookChunks;
            }
          }
        }
      }
    } catch (knowledgeErr) {
      console.warn('[StudyGenerator] Falha ao consultar medicalKnowledgeService:', knowledgeErr);
    }

    let summaryMarkdown = '';
    const providersUsed: Record<string, string> = {};
    const examStatsJsonString = examStats.length > 0
      ? JSON.stringify({ totalQuestions, items: examStats }, null, 2)
      : '{}';

    const safeEspecialidade = sanitizeAiUntrustedInput(especialidade, 80);
    const safeTema = sanitizeAiUntrustedInput(tema, 120);
    const safeFoco = sanitizeAiUntrustedInput(foco, 120);
    const safeGuidelineBlock = customGuidelineText
      ? `\n\n[DIRETRIZ ADICIONAL ENVIADA PELO PRECEPTOR]:\n${sanitizeAiUntrustedInput(customGuidelineText, 30000)}`
      : '';
    const wrappedGuidelinesData = wrapUntrustedAiData(
      'guideline_chunks_and_references',
      `${sanitizeAiUntrustedInput(retrievedChunksText, 35000)}${safeGuidelineBlock}` ||
        'Utilize as diretrizes médicas oficiais vigentes mais recentes (2024-2026) das sociedades brasileiras e internacionais.'
    );

    const wrappedStudyRequest = wrapUntrustedAiData(
      'study_request_parameters',
      [
        `Especialidade: ${safeEspecialidade}`,
        `Tema: ${safeTema}`,
        `Foco: ${safeFoco}`
      ].join('\n')
    );

    const summaryPrompt = `
Solicitação de resumo clínico:
${wrappedStudyRequest}

DADOS ESTATÍSTICOS DO BANCO DE QUESTÕES (insira na seção 1 dentro de \`\`\`exam-stats):
${examStatsJsonString}

TRECHOS DA BASE DE DIRETRIZES OFICIAIS E LIVROS:
${wrappedGuidelinesData}
`;

    const systemInstruction = `${AI_PROMPT_INJECTION_GUARD}

Você é o Preceptor Sênior da Plataforma Banco Residência.
Sua missão é redigir o RESUMO CLÍNICO PADRÃO-OURO de Alto Rendimento para a especialidade, tema e foco informados no bloco study_request_parameters da mensagem do usuário.

OBEDEÇA ESTRITAMENTE AO DESIGN SYSTEM CANÔNICO (med-study-design-system v2.8.0):

1. NÃO crie título H1 no corpo do texto (o leitor da plataforma já renderiza o título oficial).
2. Seção 1 obrigatória: "## 1. O Que Mais Cai nas Provas de Residência Médica"
   - Apresente um parágrafo analítico curto mencionando a cobrança nas bancas líderes (ENARE, USP, UNICAMP, PSU-MG).
   - Insira o token do componente Donut Recharts serializando os dados reais em JSON dentro de \`\`\`exam-stats.
3. PROIBIÇÃO ABSOLUTA DE META-TÍTULOS ABSTRATOS:
   - CADA CABEÇALHO ## DEVE CONTER O NOME CLÍNICO REAL DA PATOLOGIA, CRITÉRIO, ESTADIAMENTO OU CONDUTA.
4. SEÇÃO MANDATÓRIA DE RUPTURA DE PARADIGMA:
   ### 🔄 O Que Mudou na Diretriz Recente? (Ruptura de Paradigma)
   Apresente tabela comparativa: | Ponto de Conduta | Prática Antiga (Pegadinha Frequente das Bancas) | Nova Conduta Oficial Homologada | Diretriz Vigente / Ano |
5. ESQUEMAS VISUAIS NATIVOS EM MATRIZ 2x2 (GRADE) & TABELAS.
6. ALGORITMO DECISÓRIO & PASSO A PASSO SINTÉTICO (PROIBIDO MERMAID ESCURO E SVGs ARTIFICIAIS).
7. FÓRMULAS MÉDICAS EM KATEX: $$\\text{Nome} = \\frac{A}{B}$$
8. CAIXAS DE AVISO: > [!WARNING] Armadilha Clássica de Prova: [...]
9. SEÇÃO FINAL NO RODAPÉ: "## Diretrizes Oficiais & Consensos de Referência".
Responda apenas com o markdown canônico, sem saudações, sem HTML executável e sem comentários introdutórios.`;

    if (mode === 'vertex_only' || mode === 'hybrid') {
      const vertexRes = await callVertexAi({
        prompt: summaryPrompt,
        systemInstruction,
        model: 'gemini-1.5-pro-002',
        temperature: 0.1,
        maxOutputTokens: 8192
      });

      summaryMarkdown = vertexRes.content;
      providersUsed.summary = `${vertexRes.provider} (${vertexRes.modelUsed})`;
    } else {
      summaryMarkdown = await callGeminiAi(summaryPrompt, {
        temperature: 0.1,
        maxOutputTokens: 8192,
        responseMimeType: 'text/plain',
        systemInstruction
      });
      providersUsed.summary = 'google_ai_studio (gemini-flash)';
    }

    // Sanitização determinística da saída do modelo antes do quality gate e da persistência
    const unsafeHtmlPattern = /<(?:script|iframe|object|embed|svg|form|meta|base)\b|\bon[a-z]+\s*=|(?:javascript|vbscript):|data:text\/html/i;
    const hadUnsafeHtmlInOutput = Boolean(summaryMarkdown && unsafeHtmlPattern.test(summaryMarkdown));
    if (summaryMarkdown) {
      summaryMarkdown = summaryMarkdown
        .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
        .replace(/<iframe\b[^<]*(?:(?!<\/iframe>)<[^<]*)*<\/iframe>/gi, '')
        .replace(/<(?:object|embed|svg|form|meta|base)\b[^>]*>/gi, '')
        .replace(/\bon[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
        .replace(/\b(?:javascript|vbscript):/gi, '')
        .replace(/data:text\/html/gi, '')
        .slice(0, 120_000);
    }

    // =========================================================================
    // ETAPA 4: QUALITY GATE & VALIDAÇÃO AUTOMATIZADA
    // =========================================================================
    const validationChecks: Array<{ check: string; status: 'passed' | 'warning' | 'failed'; detail: string }> = [];

    if (summaryMarkdown) {
      // 1. Proibição de Mermaid escuro
      const hasMermaid = summaryMarkdown.includes('```mermaid');
      validationChecks.push({
        check: 'CHECK-DESIGN-MERMAID: Zero diagramas Mermaid escuros',
        status: hasMermaid ? 'failed' : 'passed',
        detail: hasMermaid ? 'Mermaid escuro detectado no resumo. Deve ser substituído por componentes nativos.' : 'Resumo limpo sem blocos Mermaid.'
      });

      // 2. Referências no rodapé
      const hasRefBottom = summaryMarkdown.toLowerCase().includes('diretrizes oficiais') || summaryMarkdown.toLowerCase().includes('referências');
      validationChecks.push({
        check: 'CHECK-DESIGN-REFS: Referências no rodapé',
        status: hasRefBottom ? 'passed' : 'warning',
        detail: hasRefBottom ? 'Seção de diretrizes posicionada no rodapé.' : 'Seção de referências ausente.'
      });

      // 3. Proibição de SVGs sintéticos
      const hasSvg = summaryMarkdown.includes('data:image/svg+xml');
      validationChecks.push({
        check: 'CHECK-DESIGN-SVG: Zero SVGs sintéticos',
        status: hasSvg ? 'failed' : 'passed',
        detail: hasSvg ? 'SVGs sintéticos detectados.' : 'Zero SVGs artificiais.'
      });

      // 4. Verificação de Titulação Semântica Clínica (sem meta-títulos)
      const hasMetaTitles = /##\s*(\d+\.)?\s*(Definições|Algoritmo Decisório|Matriz 2x2)/i.test(summaryMarkdown);
      validationChecks.push({
        check: 'CHECK-DESIGN-TITLES: Titulação clínica médica semântica',
        status: hasMetaTitles ? 'failed' : 'passed',
        detail: hasMetaTitles
          ? 'Meta-títulos genéricos encontrados ("Definições" ou "Algoritmo Decisório"). Devem ser substituídos por títulos clínicos reais.'
          : 'Títulos semânticos clínicos corretos para a barra de navegação rápida.'
      });

      // 5. Verificação da Seção "O Que Mudou na Diretriz Recente"
      const hasGuidelineChanges = summaryMarkdown.includes('O Que Mudou na Diretriz') || summaryMarkdown.includes('Ruptura de Paradigma');
      validationChecks.push({
        check: 'CHECK-DESIGN-CHANGES: Tabela de Mudanças de Diretriz (Antes vs Agora)',
        status: hasGuidelineChanges ? 'passed' : 'warning',
        detail: hasGuidelineChanges
          ? 'Seção comparativa de transição de diretriz e distratores de prova presente.'
          : 'Recomenda-se incluir a seção "O Que Mudou na Diretriz Recente" para patologias com atualizações.'
      });

      // 6. Verificação do Bloco Donut e Censo Estatístico
      const hasValidExamStats = summaryMarkdown.includes('```exam-stats') && !summaryMarkdown.includes('```exam-stats\n{}\n') && examStats.length > 0;
      validationChecks.push({
        check: 'CHECK-DESIGN-CENSUS: Dados do Censo Real no Donut Recharts',
        status: hasValidExamStats ? 'passed' : 'failed',
        detail: hasValidExamStats
          ? `Donut parametrizado com ${examStats.length} fatias do censo real de questões.`
          : 'ERRO: Dados do censo ausentes ou vazios no bloco exam-stats. A plataforma proíbe dados falsos.'
      });

      // 7. Bloqueio de HTML/URIs perigosos retornados pelo LLM (força revisão manual como draft)
      validationChecks.push({
        check: 'CHECK-SECURITY-HTML: Zero HTML executável ou links javascript:',
        status: hadUnsafeHtmlInOutput ? 'failed' : 'passed',
        detail: hadUnsafeHtmlInOutput
          ? 'Conteúdo HTML/URI inseguro detectado e removido; resumo retido em rascunho para revisão humana.'
          : 'Saída livre de tags executáveis e esquemas perigosos.'
      });
    }

    // Formata o StudyMaterialItem pronto para a plataforma
    const slugFoco = foco.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
    const specPrefix = especialidade.toLowerCase().slice(0, 3);

    const recurrenceStats: FocusExamAnalytics | undefined = examStats.length > 0 ? {
      focusSlug: slugFoco,
      specialty: especialidade,
      theme: tema,
      focus: foco,
      totalQuestions,
      timeframeRange: '2017-2026',
      version: 1,
      donutSlices: examStats.map((st, i) => ({
        id: i + 1,
        name: st.name,
        shortName: st.shortName,
        percentage: st.percentage,
        questionCount: st.questionCount,
        priority: st.priority,
        color: st.color,
        trend: 'estavel' as const,
        trendLabel: '🏛️ Clássico de Prova',
        takeaway: st.themeClue
      })),
      bancaBreakdown: {},
      topTraps: [],
      auditHash: `audit-${slugFoco}-${totalQuestions}`,
      needsRecalc: false,
      lastRecalculatedAt: new Date().toISOString(),
      status: 'certified'
    } : undefined;

    const studyMaterialItem: StudyMaterialItem = {
      id: `mat-${specPrefix}-${slugFoco}`,
      focusId: `focus-${slugFoco}`,
      title: `${foco}: Resumo Padrão-Ouro de Alto Rendimento`,
      specialty: especialidade,
      theme: tema,
      focus: foco,
      readTimeMinutes: Math.max(6, Math.round(summaryMarkdown.split(/\s+/).length / 140)),
      lastUpdatedYear: 2026,
      guidelineBadge: 'Consenso Oficial & Evidência Padrão-Ouro',
      summarySnippet: `Síntese clínica e condutas de alto rendimento para ${foco} baseadas em ${totalQuestions} questões analisadas nas principais bancas examinadoras.`,
      keyPoints: [
        `Censo estatístico real com ${totalQuestions} questões mapeadas no Donut Recharts.`,
        `Passo a passo da cascata decisória e condutas imediatas de emergência.`,
        `Alertas de pegadinhas e distratores de diretrizes anteriores nas bancas ENARE, USP e estaduais.`
      ],
      markdownContent: summaryMarkdown,
      recurrenceStats
    };

    // =========================================================================
    // ETAPA 5: PERSISTÊNCIA PERMANENTE NO SUPABASE (public.study_materials)
    // Os resumos gerados pelo preceptor tornam-se parte permanente da plataforma
    // =========================================================================
    let savedToSupabase = false;
    let supabaseSaveError: string | null = null;

    if (!isPrivilegedUser) {
      supabaseSaveError = 'Apenas administradores ou curadores podem publicar resumos oficiais no acervo permanente.';
    } else {
      try {
        const supabaseAdmin = getSupabaseAdmin();
      const { error: upsertErr } = await supabaseAdmin
        .from('study_materials')
        .upsert(
          {
            id: studyMaterialItem.id,
            focus_id: studyMaterialItem.focusId || null,
            title: studyMaterialItem.title,
            specialty: studyMaterialItem.specialty,
            theme: studyMaterialItem.theme,
            focus: studyMaterialItem.focus,
            read_time_minutes: studyMaterialItem.readTimeMinutes,
            last_updated_year: studyMaterialItem.lastUpdatedYear,
            guideline_badge: studyMaterialItem.guidelineBadge || 'Consenso Oficial & Evidência Padrão-Ouro',
            summary_snippet: studyMaterialItem.summarySnippet,
            markdown_content: studyMaterialItem.markdownContent,
            key_points: studyMaterialItem.keyPoints,
            status: validationChecks.some((c) => c.status === 'failed') ? 'draft' : 'published',
            updated_at: new Date().toISOString()
          },
          { onConflict: 'id' }
        );

      if (upsertErr) {
        console.error('[StudyGenerator] Erro ao persistir material permanente no Supabase:', upsertErr);
        supabaseSaveError = 'Falha ao persistir o resumo no banco de dados.';
      } else {
        savedToSupabase = true;
        recordAuditEvent({
          userId: auth.user?.id || null,
          userEmail: auth.user?.email || null,
          userRole: auth.role || 'admin',
          action: 'MANUAL_OVERRIDE',
          entityType: 'system',
          entityId: studyMaterialItem.id,
          newValues: {
            especialidade,
            tema,
            foco,
            status: validationChecks.some((c) => c.status === 'failed') ? 'draft' : 'published',
            hadUnsafeHtmlInOutput
          },
          reason: 'Geração automatizada de resumo clínico via IA',
          ipAddress: clientIp,
          userAgent: req.headers.get('user-agent')
        }).catch((e) => console.warn('[StudyGenerator] Aviso ao auditar:', e));
      }
    } catch (saveEx: unknown) {
      const saveErrMsg = saveEx instanceof Error ? saveEx.message : String(saveEx);
      console.warn('[StudyGenerator] Exceção ao persistir no Supabase:', saveErrMsg);
      supabaseSaveError = 'Falha interna ao salvar resumo gerado.';
      }
    }

    return NextResponse.json({
      success: true,
      meta: {
        especialidade,
        tema,
        foco,
        generatedAt: new Date().toISOString(),
        totalExamQuestionsAudited: totalQuestions,
        providersUsed
      },
      statistics: {
        totalQuestions,
        donutData: examStats,
        hasCensusError: examStats.length === 0
      },
      summaryMarkdown,
      studyMaterialItem,
      persistence: {
        savedToSupabase,
        error: supabaseSaveError
      },
      qualityGate: {
        passed: !validationChecks.some(c => c.status === 'failed'),
        checks: validationChecks
      }
    });
  } catch (error: unknown) {
    console.error('[StudyGenerator] Erro interno:', error);
    return NextResponse.json(
      { success: false, error: safeErrorMessage(error, 'Falha no pipeline de geração do resumo.') },
      { status: 500 }
    );
  }
}
