import {
  validateClinicalSchemeWidget,
  validateClinicalScoreWidget,
  validateDiffDiagnosisWidget,
  type NormalizedClinicalScheme,
  type NormalizedClinicalScore,
  type NormalizedDiffDiagnosis,
  type WidgetValidationResult
} from './materialWidgetSchemas';

export interface MaterialTocSubtopic {
  id: string;
  title: string;
}

export interface MaterialTocEntry {
  id: string;
  title: string;
  subtopics: MaterialTocSubtopic[];
}

export type MaterialBlock =
  | { type: 'paragraph'; text: string }
  | { type: 'heading3'; id: string; text: string }
  | { type: 'heading4'; text: string }
  | { type: 'unordered-list'; items: string[] }
  | { type: 'ordered-list'; items: string[] }
  | { type: 'table'; headers: string[]; rows: string[][] }
  | {
      type: 'callout';
      variant: 'warning' | 'important' | 'tip' | 'note' | 'caution';
      title: string;
      lines: string[];
    }
  | { type: 'math-block'; expression: string }
  | { type: 'image'; alt: string; src: string }
  | {
      type: 'widget';
      lang: string;
      content: string;
      parsedScore?: WidgetValidationResult<NormalizedClinicalScore>;
      parsedDiff?: WidgetValidationResult<NormalizedDiffDiagnosis>;
      parsedScheme?: WidgetValidationResult<NormalizedClinicalScheme>;
    }
  | { type: 'divider' };

export interface MaterialSection {
  id: string;
  title: string | null;
  blocks: MaterialBlock[];
  subtopics: MaterialTocSubtopic[];
}

export interface ParsedMaterialDocument {
  sections: MaterialSection[];
  toc: MaterialTocEntry[];
}

const EMOJI_STRIP_REGEX = /[\p{Extended_Pictographic}\uFE0F]/gu;

export function cleanHeadingText(raw: string): string {
  return raw
    .replace(EMOJI_STRIP_REGEX, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function slugifyHeading(raw: string, fallbackIndex: number): string {
  const base = cleanHeadingText(raw)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return base || `secao-${fallbackIndex}`;
}

function parseTableRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cell.trim());
}

function isTableSeparator(line: string): boolean {
  const trimmed = line.trim();
  return /^\|?[\s:-]+(\|[\s:-]+)+\|?$/.test(trimmed);
}

function parseAlertHeader(line: string): {
  variant: 'warning' | 'important' | 'tip' | 'note' | 'caution';
  title: string;
} | null {
  const match = line.match(/^\[!(WARNING|IMPORTANT|TIP|NOTE|CAUTION)\]\s*(.*)$/i);
  if (!match) return null;
  const rawVariant = match[1].toLowerCase() as
    | 'warning'
    | 'important'
    | 'tip'
    | 'note'
    | 'caution';
  const defaultTitles: Record<typeof rawVariant, string> = {
    warning: 'Atenção para Prova',
    important: 'Ponto Crítico',
    tip: 'Dica Clínica',
    note: 'Observação',
    caution: 'Alerta de Segurança'
  };
  const custom = cleanHeadingText(match[2] || '').replace(/:$/, '');
  return {
    variant: rawVariant,
    title: custom || defaultTitles[rawVariant]
  };
}

export function parseMaterialMarkdown(markdown: string): ParsedMaterialDocument {
  const normalized = markdown.replace(/\r\n/g, '\n').trim();
  if (!normalized) {
    return { sections: [], toc: [] };
  }

  const lines = normalized.split('\n');
  const sections: MaterialSection[] = [];
  const usedIds = new Set<string>();

  const uniqueId = (raw: string, idx: number): string => {
    const base = slugifyHeading(raw, idx);
    let candidate = base;
    let counter = 2;
    while (usedIds.has(candidate)) {
      candidate = `${base}-${counter}`;
      counter += 1;
    }
    usedIds.add(candidate);
    return candidate;
  };

  let currentSection: MaterialSection = {
    id: 'introducao',
    title: null,
    blocks: [],
    subtopics: []
  };

  const pushCurrentSectionIfNotEmpty = () => {
    if (currentSection.title !== null || currentSection.blocks.length > 0) {
      sections.push(currentSection);
    }
  };

  let i = 0;
  let headingCounter = 1;

  while (i < lines.length) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // Regra de Topo Limpo: ignora H1 redundante no corpo do markdown
    if (/^#\s+/.test(trimmed)) {
      i += 1;
      continue;
    }

    // Divisória horizontal
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      currentSection.blocks.push({ type: 'divider' });
      i += 1;
      continue;
    }

    // Nova seção H2
    if (/^##\s+/.test(trimmed)) {
      pushCurrentSectionIfNotEmpty();
      const title = cleanHeadingText(trimmed.replace(/^##\s+/, ''));
      const id = uniqueId(title, headingCounter);
      headingCounter += 1;
      currentSection = {
        id,
        title,
        blocks: [],
        subtopics: []
      };
      i += 1;
      continue;
    }

    // Subtópico H3
    if (/^###\s+/.test(trimmed)) {
      const text = cleanHeadingText(trimmed.replace(/^###\s+/, ''));
      const id = uniqueId(text, headingCounter);
      headingCounter += 1;
      currentSection.subtopics.push({ id, title: text });
      currentSection.blocks.push({ type: 'heading3', id, text });
      i += 1;
      continue;
    }

    // Subtítulo H4 / H5 / H6
    if (/^#{4,6}\s+/.test(trimmed)) {
      const text = cleanHeadingText(trimmed.replace(/^#{4,6}\s+/, ''));
      currentSection.blocks.push({ type: 'heading4', text });
      i += 1;
      continue;
    }

    // Bloco de código / Widget declarativo (```...)
    if (trimmed.startsWith('```')) {
      const lang = trimmed.slice(3).trim().toLowerCase();
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) i += 1;
      const widgetLang = lang || 'text';
      const widgetContent = codeLines.join('\n').trim();
      currentSection.blocks.push({
        type: 'widget',
        lang: widgetLang,
        content: widgetContent,
        parsedScore:
          widgetLang === 'clinical-score' ? validateClinicalScoreWidget(widgetContent) : undefined,
        parsedDiff:
          widgetLang === 'diff-diagnosis' ? validateDiffDiagnosisWidget(widgetContent) : undefined,
        parsedScheme:
          widgetLang === 'clinical-scheme' || widgetLang === 'visual-scheme'
            ? validateClinicalSchemeWidget(widgetContent)
            : undefined
      });
      continue;
    }

    // Bloco matemático ($$ ... $$)
    if (trimmed.startsWith('$$')) {
      if (trimmed.endsWith('$$') && trimmed.length > 4) {
        currentSection.blocks.push({
          type: 'math-block',
          expression: trimmed.slice(2, -2).trim()
        });
        i += 1;
        continue;
      }
      const mathLines: string[] = [];
      const firstRest = trimmed.slice(2).trim();
      if (firstRest) mathLines.push(firstRest);
      i += 1;
      while (i < lines.length && !lines[i].trim().endsWith('$$')) {
        mathLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) {
        const closing = lines[i].trim().replace(/\$\$$/, '').trim();
        if (closing) mathLines.push(closing);
        i += 1;
      }
      currentSection.blocks.push({
        type: 'math-block',
        expression: mathLines.join('\n').trim()
      });
      continue;
    }

    // Imagem Markdown isolada ![alt](src)
    const imgMatch = trimmed.match(/^!\[([^\]]*)\]\(([^)]+)\)$/);
    if (imgMatch) {
      currentSection.blocks.push({
        type: 'image',
        alt: imgMatch[1].trim(),
        src: imgMatch[2].trim()
      });
      i += 1;
      continue;
    }

    // Callout / Blockquote (> ...)
    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i += 1;
      }
      const firstLine = quoteLines[0] ?? '';
      const alertMeta = parseAlertHeader(firstLine);
      if (alertMeta) {
        currentSection.blocks.push({
          type: 'callout',
          variant: alertMeta.variant,
          title: alertMeta.title,
          lines: quoteLines.slice(1).filter((l) => l.trim().length > 0)
        });
      } else {
        currentSection.blocks.push({
          type: 'callout',
          variant: 'note',
          title: 'Destaque Clínico',
          lines: quoteLines.filter((l) => l.trim().length > 0)
        });
      }
      continue;
    }

    // Tabela Markdown
    if (
      trimmed.includes('|') &&
      i + 1 < lines.length &&
      isTableSeparator(lines[i + 1])
    ) {
      const headers = parseTableRow(trimmed);
      const rows: string[][] = [];
      i += 2;
      while (i < lines.length && lines[i].trim().includes('|') && lines[i].trim().length > 0) {
        rows.push(parseTableRow(lines[i]));
        i += 1;
      }
      currentSection.blocks.push({ type: 'table', headers, rows });
      continue;
    }

    // Lista não ordenada (- ou * )
    if (/^[-*•]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*•]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*•]\s+/, ''));
        i += 1;
      }
      currentSection.blocks.push({ type: 'unordered-list', items });
      continue;
    }

    // Lista ordenada (1. ...)
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ''));
        i += 1;
      }
      currentSection.blocks.push({ type: 'ordered-list', items });
      continue;
    }

    // Parágrafo contínuo
    const paraLines: string[] = [trimmed];
    i += 1;
    while (
      i < lines.length &&
      lines[i].trim().length > 0 &&
      !/^(#{1,4}\s+|```|\$\$|>|[-*•]\s+|\d+\.\s+|!\[|-{3,}$|\*{3,}$)/.test(lines[i].trim()) &&
      !(lines[i].trim().includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1]))
    ) {
      paraLines.push(lines[i].trim());
      i += 1;
    }

    currentSection.blocks.push({
      type: 'paragraph',
      text: paraLines.join(' ')
    });
  }

  pushCurrentSectionIfNotEmpty();

  const toc: MaterialTocEntry[] = sections
    .filter((sec) => sec.title !== null)
    .map((sec) => ({
      id: sec.id,
      title: sec.title as string,
      subtopics: sec.subtopics
    }));

  return { sections, toc };
}
