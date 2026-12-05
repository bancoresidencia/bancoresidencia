import type { FocusProductionDossier } from '@/utils/focusDossierBuilder';
import type {
  ProducedOfficialFlashcard,
  ProducedSubmaterial
} from '@/utils/materialProductionHelpers';
import type { MaterialInlineBlock } from '@/types/materials';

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

const UNRESOLVED_MARKER_RX = /\[(?:IMAGE_NEED|FLOWCHART_IMAGE_NEED):[^\]]*\]/i;
const IMAGE_MD_RX = /!\[[^\]]*\]\(([^)]+)\)/g;
const CALLOUT_RX = /^>\s*\[!(IMPORTANT|NOTE|TIP|WARNING|CAUTION)\]/gim;
const EMOJI_RX = /[\p{Extended_Pictographic}\uFE0F]/u;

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

  // 2. Emojis em headings
  const headingLines = pkg.summaryMarkdown
    .split(/\r?\n/)
    .filter((l) => /^#{1,4}\s+/.test(l.trim()));
  for (const h of headingLines) {
    if (EMOJI_RX.test(h)) {
      errors.push(`Emoji proibido em heading: "${h.trim()}"`);
    }
  }

  // 3. Destaques (callouts)
  const callouts = pkg.summaryMarkdown.match(CALLOUT_RX) ?? [];
  if (callouts.length === 0) {
    warnings.push('Nenhum destaque pedagógico (Isso vai cair!, Importante!, Decore isso, Armadilha, Dica) encontrado.');
  }

  // 4. Flashcards (Essenciais vs Não Essenciais)
  const essentialCount = pkg.flashcards.filter((f) => f.priority === 'essential').length;
  const standardCount = pkg.flashcards.filter((f) => f.priority === 'standard').length;
  if (pkg.flashcards.length === 0) {
    errors.push('Nenhum flashcard gerado para o foco.');
  } else if (essentialCount === 0) {
    errors.push('Nenhum flashcard classificado como Essencial (essential).');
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
