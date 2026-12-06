'use client';

import { useCallback, useEffect, useMemo, useState, type RefObject } from 'react';
import { studyAnnotationsService } from '@/services/studyAnnotationsService';
import {
  HIGHLIGHTER_COLORS,
  type HighlighterColor,
  type HighlightStyle,
  type StudyHighlight
} from '@/types/studyMaterialAnnotations';
import type { MaterialVersionMode } from '@/types/materials';

export interface ActiveTextSelection {
  text: string;
  sentenceContext: string;
  prefix: string;
  suffix: string;
  sectionId: string | null;
  anchorRect: DOMRect;
}

export interface ActiveEditingHighlight {
  highlight: StudyHighlight;
  anchorRect: DOMRect;
}

function unwrapAllMarks(container: HTMLElement) {
  const marks = container.querySelectorAll('mark[data-material-hl-id]');
  marks.forEach((mark) => {
    const parent = mark.parentNode;
    if (!parent) return;
    while (mark.firstChild) {
      parent.insertBefore(mark.firstChild, mark);
    }
    parent.removeChild(mark);
    parent.normalize();
  });
}

function applySingleHighlightToDom(container: HTMLElement, hl: StudyHighlight) {
  const quote = hl.textQuote.trim();
  if (!quote || quote.length < 2) return;

  const blocks = Array.from(container.querySelectorAll<HTMLElement>('[data-ink-block]'));
  const targetBlocks = hl.sectionId
    ? blocks.filter((el) => el.closest('section')?.id === hl.sectionId)
    : blocks;
  const searchList = targetBlocks.length > 0 ? targetBlocks : blocks;

  for (const block of searchList) {
    if (block.closest('[data-no-highlight="true"]')) continue;
    if (block.querySelector('.katex')) continue;

    const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
    let node: Text | null = walker.nextNode() as Text | null;

    while (node) {
      const text = node.nodeValue || '';
      const idx = text.indexOf(quote);
      if (idx !== -1 && !node.parentElement?.closest('mark[data-material-hl-id]')) {
        const range = document.createRange();
        range.setStart(node, idx);
        range.setEnd(node, idx + quote.length);

        const mark = document.createElement('mark');
        mark.setAttribute('data-material-hl-id', hl.id);
        mark.setAttribute('data-has-note', hl.note ? 'true' : 'false');

        const colorCfg = HIGHLIGHTER_COLORS[hl.color] ?? HIGHLIGHTER_COLORS.yellow;
        if (hl.style === 'underline') {
          mark.className =
            'bg-transparent text-inherit underline decoration-2 underline-offset-4 cursor-pointer rounded-xs px-0.5';
          mark.style.textDecorationColor = colorCfg.borderHex;
        } else if (hl.style === 'strikethrough') {
          mark.className =
            'bg-transparent text-zinc-400 dark:text-zinc-500 line-through decoration-2 cursor-pointer px-0.5';
          mark.style.textDecorationColor = colorCfg.borderHex;
        } else {
          mark.className = `${colorCfg.markClass} rounded-xs px-0.5 cursor-pointer transition-opacity hover:opacity-90`;
        }

        if (hl.note) {
          mark.title = `Nota: ${hl.note}`;
          mark.style.boxShadow = `inset 0 -2px 0 ${colorCfg.borderHex}`;
        }

        try {
          range.surroundContents(mark);
          return;
        } catch {
          return;
        }
      }
      node = walker.nextNode() as Text | null;
    }
  }
}

export function useMaterialHighlights(params: {
  materialId: string;
  mode: MaterialVersionMode;
  userId?: string | null;
  containerRef: RefObject<HTMLElement | null>;
  isSelectionAllowed: boolean;
  renderKey: string;
}) {
  const { materialId, mode, userId, containerRef, isSelectionAllowed, renderKey } = params;

  const [allHighlights, setAllHighlights] = useState<StudyHighlight[]>([]);
  const [activeSelection, setActiveSelection] = useState<ActiveTextSelection | null>(null);
  const [activeEditing, setActiveEditing] = useState<ActiveEditingHighlight | null>(null);

  // Carrega grifos do material e sincroniza com a nuvem
  useEffect(() => {
    let active = true;
    const loaded = studyAnnotationsService.loadMaterialHighlights(
      materialId,
      userId,
      (synced) => {
        if (active) setAllHighlights(synced);
      }
    );
    const frame = window.requestAnimationFrame(() => {
      if (active) setAllHighlights(loaded);
    });
    return () => {
      active = false;
      window.cancelAnimationFrame(frame);
    };
  }, [materialId, userId]);

  const modeHighlights = useMemo(
    () => allHighlights.filter((hl) => (hl.materialMode || 'summary') === mode),
    [allHighlights, mode]
  );

  // Reaplica os <mark> no DOM sempre que mudam grifos, modo ou conteúdo
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    unwrapAllMarks(container);
    for (const hl of modeHighlights) {
      applySingleHighlightToDom(container, hl);
    }

    return () => {
      unwrapAllMarks(container);
    };
  }, [containerRef, modeHighlights, renderKey]);

  // Captura seleção de texto e clique em grifo existente
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const handleSelectionEnd = () => {
      if (!isSelectionAllowed) return;
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed || sel.rangeCount === 0) return;

      const text = sel.toString().trim();
      if (text.length < 2 || text.length > 600) return;

      const range = sel.getRangeAt(0);
      if (!container.contains(range.commonAncestorContainer)) return;

      const rect = range.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) return;

      const ancestorEl =
        range.commonAncestorContainer.nodeType === Node.ELEMENT_NODE
          ? (range.commonAncestorContainer as HTMLElement)
          : range.commonAncestorContainer.parentElement;

      if (ancestorEl?.closest('[data-no-highlight="true"]')) return;

      const sectionId = ancestorEl?.closest('section[id]')?.id ?? null;
      const blockText = ancestorEl?.closest('[data-ink-block]')?.textContent || text;
      const idx = blockText.indexOf(text);
      const prefix = idx > 0 ? blockText.slice(Math.max(0, idx - 32), idx) : '';
      const suffix = idx >= 0 ? blockText.slice(idx + text.length, idx + text.length + 32) : '';

      setActiveEditing(null);
      setActiveSelection({
        text,
        sentenceContext: blockText.slice(0, 320),
        prefix,
        suffix,
        sectionId,
        anchorRect: rect
      });
    };

    const handleMarkClick = (e: MouseEvent) => {
      if (!isSelectionAllowed) return;
      const target = e.target as HTMLElement | null;
      const mark = target?.closest<HTMLElement>('mark[data-material-hl-id]');
      if (!mark) return;

      const id = mark.getAttribute('data-material-hl-id');
      if (!id) return;
      const found = modeHighlights.find((h) => h.id === id);
      if (!found) return;

      e.stopPropagation();
      setActiveSelection(null);
      setActiveEditing({
        highlight: found,
        anchorRect: mark.getBoundingClientRect()
      });
    };

    container.addEventListener('mouseup', handleSelectionEnd);
    container.addEventListener('touchend', handleSelectionEnd);
    container.addEventListener('click', handleMarkClick);

    return () => {
      container.removeEventListener('mouseup', handleSelectionEnd);
      container.removeEventListener('touchend', handleSelectionEnd);
      container.removeEventListener('click', handleMarkClick);
    };
  }, [containerRef, isSelectionAllowed, modeHighlights]);

  const addHighlightFromSelection = useCallback(
    (color: HighlighterColor, style: HighlightStyle = 'highlight', note?: string) => {
      if (!activeSelection) return;
      const newHl: StudyHighlight = {
        id:
          typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
            ? `hl-${crypto.randomUUID()}`
            : `hl-${Date.now()}`,
        materialId,
        materialMode: mode,
        sectionId: activeSelection.sectionId,
        userId: userId ?? null,
        textQuote: activeSelection.text,
        prefix: activeSelection.prefix,
        suffix: activeSelection.suffix,
        color,
        style,
        note,
        createdAt: new Date().toISOString()
      };
      const updated = studyAnnotationsService.addHighlight(materialId, newHl, userId);
      setAllHighlights(updated);
      setActiveSelection(null);
      window.getSelection()?.removeAllRanges();
    },
    [activeSelection, materialId, mode, userId]
  );

  const updateHighlight = useCallback(
    (id: string, updates: Partial<StudyHighlight>) => {
      const updated = studyAnnotationsService.updateHighlight(materialId, id, updates, userId);
      setAllHighlights(updated);
      setActiveEditing((prev) =>
        prev && prev.highlight.id === id
          ? { ...prev, highlight: { ...prev.highlight, ...updates } }
          : prev
      );
    },
    [materialId, userId]
  );

  const removeHighlight = useCallback(
    (id: string) => {
      const updated = studyAnnotationsService.removeHighlight(materialId, id, userId);
      setAllHighlights(updated);
      setActiveEditing(null);
    },
    [materialId, userId]
  );

  const focusHighlightInDom = useCallback(
    (highlightId: string, fallbackSectionId?: string | null) => {
      const container = containerRef.current;
      const mark = container?.querySelector<HTMLElement>(
        `mark[data-material-hl-id="${highlightId}"]`
      );
      if (mark) {
        mark.scrollIntoView({ behavior: 'smooth', block: 'center' });
        const found = modeHighlights.find((h) => h.id === highlightId);
        if (found) {
          window.setTimeout(() => {
            setActiveEditing({
              highlight: found,
              anchorRect: mark.getBoundingClientRect()
            });
          }, 320);
        }
        return;
      }
      if (fallbackSectionId) {
        document.getElementById(fallbackSectionId)?.scrollIntoView({
          behavior: 'smooth',
          block: 'start'
        });
      }
    },
    [containerRef, modeHighlights]
  );

  return {
    highlights: modeHighlights,
    activeSelection,
    activeEditing,
    clearSelection: () => setActiveSelection(null),
    clearEditing: () => setActiveEditing(null),
    addHighlightFromSelection,
    updateHighlight,
    removeHighlight,
    focusHighlightInDom
  };
}
