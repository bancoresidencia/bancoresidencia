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

const ALLOWED_WIDGET_LANGS = new Set([
  'clinical-scheme',
  'visual-scheme',
  'clinical-score',
  'diff-diagnosis',
  'exam-stats',
  'classification-explorer',
  'interactive-staging'
]);

/**
 * Converte expressões simples em LaTeX (> 38,0^\circ\text{C}, \ge 18, etc.)
 * para Unicode limpo. Retorna null quando a expressão exige KaTeX (frações, raízes, etc.).
 */
export function simplifySimpleLatexToUnicode(inner: string): string | null {
  const trimmed = inner.trim();
  if (!trimmed || trimmed.length > 80) return null;
  if (/\\frac|\\sqrt|\\sum|\\int|\\log|_\{|\\begin/.test(trimmed)) {
    return null;
  }
  const unicode = trimmed
    .replace(/\\ge(?:q)?\b/g, '≥')
    .replace(/\\le(?:q)?\b/g, '≤')
    .replace(/\\neq\b/g, '≠')
    .replace(/\\approx\b/g, '≈')
    .replace(/\\pm\b/g, '±')
    .replace(/\\times\b/g, '×')
    .replace(/\\cdot\b/g, '·')
    .replace(/\\rightarrow|\\to\b/g, '→')
    .replace(/\^(?:\{\\circ\}|\\circ)\s*(?:\\text\{C\}|\\mathrm\{C\}|C)/g, ' °C')
    .replace(/\^(?:\{\\circ\}|\\circ)/g, '°')
    .replace(/\\degree\s*(?:\\text\{C\}|\\mathrm\{C\}|C)?/g, (m) => (m.includes('C') ? ' °C' : '°'))
    .replace(/\\text\{([^}]+)\}/g, '$1')
    .replace(/\\mathrm\{([^}]+)\}/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();

  if (/\\[a-zA-Z]+/.test(unicode)) return null;
  return unicode;
}

/**
 * Converte expressões simples em LaTeX ($> 38,0^\circ\text{C}$, $\ge 18$, etc.)
 * para Unicode limpo e remove blocos de código inválidos ou com JSON quebrado.
 */
export function sanitizeClinicalMarkdown(markdown: string): string {
  if (!markdown) return '';

  // 1a. Converte $$...$$ de comparações simples (ex: $$T \ge 38,0^\circ\text{C}$$) para Unicode limpo
  let cleaned = markdown.replace(/\$\$([^$\n]{1,80})\$\$/g, (full, inner: string) => {
    if (inner.includes('=')) return full;
    return simplifySimpleLatexToUnicode(inner) ?? full;
  });

  // 1b. Converte $...$ inline de comparações simples para Unicode limpo
  cleaned = cleaned.replace(/\$([^$\n]{1,80})\$/g, (full, inner: string) => {
    return simplifySimpleLatexToUnicode(inner) ?? full;
  });

  // 2. Valida blocos de código (```lang ... ```): remove blocos não homologados ou JSON inválido
  cleaned = cleaned.replace(/```([a-zA-Z0-9_-]*)\r?\n([\s\S]*?)```/g, (full, rawLang: string, body: string) => {
    const lang = rawLang.trim().toLowerCase();
    if (!ALLOWED_WIDGET_LANGS.has(lang)) {
      return '';
    }
    try {
      JSON.parse(body.trim());
      return full;
    } catch {
      return '';
    }
  });

  // 3. Normaliza subtítulos H5/H6 para H4 e bullets '*' dentro de callouts para '-'
  cleaned = cleaned
    .replace(/^#{5,6}\s+/gm, '#### ')
    .replace(/^(>\s*)\*\s+/gm, '$1- ');

  // 4. Normaliza quebras excessivas
  return cleaned.replace(/\n{3,}/g, '\n\n').trim();
}

export function sanitizeFlashcardText(text: string): string {
  if (!text) return '';
  return sanitizeClinicalMarkdown(text)
    .replace(/\(\s*dica\s*:[^)]*\)/gi, '')
    .replace(/\bDica\s*:[^\n]*/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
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

function formatGuidelineStructuredBody(raw: unknown): string {
  if (typeof raw === 'string') return raw;
  if (!raw || typeof raw !== 'object') return '';

  const obj = raw as {
    sections?: Array<{ title?: string; heading?: string; content?: string; text?: string }>;
    tables?: Array<{ title?: string; caption?: string; headers?: string[]; rows?: string[][] }>;
  };

  if (Array.isArray(obj.sections) || Array.isArray(obj.tables)) {
    const parts: string[] = [];
    if (Array.isArray(obj.sections)) {
      for (const sec of obj.sections) {
        const title = (sec.title || sec.heading || '').trim();
        const text = (sec.content || sec.text || '').trim();
        if (title || text) parts.push(`${title ? `## ${title}\n` : ''}${text}`);
      }
    }
    if (Array.isArray(obj.tables)) {
      for (const tbl of obj.tables) {
        const cap = (tbl.title || tbl.caption || '').trim();
        const hdr = Array.isArray(tbl.headers) ? tbl.headers.join(' | ') : '';
        const rows = Array.isArray(tbl.rows)
          ? tbl.rows.map((r) => (Array.isArray(r) ? r.join(' | ') : String(r))).join('\n')
          : '';
        if (cap || hdr || rows) {
          parts.push(`[TABELA${cap ? `: ${cap}` : ''}]\n${hdr}\n${rows}`);
        }
      }
    }
    if (parts.length > 0) return parts.join('\n\n');
  }

  return JSON.stringify(raw);
}

export function extractGuidelineContextText(
  guidelines: DossierGuidelineSource[],
  maxCharsPrimary = 120000,
  maxCharsSecondary = 18000
): string {
  if (guidelines.length === 0) return '';

  return guidelines
    .map((g, idx) => {
      const isPrimary = idx === 0 || g.coverageRole === 'primary';
      const roleLabel = isPrimary
        ? 'DIRETRIZ BASE PRINCIPAL (MAIS RECENTE & ESPECÍFICA DO FOCO — COBERTURA INTEGRAL OBRIGATÓRIA)'
        : 'DIRETRIZ SECUNDÁRIA / HISTÓRICA (PROIBIDO USAR COMO BASE — USAR APENAS PARA EXPLICAR O QUE MUDOU)';
      const header = `=== ${roleLabel}: ${g.titlePtbr} | ${g.organization} (${g.editionYear}) ===`;
      let body = formatGuidelineStructuredBody(g.fullTextContent);
      const limit = isPrimary ? maxCharsPrimary : maxCharsSecondary;
      if (body.length > limit) {
        body = `${body.slice(0, limit)}\n[...conteúdo truncado no limite de contexto...]`;
      }
      return `${header}\n${body}`;
    })
    .join('\n\n');
}

export function resolveChapterInlineQuestionBlock(
  chapter: DossierSubfocoChapter,
  sectionId: string
): MaterialInlineBlock {
  const seen = new Set<string>();
  const questionIds: string[] = [];
  for (const q of chapter.sampleQuestions) {
    if (q.id && !seen.has(q.id)) {
      seen.add(q.id);
      questionIds.push(q.id);
    }
    if (questionIds.length >= 10) break;
  }
  if (questionIds.length < 10) {
    for (const id of chapter.allQuestionIds) {
      if (id && !seen.has(id)) {
        seen.add(id);
        questionIds.push(id);
      }
      if (questionIds.length >= 10) break;
    }
  }
  return {
    id: `inline-q-${sectionId}`,
    sectionId,
    type: 'questions',
    title: `Questões de Prova — ${chapter.label}`,
    subfocus: chapter.label,
    questionIds,
    limit: 10,
    incidenceTier: mapPriorityTierToIncidence(chapter.priorityTier),
    incidencePct: Number(chapter.percentageWithinFocus.toFixed(1))
  };
}

export function buildReferencesMarkdownSection(
  guidelines: DossierGuidelineSource[],
  extraReferences: string[] = []
): string {
  const seen = new Set<string>();
  const items: string[] = [];

  for (const g of guidelines) {
    const key = `${g.organization}|${g.titlePtbr}|${g.editionYear}`.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);

    const org = g.organization || 'Diretriz Oficial';
    const year = g.editionYear ? ` (${g.editionYear})` : '';
    const role = g.coverageRole === 'primary' ? 'diretriz principal' : 'diretriz complementar';
    items.push(`- **${org}**${year} — *${g.titlePtbr}* (${role})`);
  }

  for (const ref of extraReferences) {
    const clean = ref.replace(/^(?:-\s*|\*\s+)/, '').trim();
    if (!clean) continue;
    const norm = clean.toLowerCase();
    if (seen.has(norm)) continue;
    seen.add(norm);
    items.push(`- ${clean}`);
  }

  if (items.length === 0) {
    return '';
  }

  return `## Referências\n\n${items.join('\n')}`;
}

export function consolidateFocusSummaryMarkdown(
  dossier: FocusProductionDossier,
  submaterials: ProducedSubmaterial[],
  extraReferences: string[] = []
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

  const refsSection = buildReferencesMarkdownSection(dossier.guidelines, extraReferences);
  if (refsSection) {
    parts.push(refsSection);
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
    const front = sanitizeFlashcardText(typeof rec.front === 'string' ? rec.front : '');
    const back = sanitizeFlashcardText(typeof rec.back === 'string' ? rec.back : '');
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
