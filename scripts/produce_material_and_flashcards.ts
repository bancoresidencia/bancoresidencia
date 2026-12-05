#!/usr/bin/env npx tsx
/**
 * produce_material_and_flashcards.ts
 * Motor de Produção de Resumos, Submateriais por Subfoco, Imagens WebP e Flashcards.
 * Segue estritamente a Skill: .agents/skills/summary-flashcard-producer/SKILL.md
 *
 * Uso:
 *   npx tsx scripts/produce_material_and_flashcards.ts --focus-slug obstetricia--puerperio-e-lactacao--infeccao-puerperal --dry-run
 *   npx tsx scripts/produce_material_and_flashcards.ts --focus-slug obstetricia--puerperio-e-lactacao--infeccao-puerperal --fetch-images --save-draft
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createClient } from '@supabase/supabase-js';
import { callGeminiAi, parseCleanJson } from '../src/lib/gemini';
import type {
  DossierSubfocoChapter,
  FocusProductionDossier
} from '../src/utils/focusDossierBuilder';
import {
  consolidateFocusSummaryMarkdown,
  extractGuidelineContextText,
  resolveChapterInlineQuestionBlock,
  sanitizeClinicalMarkdown,
  slugifyChapterSection,
  validateGeneratedFlashcards,
  type ProducedOfficialFlashcard,
  type ProducedSubmaterial
} from '../src/utils/materialProductionHelpers';
import { slugifyHeading } from '../src/utils/materialMarkdownParser';

function loadEnvLocalIfNeeded(): void {
  const envPath = path.resolve(process.cwd(), '.env.local');
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIndex = trimmed.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = trimmed.slice(0, eqIndex).trim();
    let val = trimmed.slice(eqIndex + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = val;
  }
}

function resolveMedicalImageMarkers(markdown: string, fetchImages: boolean): string {
  const markerRegex = /\[IMAGE_NEED:\s*([^\]]+)\]/gi;
  return markdown.replace(markerRegex, (_full, rawQuery: string) => {
    const query = rawQuery.trim();
    if (!fetchImages) return '';

    try {
      const out = execFileSync(
        'python',
        [
          'scripts/fetch_medical_image.py',
          '--query',
          query,
          '--limit',
          '1',
          '--output-dir',
          'public/images/medical'
        ],
        { encoding: 'utf8', timeout: 25000 }
      );
      const parsed = JSON.parse(out) as Array<{
        local_path?: string;
        citation?: string;
      }>;
      const first = Array.isArray(parsed) ? parsed[0] : null;
      if (first?.local_path) {
        const publicSrc = first.local_path.replace(/^public/, '').replace(/\\/g, '/');
        const alt = first.citation ? `${query} (${first.citation})` : query;
        return `![${alt}](${publicSrc})`;
      }
    } catch {
      // Se não encontrar imagem livre validada, remove o marcador sem inventar URL
    }
    return '';
  });
}

async function produceSubmaterialChapter(
  dossier: FocusProductionDossier,
  chapter: DossierSubfocoChapter,
  guidelineContext: string,
  previousChaptersDigest: string,
  fetchImages: boolean
): Promise<ProducedSubmaterial> {
  const subSubSummary = chapter.subSubfocos
    .map(
      (s) =>
        `- ${s.label}: ${s.questionCount} questões (${s.percentageWithinSubfoco}%, calor ${s.heatScore}/100) | Bancas: ${s.bancas.join(', ') || 'Geral'}`
    )
    .join('\n');

  const questionsSummary = chapter.sampleQuestions
    .slice(0, 10)
    .map((q, idx) => {
      const stmt = q.statement.replace(/\s+/g, ' ').slice(0, 320);
      const comm = (q.commentary || '').replace(/\s+/g, ' ').slice(0, 260);
      return `[Q${idx + 1} | ${q.institution || 'Banca'} ${q.year || ''}] ${stmt}${comm ? ` || Gabarito/Comentário: ${comm}` : ''}`;
    })
    .join('\n');

  const prompt = `Você é professor médico sênior redigindo o Capítulo ${chapter.chapterOrder} do resumo de "${dossier.foco}" (${dossier.especialidade} > ${dossier.tema}).
Subfoco deste capítulo: "${chapter.label}" (${chapter.questionCount} questões no foco, calor ${chapter.heatScore}/100).

REGRAS ESTRITAS:
1. BASE TEÓRICA: Use EXCLUSIVAMENTE as diretrizes abaixo. Nunca invente doses, critérios ou recomendações fora das diretrizes.
2. ZERO REPETIÇÃO: Consulte o resumo dos capítulos anteriores abaixo. NÃO repita explicações completas já dadas; faça apenas remissão breve ("conforme visto no Capítulo X") e aprofunde exclusivamente o tema deste capítulo.
3. MAPA DE CALOR: Dê maior profundidade aos Sub-subfocos com maior calor e questões abaixo.
4. LINGUAGEM & SINTAXE LIMPA: Fluida, médica e objetiva. Para comparações/unidades simples use Unicode puro (≥ 38,0 °C, > 18 h, ≤ 48 h, →, ×) — PROIBIDO usar $...$ para números/comparações simples. Use KaTeX ($...$) APENAS em fórmulas reais. PROIBIDO usar blocos de código \`\`\` exceto JSON 100% válido em \`\`\`clinical-scheme\`\`\`.
5. DESTAQUES OBRIGATÓRIOS (use apenas os aplicáveis, sem emojis literais):
   - > [!IMPORTANT] Isso vai cair!
   - > [!NOTE] Importante!
   - > [!TIP] Decore isso
   - > [!WARNING] Armadilha na prova
   - > [!TIP] Dica
6. VISUAIS OBRIGATÓRIOS: Inclua tabela comparativa Markdown, bloco \`\`\`clinical-scheme\`\`\` JSON válido para fluxos de decisão, e marcador [IMAGE_NEED: termo médico em inglês] para imagens clínicas/anatômicas pertinentes.

RESUMO DOS CAPÍTULOS ANTERIORES (NÃO REPETIR CONTEÚDO):
${previousChaptersDigest || 'Este é o primeiro capítulo do resumo.'}

SUB-SUBFOCOS (PONTOS DO CAPÍTULO):
${subSubSummary || '- Cobrir integralmente o subfoco conforme a diretriz.'}

AMOSTRA DE QUESTÕES REAIS (PARA CALIBRAR CALOR E ARMADILHAS):
${questionsSummary || 'Sem amostra prévia; priorizar núcleo da diretriz.'}

DIRETRIZES OFICIAIS NA ÍNTEGRA:
${guidelineContext || 'Diretriz não anexada em texto; atenha-se estritamente ao consenso médico brasileiro vigente para este subfoco.'}

Retorne APENAS o Markdown do capítulo (sem cercas \`\`\`markdown), iniciando com subtítulos ### para os subtópicos.`;

  const rawMarkdown = await callGeminiAi(prompt, {
    temperature: 0.25,
    responseMimeType: 'text/plain'
  });

  const withImages = resolveMedicalImageMarkers(rawMarkdown.trim(), fetchImages);
  const cleanedMarkdown = sanitizeClinicalMarkdown(withImages);
  const headingText = `${chapter.chapterOrder}. ${chapter.label}`;
  const sectionId = slugifyHeading(headingText, chapter.chapterOrder) ||
    slugifyChapterSection(chapter.chapterOrder, chapter.label);

  return {
    chapterOrder: chapter.chapterOrder,
    nodeKey: chapter.nodeKey,
    title: chapter.label,
    markdownContent: cleanedMarkdown,
    heatScore: chapter.heatScore,
    inlineBlock: resolveChapterInlineQuestionBlock(chapter, sectionId),
    guidelineIds: dossier.guidelines.map((g) => g.id)
  };
}

async function produceChapterFlashcards(
  dossier: FocusProductionDossier,
  chapter: DossierSubfocoChapter,
  submaterialMarkdown: string
): Promise<ProducedOfficialFlashcard[]> {
  const prompt = `Você é especialista em repetição espaçada (FSRS) criando flashcards Frente/Verso objetivos e sem prolixidade.
Baseie-se integralmente no capítulo abaixo e no mapa de calor de "${dossier.foco} > ${chapter.label}".

Classifique CADA flashcard em:
- "essential": Essencial (alta incidência no mapa de calor, conduta de primeira linha, critérios de "Isso vai cair!" ou "Armadilha na prova")
- "standard": Não Essencial (detalhe complementar da diretriz, segunda linha ou nuance de corte alto)

Sub-subfocos existentes: ${chapter.subSubfocos.map((s) => s.label).join('; ') || chapter.label}

TEXTO DO CAPÍTULO:
${submaterialMarkdown.slice(0, 14000)}

Responda ESTRITAMENTE em JSON válido com um array "cards":
{
  "cards": [
    {
      "front": "Pergunta clínica direta ou cloze objetivo",
      "back": "Resposta cirúrgica e objetiva",
      "commentary": "Justificativa curta ancorada na diretriz",
      "priority": "essential" | "standard",
      "sub_subfoco": "Nome exato do sub-subfoco relacionado (ou vazio)",
      "guideline_ref": "Nome da diretriz"
    }
  ]
}`;

  const rawJson = await callGeminiAi(prompt, {
    temperature: 0.2,
    responseMimeType: 'application/json'
  });
  const parsed = parseCleanJson<{ cards?: unknown }>(rawJson);
  return validateGeneratedFlashcards(parsed.cards, dossier, chapter);
}

async function main(): Promise<void> {
  loadEnvLocalIfNeeded();
  const args = process.argv.slice(2);
  const slugIdx = args.indexOf('--focus-slug');
  const focusSlug = slugIdx >= 0 ? args[slugIdx + 1] : '';
  const fetchImages = !args.includes('--no-fetch-images');
  const saveDraft = args.includes('--save-draft');

  if (!focusSlug) {
    throw new Error('Uso obrigatório: --focus-slug <material_slug> [--fetch-images] [--save-draft]');
  }

  const dossierPath = path.resolve(
    process.cwd(),
    'data',
    'production_dossiers',
    `${focusSlug}.json`
  );
  if (!fs.existsSync(dossierPath)) {
    throw new Error(`Dossiê não encontrado em ${dossierPath}. Execute build_focus_production_dossier.ts antes.`);
  }

  const dossier = JSON.parse(fs.readFileSync(dossierPath, 'utf8')) as FocusProductionDossier;
  const guidelineContext = extractGuidelineContextText(dossier.guidelines);

  console.log(
    `[produce] Iniciando produção para "${dossier.foco}" (${dossier.chapters.length} capítulos)...`
  );

  const submaterials: ProducedSubmaterial[] = [];
  const allFlashcards: ProducedOfficialFlashcard[] = [];
  const digestLines: string[] = [];

  for (const chapter of dossier.chapters) {
    console.log(`[produce] Capítulo ${chapter.chapterOrder}/${dossier.chapters.length}: ${chapter.label}...`);
    const sub = await produceSubmaterialChapter(
      dossier,
      chapter,
      guidelineContext,
      digestLines.join('\n'),
      fetchImages
    );
    submaterials.push(sub);
    const headings = sub.markdownContent
      .split(/\r?\n/)
      .filter((l) => /^###\s+/.test(l))
      .map((l) => l.replace(/^###\s+/, '').trim())
      .slice(0, 6);
    digestLines.push(
      `- Capítulo ${chapter.chapterOrder} (${chapter.label}): abordou ${headings.join(', ') || chapter.label}.`
    );

    const cards = await produceChapterFlashcards(dossier, chapter, sub.markdownContent);
    allFlashcards.push(...cards);
  }

  const consolidated = consolidateFocusSummaryMarkdown(dossier, submaterials);

  const outputPreviewPath = path.resolve(
    process.cwd(),
    'data',
    'produced_materials',
    `${dossier.focusSlug}.json`
  );
  fs.mkdirSync(path.dirname(outputPreviewPath), { recursive: true });
  fs.writeFileSync(
    outputPreviewPath,
    JSON.stringify(
      {
        focusSlug: dossier.focusSlug,
        focusKey: dossier.focusKey,
        summaryMarkdown: consolidated.summaryMarkdown,
        inlineBlocks: consolidated.inlineBlocks,
        linkedQuestionIds: consolidated.linkedQuestionIds,
        submaterials,
        flashcards: allFlashcards
      },
      null,
      2
    ),
    'utf8'
  );
  console.log(`[produce] Pacote salvo em ${outputPreviewPath} (${allFlashcards.length} flashcards).`);

  if (!saveDraft) {
    console.log('[produce] Modo dry-run ativo (use --save-draft para gravar no Supabase como draft).');
    return;
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secretKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !secretKey) {
    throw new Error('NEXT_PUBLIC_SUPABASE_URL e SUPABASE_SECRET_KEY são obrigatórios para --save-draft.');
  }
  const supabase = createClient(supabaseUrl, secretKey, {
    auth: { persistSession: false }
  });

  const materialId = `mat-${dossier.focusSlug}`;
  const { error: matErr } = await supabase.from('study_materials').upsert(
    {
      id: materialId,
      slug: dossier.focusSlug,
      focus_key: dossier.focusKey,
      title: dossier.foco,
      specialty: dossier.especialidade,
      theme: dossier.tema,
      focus: dossier.foco,
      markdown_content: consolidated.summaryMarkdown,
      summary_markdown: consolidated.summaryMarkdown,
      inline_blocks: consolidated.inlineBlocks,
      linked_question_ids: consolidated.linkedQuestionIds,
      guideline_badge: dossier.guidelines[0]
        ? `${dossier.guidelines[0].organization} (${dossier.guidelines[0].editionYear})`
        : null,
      status: 'draft'
    },
    { onConflict: 'id' }
  );
  if (matErr) throw new Error(`Erro ao gravar study_materials: ${matErr.message}`);

  for (const sub of submaterials) {
    const { error: subErr } = await supabase.from('study_submaterials').upsert(
      {
        material_id: materialId,
        focus_key: dossier.focusKey,
        node_key: sub.nodeKey,
        chapter_order: sub.chapterOrder,
        title: sub.title,
        markdown_content: sub.markdownContent,
        heat_score: sub.heatScore,
        inline_questions: sub.inlineBlock,
        guideline_ids: sub.guidelineIds,
        status: 'draft',
        updated_at: new Date().toISOString()
      },
      { onConflict: 'focus_key,node_key' }
    );
    if (subErr) throw new Error(`Erro ao gravar study_submaterials: ${subErr.message}`);
  }

  if (allFlashcards.length > 0) {
    const { error: fcErr } = await supabase.from('official_flashcards').insert(
      allFlashcards.map((fc) => ({
        node_key: fc.nodeKey,
        focus_key: fc.focusKey,
        especialidade: fc.especialidade,
        tema: fc.tema,
        foco: fc.foco,
        subfoco: fc.subfoco,
        sub_subfoco: fc.subSubfoco,
        front: fc.front,
        back: fc.back,
        commentary: fc.commentary,
        priority: fc.priority,
        guideline_ref: fc.guidelineRef,
        source_question_ids: fc.sourceQuestionIds,
        status: 'draft'
      }))
    );
    if (fcErr) throw new Error(`Erro ao gravar official_flashcards: ${fcErr.message}`);
  }

  console.log('[produce] Rascunho gravado no Supabase (status = draft).');
}

main().catch((err) => {
  console.error('[produce] FALHA:', err?.message || err);
  process.exit(1);
});
