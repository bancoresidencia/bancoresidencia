import type { FocusProductionDossier } from '@/utils/focusDossierBuilder';
import type {
  ProducedOfficialFlashcard,
  ProducedSubmaterial
} from '@/utils/materialProductionHelpers';
import type { MaterialInlineBlock } from '@/types/materials';
import {
  validateClinicalSchemeWidget,
  validateClinicalScoreWidget,
  validateDiffDiagnosisWidget
} from '@/utils/materialWidgetSchemas';

export interface ProducedMaterialPackage {
  focusSlug: string;
  focusKey: string;
  summaryMarkdown: string;
  inlineBlocks: MaterialInlineBlock[];
  linkedQuestionIds: string[];
  submaterials: ProducedSubmaterial[];
  flashcards: ProducedOfficialFlashcard[];
}

export interface QualityGateReport {
  passed: boolean;
  errors: string[];
  warnings: string[];
  stats: {
    chaptersExpected: number;
    chaptersProduced: number;
    inlineQuestionBlocks: number;
    totalFlashcards: number;
    essentialFlashcards: number;
    standardFlashcards: number;
    calloutsCount: number;
  };
}

const UNRESOLVED_MARKER_RX = /\[(?:IMAGE_NEED|AI_IMAGE_NEED|FLOWCHART_IMAGE_NEED):[^\]]*\]/i;
const IMAGE_MD_RX = /!\[[^\]]*\]\(([^)]+)\)/g;
const CALLOUT_RX = /^>\s*\[!(IMPORTANT|NOTE|TIP|WARNING|CAUTION)\]/gim;
const EMOJI_RX = /[\p{Extended_Pictographic}\uFE0F]/u;
const CODE_FENCE_RX = /```([a-zA-Z0-9_-]*)\r?\n([\s\S]*?)```/g;
const ALLOWED_WIDGET_LANGS = new Set([
  'clinical-scheme',
  'visual-scheme',
  'clinical-score',
  'diff-diagnosis',
  'exam-stats',
  'classification-explorer',
  'interactive-staging'
]);
const FLASHCARD_HINT_RX = /(\(\s*dica\s*:|\bdica\s*:)/i;

function hasUnbalancedInlineDelimiters(text: string): { badLatex: boolean; badBold: boolean } {
  const withoutCodeFences = text.replace(CODE_FENCE_RX, '');
  const lines = withoutCodeFences.split(/\r?\n/);
  let badLatex = false;
  let badBold = false;

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed === '$$') continue;
    const withoutDisplay = trimmed.replace(/\$\$[^$]+\$\$/g, '');
    const dollarMatches = withoutDisplay.match(/(?<!\\)\$/g) ?? [];
    if (dollarMatches.length % 2 !== 0) {
      badLatex = true;
    }
    const boldMatches = trimmed.match(/\*\*/g) ?? [];
    if (boldMatches.length % 2 !== 0) {
      badBold = true;
    }
  }
  return { badLatex, badBold };
}

export function auditProducedMaterialPackage(
  dossier: FocusProductionDossier,
  pkg: ProducedMaterialPackage
): QualityGateReport {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!pkg.summaryMarkdown || pkg.summaryMarkdown.trim().length < 200) {
    errors.push('Resumo consolidado ausente ou excessivamente curto (< 200 caracteres).');
  }

  // 1. Cobertura de todos os capítulos (Subfocos L4)
  const producedByNode = new Map(pkg.submaterials.map((s) => [s.nodeKey, s]));
  for (const ch of dossier.chapters) {
    const sub = producedByNode.get(ch.nodeKey);
    if (!sub) {
      errors.push(`Subfoco ausente na produção: "${ch.label}" (${ch.nodeKey}).`);
      continue;
    }
    if (sub.markdownContent.trim().length < 80) {
      errors.push(`Submaterial "${ch.label}" está vazio ou curto demais.`);
    }
    if (UNRESOLVED_MARKER_RX.test(sub.markdownContent)) {
      errors.push(`Marcador de imagem não resolvido encontrado em "${ch.label}".`);
    }
    if (ch.allQuestionIds.length > 0 && (!sub.inlineBlock || sub.inlineBlock.type !== 'questions')) {
      errors.push(`Capítulo "${ch.label}" sem bloco de questões ao final.`);
    }

    // Verifica imagens locais em WebP
    const matches = sub.markdownContent.matchAll(IMAGE_MD_RX);
    for (const m of matches) {
      const src = (m[1] || '').trim();
      if (src.startsWith('/images/') && !src.toLowerCase().endsWith('.webp')) {
        errors.push(`Imagem local fora do padrão WebP em "${ch.label}": ${src}`);
      }
    }
  }

  // 2. Emojis em headings, blocos de código inválidos, LaTeX/negrito quebrado e presença visual
  const headingLines = pkg.summaryMarkdown
    .split(/\r?\n/)
    .filter((l) => /^#{1,4}\s+/.test(l.trim()));
  for (const h of headingLines) {
    if (EMOJI_RX.test(h)) {
      errors.push(`Emoji proibido em heading: "${h.trim()}"`);
    }
  }

  let validVisualWidgets = 0;
  for (const fenceMatch of pkg.summaryMarkdown.matchAll(CODE_FENCE_RX)) {
    const lang = (fenceMatch[1] || '').trim().toLowerCase();
    const body = (fenceMatch[2] || '').trim();
    if (!ALLOWED_WIDGET_LANGS.has(lang)) {
      errors.push(`Bloco de código não permitido no resumo: \`\`\`${lang || '(vazio)'}`);
      continue;
    }
    try {
      const parsed = JSON.parse(body) as Record<string, unknown>;
      if (lang === 'clinical-scheme' || lang === 'visual-scheme') {
        const schemeType = typeof parsed.type === 'string' ? parsed.type.toLowerCase() : '';
        const hasNodes = Array.isArray(parsed.nodes) && parsed.nodes.length > 0;
        const hasEvents = Array.isArray(parsed.events) && parsed.events.length > 0;
        const hasRows = Array.isArray(parsed.rows) && parsed.rows.length > 0;
        const hasSteps = Array.isArray(parsed.steps) && parsed.steps.length > 0;
        const hasScenarios = Array.isArray(parsed.scenarios) && parsed.scenarios.length > 0;
        const hasQuadrants = Array.isArray(parsed.quadrants) && parsed.quadrants.length > 0;
        const left = (parsed.leftColumn || parsed.left) as { items?: unknown[] } | undefined;
        const right = (parsed.rightColumn || parsed.right) as { items?: unknown[] } | undefined;
        const hasBipolarItems =
          (Array.isArray(left?.items) && left.items.length > 0) ||
          (Array.isArray(right?.items) && right.items.length > 0);

        if (!schemeType && !hasNodes && !hasEvents && !hasRows && !hasSteps && !hasScenarios && !hasQuadrants && !hasBipolarItems) {
          errors.push(`Bloco \`\`\`${lang}\`\`\` sem campo "type" nem dados estruturados válidos.`);
          continue;
        }
        if (schemeType === 'bipolar' && !hasBipolarItems) {
          errors.push(`Bloco \`\`\`${lang}\`\`\` com type "bipolar" possui colunas vazias.`);
          continue;
        }
      }
      validVisualWidgets += 1;
    } catch {
      errors.push(`Bloco \`\`\`${lang}\`\`\` contém JSON inválido.`);
    }
  }

  if (/^#{5,6}\s+/m.test(pkg.summaryMarkdown)) {
    errors.push('Heading ##### ou ###### não suportado encontrado no corpo do resumo.');
  }
  if (/^>\s*\*\s+/m.test(pkg.summaryMarkdown)) {
    errors.push('Marcador de lista "*" dentro de callout (> *) encontrado; use "> -".');
  }

  const totalImages = Array.from(pkg.summaryMarkdown.matchAll(IMAGE_MD_RX)).length;
  if (totalImages === 0 && validVisualWidgets === 0) {
    errors.push('Material sem nenhum recurso visual (nenhuma imagem WebP nem fluxograma/esquema válido).');
  } else if (totalImages === 0) {
    warnings.push('Nenhuma imagem WebP externa foi resolvida para este material.');
  }

  if (/Consenso médico brasileiro vigente e diretrizes oficiais da especialidade/i.test(pkg.summaryMarkdown)) {
    errors.push('Referência genérica proibida detectada; liste os nomes reais das diretrizes oficiais.');
  }

  const mdDelims = hasUnbalancedInlineDelimiters(pkg.summaryMarkdown);
  if (mdDelims.badLatex) {
    errors.push('Delimitador LaTeX ($) desbalanceado ou quebrado no corpo do resumo.');
  }
  if (mdDelims.badBold) {
    errors.push('Delimitador de negrito (**) desbalanceado no corpo do resumo.');
  }

  // 3. Destaques (callouts)
  const callouts = pkg.summaryMarkdown.match(CALLOUT_RX) ?? [];
  if (callouts.length === 0) {
    warnings.push('Nenhum destaque pedagógico (Isso vai cair!, Importante!, Decore isso, Armadilha, Dica) encontrado.');
  }

  // 3.5. Validação SSOT de widgets clínicos, zero Mermaid e zero SVG sintético
  if (/```mermaid\b/i.test(pkg.summaryMarkdown)) {
    errors.push('Bloco Mermaid proibido detectado no resumo.');
  }
  if (/data:image\/svg\+xml/i.test(pkg.summaryMarkdown)) {
    errors.push('SVG sintético inline (data:image/svg+xml) proibido detectado no resumo.');
  }

  const fenceRx = /```([a-z0-9-]+)\s*\n([\s\S]*?)```/gi;
  let schemeCount = 0;
  for (const m of pkg.summaryMarkdown.matchAll(fenceRx)) {
    const lang = (m[1] || '').toLowerCase();
    const body = (m[2] || '').trim();
    if (lang === 'clinical-score') {
      const res = validateClinicalScoreWidget(body, { enforceCanonicalRegistry: true });
      if (!res.ok) errors.push(`clinical-score inválido: ${res.issues.join(' | ')}`);
    } else if (lang === 'diff-diagnosis') {
      const res = validateDiffDiagnosisWidget(body);
      if (!res.ok) errors.push(`diff-diagnosis inválido: ${res.issues.join(' | ')}`);
    } else if (lang === 'clinical-scheme' || lang === 'visual-scheme') {
      schemeCount += 1;
      const res = validateClinicalSchemeWidget(body);
      if (!res.ok) errors.push(`clinical-scheme inválido: ${res.issues.join(' | ')}`);
    }
  }
  if (schemeCount > 2) {
    errors.push(`Excesso de esquemas visuais (${schemeCount} encontrados; máximo permitido: 2).`);
  }

  // 4. Flashcards (Essenciais vs Não Essenciais, zero dicas, classificação válida, zero bugs)
  const validSubfocos = new Set(dossier.chapters.map((c) => c.label.trim().toLowerCase()));
  const essentialCount = pkg.flashcards.filter((f) => f.priority === 'essential').length;
  const standardCount = pkg.flashcards.filter((f) => f.priority === 'standard').length;
  if (pkg.flashcards.length === 0) {
    errors.push('Nenhum flashcard gerado para o foco.');
  } else if (essentialCount === 0) {
    errors.push('Nenhum flashcard classificado como Essencial (essential).');
  }
  for (const [idx, fc] of pkg.flashcards.entries()) {
    if (FLASHCARD_HINT_RX.test(fc.front)) {
      errors.push(`Flashcard #${idx + 1} contém dica proibida na frente.`);
    }
    const fcDelims = hasUnbalancedInlineDelimiters(`${fc.front}\n${fc.back}`);
    if (fcDelims.badLatex || fcDelims.badBold) {
      errors.push(`Flashcard #${idx + 1} contém erro de LaTeX ($) ou negrito (**).`);
    }
    if (!validSubfocos.has(fc.subfoco.trim().toLowerCase())) {
      errors.push(`Flashcard #${idx + 1} possui subfoco fora da taxonomia do foco: "${fc.subfoco}".`);
    }
  }
  if (pkg.flashcards.length >= 4 && standardCount === 0) {
    warnings.push('Todos os flashcards estão como Essencial; considere revisar detalhes complementares como Não Essencial (standard).');
  }

  return {
    passed: errors.length === 0,
    errors,
    warnings,
    stats: {
      chaptersExpected: dossier.chapters.length,
      chaptersProduced: pkg.submaterials.length,
      inlineQuestionBlocks: pkg.inlineBlocks.filter((b) => b.type === 'questions').length,
      totalFlashcards: pkg.flashcards.length,
      essentialFlashcards: essentialCount,
      standardFlashcards: standardCount,
      calloutsCount: callouts.length
    }
  };
}
