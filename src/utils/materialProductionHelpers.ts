import type {
  DossierGuidelineSource,
  DossierSubfocoChapter,
  FocusProductionDossier
} from '@/utils/focusDossierBuilder';
import type { MaterialIncidenceTier, MaterialInlineBlock } from '@/types/materials';

export interface ProducedSubmaterial {
  chapterOrder: number;
  nodeKey: string;
  title: string;
  markdownContent: string;
  heatScore: number;
  inlineBlock: MaterialInlineBlock;
  guidelineIds: string[];
}

export interface ProducedOfficialFlashcard {
  nodeKey: string;
  focusKey: string;
  especialidade: string;
  tema: string;
  foco: string;
  subfoco: string;
  subSubfoco: string | null;
  front: string;
  back: string;
  commentary: string | null;
  priority: 'essential' | 'standard';
  guidelineRef: string | null;
  sourceQuestionIds: string[];
}

export function mapPriorityTierToIncidence(tier: string): MaterialIncidenceTier {
  if (tier === 'critica') return 'critical';
  if (tier === 'alta') return 'high';
  if (tier === 'media') return 'medium';
  return 'low';
}

export function slugifyChapterSection(chapterOrder: number, title: string): string {
  const base = title
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return `sec-${chapterOrder}-${base || 'capitulo'}`;
}

export function extractGuidelineContextText(
  guidelines: DossierGuidelineSource[],
  maxCharsPerGuideline = 28000
): string {
  if (guidelines.length === 0) return '';

  return guidelines
    .map((g) => {
      const header = `=== DIRETRIZ (${g.coverageRole.toUpperCase()}): ${g.titlePtbr} | ${g.organization} (${g.editionYear}) ===`;
      let body = '';
      if (typeof g.fullTextContent === 'string') {
        body = g.fullTextContent;
      } else if (g.fullTextContent && typeof g.fullTextContent === 'object') {
        body = JSON.stringify(g.fullTextContent);
      }
      if (body.length > maxCharsPerGuideline) {
        body = `${body.slice(0, maxCharsPerGuideline)}\n[...conteúdo truncado no limite de contexto...]`;
      }
      return `${header}\n${body}`;
    })
    .join('\n\n');
}

export function resolveChapterInlineQuestionBlock(
  chapter: DossierSubfocoChapter,
  sectionId: string
): MaterialInlineBlock {
  const questionIds = chapter.sampleQuestions.slice(0, 6).map((q) => q.id);
  return {
    id: `inline-q-${sectionId}`,
    sectionId,
    type: 'questions',
    title: `Questões de Prova — ${chapter.label}`,
    subfocus: chapter.label,
    questionIds: questionIds.length > 0 ? questionIds : chapter.allQuestionIds.slice(0, 6),
    limit: 4,
    incidenceTier: mapPriorityTierToIncidence(chapter.priorityTier),
    incidencePct: Number(chapter.percentageWithinFocus.toFixed(1))
  };
}

export function consolidateFocusSummaryMarkdown(
  dossier: FocusProductionDossier,
  submaterials: ProducedSubmaterial[]
): {
  summaryMarkdown: string;
  inlineBlocks: MaterialInlineBlock[];
  linkedQuestionIds: string[];
} {
  const ordered = [...submaterials].sort((a, b) => a.chapterOrder - b.chapterOrder);
  const parts: string[] = [];
  const inlineBlocks: MaterialInlineBlock[] = [];
  const linkedSet = new Set<string>();

  for (const sub of ordered) {
    const heading = `## ${sub.chapterOrder}. ${sub.title}`;
    const body = sub.markdownContent.replace(/^##\s+[^\n]+\n*/m, '').trim();
    parts.push(`${heading}\n\n${body}`);
    inlineBlocks.push(sub.inlineBlock);
    for (const qid of sub.inlineBlock.questionIds ?? []) {
      linkedSet.add(qid);
    }
  }

  // Garante também inclusão das principais questões dos capítulos do dossiê
  for (const ch of dossier.chapters) {
    for (const qid of ch.allQuestionIds.slice(0, 4)) {
      linkedSet.add(qid);
    }
  }

  return {
    summaryMarkdown: parts.join('\n\n---\n\n'),
    inlineBlocks,
    linkedQuestionIds: Array.from(linkedSet)
  };
}

export function validateGeneratedFlashcards(
  rawCards: unknown,
  dossier: FocusProductionDossier,
  chapter: DossierSubfocoChapter
): ProducedOfficialFlashcard[] {
  if (!Array.isArray(rawCards)) return [];
  const valid: ProducedOfficialFlashcard[] = [];

  for (const item of rawCards) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const front = typeof rec.front === 'string' ? rec.front.trim() : '';
    const back = typeof rec.back === 'string' ? rec.back.trim() : '';
    if (front.length < 10 || back.length < 5) continue;

    const rawPriority = String(rec.priority || '').trim().toLowerCase();
    const priority: 'essential' | 'standard' =
      rawPriority === 'standard' || rawPriority === 'nao_essencial' || rawPriority === 'não essencial'
        ? 'standard'
        : 'essential';

    const subSubfoco =
      typeof rec.sub_subfoco === 'string' && rec.sub_subfoco.trim().length > 0
        ? rec.sub_subfoco.trim()
        : null;

    const matchedSsf = subSubfoco
      ? chapter.subSubfocos.find(
          (s) => s.label.toLowerCase() === subSubfoco.toLowerCase()
        )
      : undefined;

    valid.push({
      nodeKey: matchedSsf?.nodeKey ?? chapter.nodeKey,
      focusKey: dossier.focusKey,
      especialidade: dossier.especialidade,
      tema: dossier.tema,
      foco: dossier.foco,
      subfoco: chapter.label,
      subSubfoco: matchedSsf?.label ?? subSubfoco,
      front,
      back,
      commentary: typeof rec.commentary === 'string' ? rec.commentary.trim() : null,
      priority,
      guidelineRef:
        typeof rec.guideline_ref === 'string' && rec.guideline_ref.trim()
          ? rec.guideline_ref.trim()
          : dossier.guidelines[0]?.titlePtbr ?? null,
      sourceQuestionIds: chapter.allQuestionIds.slice(0, 4)
    });
  }

  return valid;
}
