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
import { callGeminiAi, generateGeminiMedicalImage, parseCleanJson } from '../src/lib/gemini';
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

interface FetchedMedicalImage {
  localPath: string;
  citationMarkdown: string;
}

function tryFetchMedicalImageMarkdown(query: string): FetchedMedicalImage | null {
  try {
    const out = execFileSync(
      'python',
      [
        'scripts/fetch_medical_image.py',
        '--quick',
        query,
        '--context',
        'resumo'
      ],
      { encoding: 'utf8', timeout: 25000 }
    );
    const parsed = JSON.parse(out) as {
      success?: boolean;
      local_path?: string;
      citation_markdown?: string;
    };
    if (parsed?.success && parsed.local_path) {
      const publicSrc = parsed.local_path.replace(/^public/, '').replace(/\\/g, '/');
      return {
        localPath: parsed.local_path,
        citationMarkdown: parsed.citation_markdown || `![${query}](${publicSrc})`
      };
    }
  } catch {
    return null;
  }
  return null;
}

async function verifyCandidateImageWithVision(
  localPath: string,
  query: string,
  customCaption: string,
  chapterLabel: string,
  focusTitle: string,
  surroundingText: string
): Promise<{ approved: boolean; captionPt?: string; reason?: string }> {
  try {
    const absPath = path.resolve(process.cwd(), localPath);
    if (!fs.existsSync(absPath)) return { approved: false, reason: 'Arquivo não encontrado.' };
    const base64 = fs.readFileSync(absPath).toString('base64');

    const prompt = `Você é um revisor médico rigoroso avaliando se esta imagem candidata deve entrar em um resumo de Residência Médica sobre "${focusTitle}" (capítulo "${chapterLabel}").
Termo buscado: "${query}".
Legenda pretendida: "${customCaption || 'Não informada'}".
Trecho do resumo onde ela seria inserida:
"""
${surroundingText.slice(0, 700)}
"""

CRITÉRIOS ESTRITOS DE APROVAÇÃO:
1. A imagem mostra claramente um achado clínico, semiológico, microscópico, anatômico ou radiológico REAL e diretamente útil para entender o trecho acima?
2. REJEITE IMEDIATAMENTE (approved: false) se for: papiro/texto histórico, retrato, capa de livro, diagrama em idioma ilegível/borrado, foto genérica sem valor diagnóstico, ou anatomia/doença diferente do capítulo.

Responda APENAS JSON válido:
{
  "approved": true | false,
  "reason": "justificativa curta em pt-BR",
  "captionPt": "legenda clínica objetiva em pt-BR explicando o que o aluno deve observar na imagem (se approved=true)"
}`;

    const raw = await callGeminiAi(prompt, {
      temperature: 0.1,
      responseMimeType: 'application/json',
      inlineImages: [{ mimeType: 'image/webp', dataBase64: base64 }]
    });
    const parsed = parseCleanJson<{ approved?: boolean; reason?: string; captionPt?: string }>(raw);
    return {
      approved: Boolean(parsed.approved),
      reason: parsed.reason,
      captionPt: parsed.captionPt
    };
  } catch {
    return { approved: false, reason: 'Falha na verificação visual multimodal.' };
  }
}

async function resolveMedicalImageMarkers(
  markdown: string,
  fetchImages: boolean,
  chapterLabel: string,
  focusTitle: string
): Promise<string> {
  const markerRegex = /\[IMAGE_NEED:\s*([^\]]+)\]/gi;
  const matches = Array.from(markdown.matchAll(markerRegex));
  if (matches.length === 0) return markdown;

  let result = markdown;
  for (const m of matches) {
    const fullMarker = m[0];
    const rawInside = (m[1] || '').trim();
    const [rawQuery, rawCaption] = rawInside.split('|').map((s) => s.trim());
    const query = rawQuery || rawInside;
    const customCaption = rawCaption || '';

    if (!fetchImages || !query) {
      result = result.replace(fullMarker, '');
      continue;
    }

    const idx = result.indexOf(fullMarker);
    const surrounding = result.slice(Math.max(0, idx - 350), Math.min(result.length, idx + 350));

    let fetched = tryFetchMedicalImageMarkdown(query);
    if (!fetched) {
      const words = query.split(/\s+/).filter(Boolean);
      if (words.length > 2) {
        fetched = tryFetchMedicalImageMarkdown(words.slice(0, 2).join(' '));
      }
    }

    if (!fetched) {
      result = result.replace(fullMarker, '');
      continue;
    }

    const verdict = await verifyCandidateImageWithVision(
      fetched.localPath,
      query,
      customCaption,
      chapterLabel,
      focusTitle,
      surrounding
    );

    if (!verdict.approved) {
      console.log(`[produce][vision] Imagem rejeitada para "${query}": ${verdict.reason || 'irrelevante'}`);
      try {
        const absPath = path.resolve(process.cwd(), fetched.localPath);
        if (fs.existsSync(absPath)) fs.unlinkSync(absPath);
      } catch {
        // Ignora erro de limpeza de arquivo temporário
      }
      result = result.replace(fullMarker, '');
      continue;
    }

    const finalCaption = verdict.captionPt || customCaption;
    const replacement = finalCaption
      ? `${fetched.citationMarkdown}\n\n*${finalCaption}*`
      : fetched.citationMarkdown;
    result = result.replace(fullMarker, replacement);
  }

  return result;
}

async function resolveAiMedicalIllustrations(
  markdown: string,
  fetchImages: boolean,
  focusSlug: string,
  chapterOrder: number,
  chapterLabel: string,
  focusTitle: string
): Promise<string> {
  const aiRegex = /\[AI_IMAGE_NEED:\s*([^\]]+)\]/gi;
  const matches = Array.from(markdown.matchAll(aiRegex));
  if (matches.length === 0) return markdown;

  let result = markdown;
  const outDir = path.resolve(process.cwd(), 'public', 'images', 'medical');
  fs.mkdirSync(outDir, { recursive: true });

  for (let i = 0; i < matches.length; i++) {
    const fullMarker = matches[i][0];
    const rawInside = (matches[i][1] || '').trim();
    const [rawPrompt, rawCaption] = rawInside.split('|').map((s) => s.trim());
    const visualBrief = rawPrompt || rawInside;
    const customCaption = rawCaption || '';

    if (!fetchImages || !visualBrief) {
      result = result.replace(fullMarker, '');
      continue;
    }

    const idx = result.indexOf(fullMarker);
    const surrounding = result.slice(Math.max(0, idx - 350), Math.min(result.length, idx + 350));

    const generationPrompt = `Clean, modern medical textbook schematic illustration on a pure white background.
Subject: ${visualBrief}.
Style: high-clarity anatomical vector/medical illustration (Netter/UpToDate educational style), clear visual differentiation of pathological findings, NO gibberish or cluttered text labels, NO watermarks.`;

    const generated = await generateGeminiMedicalImage(generationPrompt);
    if (!generated) {
      result = result.replace(fullMarker, '');
      continue;
    }

    const safeSlug = focusSlug.replace(/[^a-z0-9_-]/gi, '_').slice(0, 40);
    const fileName = `ai_${safeSlug}_c${chapterOrder}_${i + 1}.webp`;
    const relPath = path.join('public', 'images', 'medical', fileName);
    const absWebpPath = path.resolve(process.cwd(), relPath);

    try {
      const tmpExt = generated.mimeType.includes('jpeg') ? 'jpg' : 'png';
      const tmpPath = path.resolve(outDir, `_tmp_${fileName}.${tmpExt}`);
      fs.writeFileSync(tmpPath, Buffer.from(generated.dataBase64, 'base64'));
      execFileSync(
        'python',
        [
          '-c',
          'import sys; from PIL import Image; im = Image.open(sys.argv[1]).convert("RGB"); im.save(sys.argv[2], "WEBP", quality=88)',
          tmpPath,
          absWebpPath
        ],
        { timeout: 15000 }
      );
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {
      result = result.replace(fullMarker, '');
      continue;
    }

    const verdict = await verifyCandidateImageWithVision(
      relPath,
      visualBrief,
      customCaption,
      chapterLabel,
      focusTitle,
      surrounding
    );

    if (!verdict.approved) {
      console.log(`[produce][vision] Ilustração IA rejeitada para "${visualBrief}": ${verdict.reason || 'inadequada'}`);
      if (fs.existsSync(absWebpPath)) fs.unlinkSync(absWebpPath);
      result = result.replace(fullMarker, '');
      continue;
    }

    const publicSrc = `/images/medical/${fileName}`;
    const finalCaption = verdict.captionPt || customCaption || visualBrief;
    const replacement = `![${finalCaption}](${publicSrc})\n\n*Ilustração didática: ${finalCaption}*`;
    result = result.replace(fullMarker, replacement);
  }

  return result;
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

  const targetWordBudget =
    chapter.heatScore >= 70
      ? '1.400 a 2.000 palavras (capítulo nuclear de altíssimo peso no mapa de calor)'
      : chapter.heatScore >= 35
      ? '900 a 1.300 palavras (capítulo intermediário)'
      : '500 a 800 palavras (capítulo complementar)';

  const prompt = `Você é professor médico sênior redigindo o Capítulo ${chapter.chapterOrder} do LIVRO DIDÁTICO de "${dossier.foco}" (${dossier.especialidade} > ${dossier.tema}).
Subfoco deste capítulo: "${chapter.label}" (${chapter.questionCount} questões no foco, calor ${chapter.heatScore}/100).

REGRAS ESTRITAS:
1. BASE TEÓRICA (DIRETRIZ MAIS RECENTE & ESPECÍFICA = BASE ÚNICA; ANTIGA = APENAS O QUE MUDOU): Use como fonte primária EXCLUSIVAMENTE a **DIRETRIZ BASE PRINCIPAL** (a mais recente e específica para "${dossier.foco}"). É INACEITÁVEL priorizar diretriz antiga quando houver edição mais nova: diretrizes antigas/históricas devem ser citadas APENAS para explicar o que mudou. Aborde integralmente todos os critérios, classificações, metas, tabelas completas e fluxogramas aplicáveis da diretriz principal, sem inventar dados fora dela.
2. PROFUNDIDADE DE LIVRO GUIADA PELO MAPA DE CALOR: Este é o LIVRO completo (não o resumo telegráfico). Meta de extensão para este capítulo: ${targetWordBudget}. Aprofunde o raciocínio fisiopatológico, critérios diagnósticos, condutas e exceções nos Sub-subfocos com maior calor e questões abaixo.
3. ZERO REPETIÇÃO: Consulte o resumo dos capítulos anteriores abaixo. NÃO repita explicações completas já dadas; faça apenas remissão breve ("conforme visto no Capítulo X") e aprofunde exclusivamente o tema deste capítulo.
4. LINGUAGEM, LISTAS & SINTAXE LIMPA: Fluida, médica e objetiva. Use APENAS subtítulos ### e #### (PROIBIDO usar ##### ou ######). **PROIBIDO** enumerar itens em linha corrida com \`(a) ...; (b) ...; (c) ...\` ou \`1) ...; 2) ...\` no mesmo parágrafo: quebre obrigatoriamente cada item em nova linha como sublista indentada (\`  - **a)** ...\`). Sempre destaque termos introdutórios seguidos de dois-pontos em negrito (\`**Termo:** ...\`). Dentro de callouts (>), use listas com hífen (> - **Termo:** ...) e NUNCA use asterisco de lista (> * ). Para comparações/unidades simples use Unicode puro (≥ 38,0 °C, > 18 h, ≤ 48 h, →, ×) — PROIBIDO usar $...$ para números/comparações simples. Use KaTeX ($...$) APENAS em fórmulas reais. PROIBIDO usar blocos de código \`\`\` exceto JSON 100% válido nos widgets homologados (\`\`\`clinical-scheme\`\`\`, \`\`\`clinical-score\`\`\`, \`\`\`diff-diagnosis\`\`\`, \`\`\`classification-explorer\`\`\`).
5. DESTAQUES OBRIGATÓRIOS (use apenas os aplicáveis, sem emojis literais):
   - > [!IMPORTANT] Isso vai cair!
   - > [!NOTE] Importante!
   - > [!TIP] Decore isso
   - > [!WARNING] Armadilha na prova
   - > [!TIP] Dica
6. VISUAIS, WIDGETS V2 & REGRA RÍGIDA DE FLUXOGRAMA:
   - Inclua tabelas comparativas Markdown completas sempre que houver critérios, metas por comorbidade, classes farmacológicas (mecanismo, indicações compulsórias, efeitos adversos, contraindicações) ou diagnósticos diferenciais.
   - **REGRA ESTRITA DE FLUXOGRAMAS FARMACOLÓGICOS E CLÍNICOS:** Quando o capítulo incluir \`\`\`clinical-scheme\`\`\` de tratamento ou algoritmo de conduta, ele deve espelhar **1:1 o algoritmo oficial da diretriz** (cenários iniciais, monoterapia vs. combinação dupla, escalonamento, 3ª/4ª droga, desvios por comorbidade) — PROIBIDO simplificar em passos genéricos. Posicione o esquema **logo após** o texto e a tabela completa que ele sintetiza.
   - \`\`\`clinical-scheme\`\`\` (máximo 2 no material completo) deve seguir uma das 2 geometrias homologadas:
     * \`comparison\` (\`"type": "bipolar" | "scenarios" | "matrix-4q"\` com \`cards: [{title, badge, tone: "rose"|"emerald"|"amber"|"accent"|"purple"|"neutral", items: [], conduct, alert}]\`, além de \`pharmacotherapy\`/\`footerAlert\` opcionais em \`scenarios\`)
     * \`sequence\` (\`"type": "pipeline" | "step-up" | "timeline"\` com \`steps: [{step|badge|time, title, description, items, criteria, therapy, conduct, alert}]\`)
   - \`\`\`clinical-score\`\`\` (se houver escore clínico aplicável): prefira \`{"scoreRef": "<id@1>", "title": "...", "presetCase": {...}, "examTraps": [...]}\` (sem inventar pesos).
   - \`\`\`diff-diagnosis\`\`\` (quando houver diferenciação sindrômica/etiológica): \`{"title": "...", "subtitle": "...", "entities": [{"name": "...", "badge": "...", "fields": [{"label": "...", "value": "..."}], "keyConduct": "..."}]}\`.
   - \`\`\`classification-explorer\`\`\` (se houver estadiamento/classificação anatômica): \`{"title":"...","organ":"uterus|pelvis|liver|heart|lung|kidney|abdomen|skin|none","items":[{"label":"...","badge":"...","summary":"...","criteria":["..."],"conduct":"...","trap":"...","highlightZone":"top|middle|lower|all"}]}\`.
   - IMAGENS MÉDICAS E ILUSTRAÇÕES DIDÁTICAS (levar legenda concisa de 1 linha abaixo):
     * Para **achados reais de exame físico, fundo de olho, ECG, microscopia ou imagem** (ex.: retinopatia hipertensiva, ECG com sobrecarga ventricular esquerda, estenose de artéria renal, clue cells, manchas de Koplik), emita [IMAGE_NEED: termo médico curto em inglês | legenda curta em pt-BR (1 linha)] quando houver referência explícita no texto adjacente.
     * Para **tríades clássicas, síndromes semiológicas ou eixos fisiopatológicos/órgão-alvo** (ex.: Tríade de Bumm, lesão de órgão-alvo na HAS, eixo SRAA), emita [AI_IMAGE_NEED: descrição anatômica/semiológica clara em inglês | legenda curta em pt-BR (1 linha)].
     * NÃO force imagem nem widget se o capítulo não tiver valor visual/clínico real.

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

  const withWikiImages = await resolveMedicalImageMarkers(
    rawMarkdown.trim(),
    fetchImages,
    chapter.label,
    dossier.foco
  );
  const withImages = await resolveAiMedicalIllustrations(
    withWikiImages,
    fetchImages,
    dossier.focusSlug,
    chapter.chapterOrder,
    chapter.label,
    dossier.foco
  );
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
  const prompt = `Você é especialista em repetição espaçada (FSRS) criando flashcards de alto rendimento a partir do capítulo do Livro abaixo.
Baseie-se integralmente no capítulo abaixo e no mapa de calor de "${dossier.foco} > ${chapter.label}".

REGRAS DE FORMATO DOS FLASHCARDS:
1. **Pergunta Direta ou Cloze (\`{{c1::...}}\`):**
   - Use **pergunta clínica direta** para raciocínio, condutas, diferenciais e indicações/contraindicações (proibido incluir dicas entre parênteses entregando a resposta).
   - Quando houver **valores numéricos, pontos de corte, metas, doses, prazos ou escores** essenciais para decorar a partir do material, crie cartões no formato **Cloze**: coloque \`{{c1::valor exato}}\` na frase da \`front\` e o valor exato no \`back\` (ex.: front = "Na DBHA 2025, a meta pressórica geral no consultório é {{c1::< 130/80 mmHg}}.", back = "< 130/80 mmHg").
2. **Verso (\`back\`):** resposta cirúrgica e direta, usando **negrito** apenas nos termos-chave (nunca no texto todo) e Unicode limpo (≥, ≤, °C, →).
3. **Explicação Clínica (\`commentary\` — OBRIGATÓRIO em todos os cards):** 1 a 2 frases breves contextualizando o raciocínio clínico, fisiopatologia, exceção ou armadilha de prova ancorada na diretriz.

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
      "front": "Pergunta clínica direta OU frase com {{c1::valor}} para Cloze",
      "back": "Resposta cirúrgica e objetiva (ou o valor exato do cloze)",
      "commentary": "Explicação clínica breve (1 a 2 frases) ancorada na diretriz",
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

async function generateFocusKeyPoints(
  bookMarkdown: string,
  focusTitle: string
): Promise<string[]> {
  const prompt = `Você é professor médico sênior extraindo 8 a 10 PONTOS-CHAVE DE PROVA (Hot Topics de memorização rápida) a partir do Livro de "${focusTitle}".

LIVRO BASE (USE APENAS FATOS PRESENTES NO TEXTO):
"""
${bookMarkdown.slice(0, 14000)}
"""

REGRAS ESTRITAS:
1. Gere entre 8 e 10 frases curtas, diretas e altamente específicas (1 a 2 linhas cada), cobrindo critérios diagnósticos, pontos de corte numéricos, tríades, esquemas de 1ª escolha com doses, condutas na falha e armadilhas clássicas de prova.
2. Cada ponto-chave deve ser autocontido e pronto para memorização (ex: "Morbidade Febril Puerperal: T ≥ 38,0 °C em ≥ 2 ocasiões com intervalo ≥ 24h entre o 2º e o 10º dia pós-parto (excluindo primeiras 24h — exceto S. pyogenes).").
3. Use Unicode limpo (≥, ≤, °C, →), zero LaTeX desnecessário.

Retorne APENAS JSON válido: { "keyPoints": ["...", "..."] }`;

  try {
    const raw = await callGeminiAi(prompt, {
      temperature: 0.2,
      responseMimeType: 'application/json'
    });
    const parsed = parseCleanJson<{ keyPoints?: unknown }>(raw);
    if (!Array.isArray(parsed.keyPoints)) return [];
    return parsed.keyPoints
      .filter((k): k is string => typeof k === 'string' && k.trim().length >= 15)
      .map((k) => sanitizeClinicalMarkdown(k.trim()))
      .slice(0, 12);
  } catch {
    return [];
  }
}

async function synthesizeCompactSummaryFromBook(
  bookMarkdown: string,
  focusTitle: string
): Promise<string> {
  const rawSections = bookMarkdown.split(/\n(?=##\s+)/).map((s) => s.trim()).filter(Boolean);
  const referencesSection = rawSections.find((s) => /^##\s+Referências/i.test(s)) || '';
  const chapterSections = rawSections.filter((s) => !/^##\s+Referências/i.test(s));

  const summarizedParts: string[] = [];

  for (const section of chapterSections) {
    const firstLineEnd = section.indexOf('\n');
    const heading = firstLineEnd >= 0 ? section.slice(0, firstLineEnd).trim() : section;
    const body = firstLineEnd >= 0 ? section.slice(firstLineEnd + 1).trim() : '';
    if (!body) continue;

    // Extrai deterministicamente imagens (+ legenda) e fluxogramas/esquemas do capítulo do Livro
    const imageBlocks = Array.from(
      body.matchAll(/!\[[^\]]*\]\([^)]+\)(?:\r?\n\r?\n\*[^\n]+\*)?/g)
    ).map((m) => m[0].trim());
    const schemeBlocks = Array.from(
      body.matchAll(/```(?:clinical-scheme|visual-scheme|clinical-score|diff-diagnosis|classification-explorer|interactive-staging)\r?\n[\s\S]*?```/g)
    ).map((m) => m[0].trim());

    const textOnlyBody = body
      .replace(/```(?:clinical-scheme|visual-scheme|clinical-score|diff-diagnosis|classification-explorer|interactive-staging)\r?\n[\s\S]*?```/g, '')
      .replace(/!\[[^\]]*\]\([^)]+\)(?:\r?\n\r?\n\*[^\n]+\*)?/g, '')
      .trim();

    const prompt = `Você é professor médico sênior criando um RESUMO TELEGRÁFICO DE ALTA PERFORMANCE a partir de um capítulo do Livro de "${focusTitle}".

FONTE EXCLUSIVA (PROIBIDO USAR CONHECIMENTO EXTERNO OU INVENTAR DADOS):
"""
${textOnlyBody}
"""

REGRAS ESTRITAS DE CONCISÃO MÁXIMA:
1. COBERTURA TOTAL: Mantenha exatamente "${heading}" e cubra TODOS os subtópicos (###) do capítulo, mas em formato **telegráfico e ultra-curto** (~120 a 220 palavras de texto no capítulo inteiro).
2. ZERO PARÁGRAFOS LONGOS: PROIBIDO escrever parágrafos narrativos. Use apenas bullets diretos de 1 linha (**Termo:** dado objetivo + conduta/corte).
3. PRESERVE TUDO QUE CAI EM PROVA: pontos de corte exatos (ex: ≥ 38,0 °C, 48–72 h), tríades, fármacos/doses/duração de 1ª linha, condutas na falha e armadilhas clássicas (em no máximo 1 callout curto > [!WARNING] Armadilha na prova se aplicável).
4. SINTAXE LIMPA: Use APENAS subtítulos ### (nunca #####/######). Use Unicode puro (≥, ≤, °C, →) sem $...$. Dentro de callouts (>), use "> - " e nunca "> * ". Não repita imagens nem blocos \`\`\`clinical-scheme\`\`\` (eles serão reinseridos automaticamente).

Retorne APENAS o Markdown enxuto iniciando com "${heading}".`;

    const condensed = await callGeminiAi(prompt, {
      temperature: 0.15,
      responseMimeType: 'text/plain'
    });
    const cleanedText = sanitizeClinicalMarkdown(condensed.trim());
    const chapterParts = [cleanedText, ...imageBlocks, ...schemeBlocks].filter(Boolean);
    summarizedParts.push(chapterParts.join('\n\n'));
  }

  if (referencesSection) {
    summarizedParts.push(referencesSection);
  }

  return summarizedParts.join('\n\n---\n\n');
}

async function main(): Promise<void> {
  loadEnvLocalIfNeeded();
  const args = process.argv.slice(2);
  const slugIdx = args.indexOf('--focus-slug');
  const focusSlug = slugIdx >= 0 ? args[slugIdx + 1] : '';
  const fetchImages = !args.includes('--no-fetch-images');
  const saveDraft = args.includes('--save-draft') || args.includes('--publish');
  const targetStatus = args.includes('--publish') ? 'published' : 'draft';
  const fromJson = args.includes('--from-json');
  const targetIdx = args.indexOf('--target');
  const targetMode: 'book' | 'summary' =
    targetIdx >= 0 && args[targetIdx + 1] === 'summary' ? 'summary' : 'book';
  const clearSummary = args.includes('--clear-summary');
  const synthesizeSummary = args.includes('--synthesize-summary') || args.includes('--with-summary');
  const generateKeyPointsFlag =
    args.includes('--generate-keypoints') || !fromJson || synthesizeSummary;

  if (!focusSlug) {
    throw new Error('Uso obrigatório: --focus-slug <material_slug> [--fetch-images] [--save-draft|--publish] [--from-json] [--target book|summary] [--clear-summary]');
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
  const outputPreviewPath = path.resolve(
    process.cwd(),
    'data',
    'produced_materials',
    `${dossier.focusSlug}.json`
  );

  let submaterials: ProducedSubmaterial[] = [];
  let allFlashcards: ProducedOfficialFlashcard[] = [];
  let consolidated: ReturnType<typeof consolidateFocusSummaryMarkdown>;

  let prebuiltCompactSummary: string | null = null;
  let prebuiltKeyPoints: string[] = [];

  if (fromJson && fs.existsSync(outputPreviewPath)) {
    const cached = JSON.parse(fs.readFileSync(outputPreviewPath, 'utf8')) as {
      summaryMarkdown?: string;
      bookMarkdown?: string;
      compactSummaryMarkdown?: string;
      keyPoints?: string[];
      inlineBlocks: Record<string, unknown>;
      linkedQuestionIds: string[];
      submaterials: ProducedSubmaterial[];
      flashcards: ProducedOfficialFlashcard[];
    };
    submaterials = cached.submaterials;
    allFlashcards = cached.flashcards;
    consolidated = {
      summaryMarkdown: cached.bookMarkdown || cached.summaryMarkdown || '',
      inlineBlocks: cached.inlineBlocks as ReturnType<typeof consolidateFocusSummaryMarkdown>['inlineBlocks'],
      linkedQuestionIds: cached.linkedQuestionIds
    };
    if (cached.compactSummaryMarkdown && cached.compactSummaryMarkdown.trim().length > 100) {
      prebuiltCompactSummary = cached.compactSummaryMarkdown;
    }
    if (Array.isArray(cached.keyPoints) && cached.keyPoints.length > 0) {
      prebuiltKeyPoints = cached.keyPoints.filter((k): k is string => typeof k === 'string');
    }
    console.log(`[produce] Pacote carregado de ${outputPreviewPath} (${allFlashcards.length} flashcards).`);
  } else {
    const guidelineContext = extractGuidelineContextText(dossier.guidelines);

    console.log(
      `[produce] Iniciando produção para "${dossier.foco}" (${dossier.chapters.length} capítulos)...`
    );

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

    let extraRefs: string[] = [];
    if (dossier.guidelines.length === 0) {
      try {
        const refPrompt = `Liste em JSON (array de strings) de 2 a 4 diretrizes médicas oficiais reais (sociedade/órgão, ano e título exato) que fundamentam o tema "${dossier.foco}" (${dossier.especialidade} > ${dossier.tema}) no Brasil e internacionalmente (ex: FEBRASGO, Ministério da Saúde, SBC, SBP, OMS/WHO, Surviving Sepsis Campaign). PROIBIDO retornar frases genéricas como "Consenso médico brasileiro vigente". Retorne APENAS JSON: ["**Órgão** (ano) — *Título exato da diretriz*"]`;
        const refRaw = await callGeminiAi(refPrompt, { temperature: 0.1, responseMimeType: 'application/json' });
        const refParsed = parseCleanJson<unknown>(refRaw);
        if (Array.isArray(refParsed)) {
          extraRefs = refParsed.filter((r): r is string => typeof r === 'string' && r.trim().length > 8);
        }
      } catch {
        // Fallback ignorado se falhar
      }
    }

    consolidated = consolidateFocusSummaryMarkdown(dossier, submaterials, extraRefs);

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
  }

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

  // Garante que qualquer imagem local (/images/medical/*.webp) seja enviada ao Supabase Storage público (material-media)
  const localImgRegex = /\/images\/medical\/([a-zA-Z0-9._-]+\.webp)/g;
  const foundFiles = new Set<string>();
  for (const m of consolidated.summaryMarkdown.matchAll(localImgRegex)) {
    if (m[1]) foundFiles.add(m[1]);
  }
  for (const sub of submaterials) {
    for (const m of sub.markdownContent.matchAll(localImgRegex)) {
      if (m[1]) foundFiles.add(m[1]);
    }
  }
  if (foundFiles.size > 0) {
    const { data: buckets } = await supabase.storage.listBuckets();
    if (!buckets?.some((b) => b.id === 'material-media')) {
      await supabase.storage.createBucket('material-media', {
        public: true,
        fileSizeLimit: 5242880,
        allowedMimeTypes: ['image/webp', 'image/png', 'image/jpeg']
      });
    }
    for (const fileName of foundFiles) {
      const absLocal = path.resolve(process.cwd(), 'public', 'images', 'medical', fileName);
      if (!fs.existsSync(absLocal)) continue;
      const storagePath = `${dossier.focusSlug}/${fileName}`;
      const { error: upErr } = await supabase.storage
        .from('material-media')
        .upload(storagePath, fs.readFileSync(absLocal), { contentType: 'image/webp', upsert: true });
      if (!upErr) {
        const { data: pub } = supabase.storage.from('material-media').getPublicUrl(storagePath);
        const localRef = `/images/medical/${fileName}`;
        consolidated.summaryMarkdown = consolidated.summaryMarkdown.replaceAll(localRef, pub.publicUrl);
        if (prebuiltCompactSummary) {
          prebuiltCompactSummary = prebuiltCompactSummary.replaceAll(localRef, pub.publicUrl);
        }
        for (const sub of submaterials) {
          sub.markdownContent = sub.markdownContent.replaceAll(localRef, pub.publicUrl);
        }
      }
    }
  }

  let bookToSynthesize: string | null = null;
  if (synthesizeSummary) {
    const { data: existingBookRow } = await supabase
      .from('study_materials')
      .select('book_markdown')
      .eq('slug', dossier.focusSlug)
      .maybeSingle();
    bookToSynthesize =
      (fromJson ? consolidated.summaryMarkdown : existingBookRow?.book_markdown) ||
      consolidated.summaryMarkdown;
  }

  let synthesizedSummaryMarkdown: string | null = null;
  if (prebuiltCompactSummary) {
    synthesizedSummaryMarkdown = prebuiltCompactSummary;
    console.log(`[produce] Resumo pré-construído carregado (${synthesizedSummaryMarkdown.length} chars).`);
  } else if (synthesizeSummary && bookToSynthesize) {
    console.log('[produce] Sintetizando Resumo compacto exclusivamente a partir do Livro...');
    synthesizedSummaryMarkdown = await synthesizeCompactSummaryFromBook(
      bookToSynthesize,
      dossier.foco
    );
    console.log(
      `[produce] Resumo sintetizado: ${synthesizedSummaryMarkdown.length} caracteres (Livro: ${bookToSynthesize.length} caracteres).`
    );
  }

  const { data: existingMat } = await supabase
    .from('study_materials')
    .select('id, summary_markdown, book_markdown, key_points')
    .eq('slug', dossier.focusSlug)
    .maybeSingle();

  const existingKeyPoints = Array.isArray(existingMat?.key_points)
    ? existingMat.key_points.filter((k): k is string => typeof k === 'string')
    : [];

  let finalKeyPoints = prebuiltKeyPoints.length > 0 ? prebuiltKeyPoints : existingKeyPoints;
  if (prebuiltKeyPoints.length === 0 && (generateKeyPointsFlag || existingKeyPoints.length < 5)) {
    const sourceBookForKp =
      bookToSynthesize || existingMat?.book_markdown || consolidated.summaryMarkdown;
    console.log('[produce] Gerando Pontos-Chave de Prova (8–10 hot topics)...');
    const generatedKp = await generateFocusKeyPoints(sourceBookForKp, dossier.foco);
    if (generatedKp.length > 0) {
      finalKeyPoints = generatedKp;
      console.log(`[produce] ${finalKeyPoints.length} Pontos-Chave de Prova gerados.`);
    }
  }

  const materialId = existingMat?.id || `mat-${dossier.focusSlug}`;
  const preservedSummary = clearSummary ? null : (existingMat?.summary_markdown ?? null);
  const materialPayload =
    synthesizeSummary && synthesizedSummaryMarkdown
      ? {
          id: materialId,
          slug: dossier.focusSlug,
          focus_key: dossier.focusKey,
          title: dossier.foco,
          specialty: dossier.especialidade,
          theme: dossier.tema,
          focus: dossier.foco,
          markdown_content: synthesizedSummaryMarkdown,
          summary_markdown: synthesizedSummaryMarkdown,
          book_markdown: bookToSynthesize || existingMat?.book_markdown || consolidated.summaryMarkdown,
          key_points: finalKeyPoints,
          inline_blocks: consolidated.inlineBlocks,
          linked_question_ids: consolidated.linkedQuestionIds,
          guideline_badge: dossier.guidelines[0]
            ? `${dossier.guidelines[0].organization} (${dossier.guidelines[0].editionYear})`
            : null,
          status: targetStatus
        }
      : targetMode === 'book'
      ? {
          id: materialId,
          slug: dossier.focusSlug,
          focus_key: dossier.focusKey,
          title: dossier.foco,
          specialty: dossier.especialidade,
          theme: dossier.tema,
          focus: dossier.foco,
          markdown_content: preservedSummary ?? '',
          summary_markdown: preservedSummary,
          book_markdown: consolidated.summaryMarkdown,
          key_points: finalKeyPoints,
          inline_blocks: consolidated.inlineBlocks,
          linked_question_ids: consolidated.linkedQuestionIds,
          guideline_badge: dossier.guidelines[0]
            ? `${dossier.guidelines[0].organization} (${dossier.guidelines[0].editionYear})`
            : null,
          status: targetStatus
        }
      : {
          id: materialId,
          slug: dossier.focusSlug,
          focus_key: dossier.focusKey,
          title: dossier.foco,
          specialty: dossier.especialidade,
          theme: dossier.tema,
          focus: dossier.foco,
          markdown_content: consolidated.summaryMarkdown,
          summary_markdown: consolidated.summaryMarkdown,
          key_points: finalKeyPoints,
          inline_blocks: consolidated.inlineBlocks,
          linked_question_ids: consolidated.linkedQuestionIds,
          guideline_badge: dossier.guidelines[0]
            ? `${dossier.guidelines[0].organization} (${dossier.guidelines[0].editionYear})`
            : null,
          status: targetStatus
        };

  if (targetStatus === 'published') {
    const activeNodeKeys = dossier.chapters
      .filter((c) => c.questionCount > 0)
      .map((c) => c.nodeKey);
    if (activeNodeKeys.length > 0) {
      const { data: insightRows, error: insErr } = await supabase
        .from('focus_recurrence_insights')
        .select('node_key, focus_explanation, how_it_charges, trap_alert')
        .in('node_key', activeNodeKeys)
        .eq('institution_key', '__ALL__');
      if (insErr) {
        throw new Error(`Erro ao validar focus_recurrence_insights antes da publicação: ${insErr.message}`);
      }
      const byNode = new Map(
        (insightRows ?? []).map((r: { node_key: string; focus_explanation?: string; how_it_charges?: string; trap_alert?: string }) => [
          r.node_key,
          r,
        ])
      );
      const missingOrWeak: string[] = [];
      for (const ch of dossier.chapters.filter((c) => c.questionCount > 0)) {
        const row = byNode.get(ch.nodeKey);
        if (
          !row ||
          !row.focus_explanation ||
          row.focus_explanation.trim().length < 40 ||
          !row.focus_explanation.includes('**') ||
          !row.how_it_charges ||
          row.how_it_charges.trim().length < 20
        ) {
          missingOrWeak.push(ch.label);
        }
      }
      if (missingOrWeak.length > 0) {
        throw new Error(
          `[GATE BLOQUEADO] Não é permitido publicar "${dossier.foco}" sem insights de recorrência completos (com **negrito** e lastro nas questões reais) em focus_recurrence_insights para os subfocos: ${missingOrWeak.join(', ')}. Execute/gere focus_recurrence_insights antes de publicar.`
        );
      }
    }
  }

  const { error: matErr } = await supabase
    .from('study_materials')
    .upsert(materialPayload, { onConflict: 'id' });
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
        status: targetStatus,
        updated_at: new Date().toISOString()
      },
      { onConflict: 'focus_key,node_key' }
    );
    if (subErr) throw new Error(`Erro ao gravar study_submaterials: ${subErr.message}`);
  }

  if (allFlashcards.length > 0) {
    await supabase.from('official_flashcards').delete().eq('focus_key', dossier.focusKey);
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
        status: targetStatus
      }))
    );
    if (fcErr) throw new Error(`Erro ao gravar official_flashcards: ${fcErr.message}`);
  }

  console.log(`[produce] Pacote gravado no Supabase (status = ${targetStatus}).`);
}

main().catch((err) => {
  console.error('[produce] FALHA:', err?.message || err);
  process.exit(1);
});
