'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import {
  CalendarCheck2,
  ChevronLeft,
  ChevronRight,
  Pencil,
  Plus,
  ShieldCheck
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { cn } from '@/components/ui/cn';
import { AddFlashcardDrawer } from '@/components/flashcards/AddFlashcardDrawer';
import { HighlightDetailPopover } from '@/components/study-material/HighlightDetailPopover';
import { StudySelectionFloatingMenu } from '@/components/study-material/StudySelectionFloatingMenu';
import { UniversalRecurrenceStatsCard } from '@/components/study-material/UniversalRecurrenceStatsCard';
import type { FocusExamAnalytics } from '@/types/analytics';
import { useMaterialChecklistSync } from '@/hooks/useMaterialChecklistSync';
import { useMaterialHighlights } from '@/hooks/useMaterialHighlights';
import { useMaterialTocSpy } from '@/hooks/useMaterialTocSpy';
import { saveMaterialReadingTelemetry } from '@/services/materialsProgressService';
import { prefetchStudyInkPrefix } from '@/services/studyInk';
import {
  configureInkContext,
  getStudyInkServerSnapshot,
  getStudyInkSnapshot,
  subscribeStudyInkStore,
  toggleInkOpen
} from '@/services/studyInkStore';
import { parseMaterialMarkdown, type MaterialSection } from '@/utils/materialMarkdownParser';
import { InlineMaterialFlashcardBlock } from './InlineMaterialFlashcardBlock';
import { InlineMaterialQuestionBlock } from './InlineMaterialQuestionBlock';
import { MaterialEmptyState } from './MaterialEmptyState';
import { MaterialFooterActions } from './MaterialFooterActions';
import { MaterialSectionRenderer } from './MaterialSectionRenderer';
import { MaterialTocSidebar, type MaterialSidebarNoteItem } from './MaterialTocSidebar';
import { MaterialTopBar } from './MaterialTopBar';
import type {
  MaterialDetailPayload,
  MaterialInlineBlock,
  MaterialVersionMode
} from '@/types/materials';

function extractSectionInlineBlocks(
  section: MaterialSection,
  dbBlocks: MaterialInlineBlock[]
): MaterialInlineBlock[] {
  const fromMarkdown: MaterialInlineBlock[] = [];

  section.blocks.forEach((block, idx) => {
    if (block.type !== 'widget') return;
    if (block.lang !== 'inline-questions' && block.lang !== 'inline-flashcards') return;
    try {
      const parsed = JSON.parse(block.content) as Partial<MaterialInlineBlock>;
      fromMarkdown.push({
        id: parsed.id || `${section.id}-${block.lang}-${idx}`,
        sectionId: section.id,
        type: block.lang === 'inline-questions' ? 'questions' : 'flashcards',
        title: parsed.title,
        subfocus: parsed.subfocus,
        questionIds: Array.isArray(parsed.questionIds) ? parsed.questionIds : undefined,
        flashcardIds: Array.isArray(parsed.flashcardIds) ? parsed.flashcardIds : undefined,
        limit: typeof parsed.limit === 'number' ? parsed.limit : undefined,
        incidenceTier: parsed.incidenceTier,
        incidencePct: typeof parsed.incidencePct === 'number' ? parsed.incidencePct : undefined,
        targetCount: typeof parsed.targetCount === 'number' ? parsed.targetCount : undefined
      });
    } catch {
      // Ignora JSON malformado sem quebrar leitura
    }
  });

  const fromDb = dbBlocks.filter((b) => b.sectionId === section.id);
  return [...fromMarkdown, ...fromDb];
}

const TOC_OPEN_STORAGE_KEY = 'bancoresidencia_material_toc_open';
const FONT_SIZE_STORAGE_KEY = 'bancoresidencia_materials_font_size_v1';
const FONT_SIZE_STEPS = [15, 16, 18, 20] as const;
const WIDTH_STORAGE_KEY = 'bancoresidencia_materials_width_v1';
const READING_WIDTH_OPTIONS = [
  { id: 'narrow', label: 'Estreita', className: 'max-w-4xl' },
  { id: 'medium', label: 'Média', className: 'max-w-5xl' },
  { id: 'wide', label: 'Larga', className: 'max-w-7xl' }
] as const;
type ReadingWidthId = (typeof READING_WIDTH_OPTIONS)[number]['id'];

interface MaterialReaderShellProps {
  detail: MaterialDetailPayload;
}

export const MaterialReaderShell: React.FC<MaterialReaderShellProps> = ({ detail }) => {
  const { user } = useAuth();
  const { focus, prevFocus, nextFocus } = detail;

  const {
    isMaterialCompleted,
    isScheduleConfirmed,
    toggleMaterial,
    toggleScheduleConfirm
  } = useMaterialChecklistSync();

  const initialMode: MaterialVersionMode =
    detail.summaryMarkdown ? 'summary' : detail.bookMarkdown ? 'book' : 'summary';

  const [mode, setMode] = useState<MaterialVersionMode>(initialMode);
  const [isTocOpen, setIsTocOpen] = useState<boolean>(false);
  const [fontSizeIdx, setFontSizeIdx] = useState<number>(() => {
    if (typeof window === 'undefined') return 1;
    try {
      const saved = Number.parseInt(localStorage.getItem(FONT_SIZE_STORAGE_KEY) || '1', 10);
      if (saved >= 0 && saved < FONT_SIZE_STEPS.length) return saved;
    } catch {
      // ignore
    }
    return 1;
  });
  const activeFontSizePx = FONT_SIZE_STEPS[fontSizeIdx] ?? 16;

  const handleChangeFontSize = useCallback((delta: -1 | 1) => {
    setFontSizeIdx((prev) => {
      const next = Math.min(FONT_SIZE_STEPS.length - 1, Math.max(0, prev + delta));
      try {
        localStorage.setItem(FONT_SIZE_STORAGE_KEY, String(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const [readingWidth, setReadingWidth] = useState<ReadingWidthId>(() => {
    if (typeof window === 'undefined') return 'medium';
    try {
      const saved = localStorage.getItem(WIDTH_STORAGE_KEY);
      if (saved === 'narrow' || saved === 'medium' || saved === 'wide') return saved;
    } catch {
      // ignore
    }
    return 'medium';
  });
  const activeWidthClass =
    READING_WIDTH_OPTIONS.find((o) => o.id === readingWidth)?.className || 'max-w-5xl';

  const handleChangeReadingWidth = useCallback((nextWidth: ReadingWidthId) => {
    setReadingWidth(nextWidth);
    try {
      localStorage.setItem(WIDTH_STORAGE_KEY, nextWidth);
    } catch {
      // ignore
    }
  }, []);
  const [activeKeyPointIdx, setActiveKeyPointIdx] = useState<number>(0);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [tocTopOffset, setTocTopOffset] = useState<number>(156);
  const [flashcardDraft, setFlashcardDraft] = useState<{
    isOpen: boolean;
    front?: string;
    back?: string;
    comment?: string;
  }>({ isOpen: false });

  const articleRef = useRef<HTMLElement | null>(null);
  const topBarWrapperRef = useRef<HTMLDivElement | null>(null);

  // Calcula posição exata abaixo da MaterialTopBar (adapta automaticamente ao banner Admin ou aluno)
  useEffect(() => {
    const syncTopOffset = () => {
      const el = topBarWrapperRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      setTocTopOffset(Math.max(76, Math.round(rect.bottom + 12)));
    };
    syncTopOffset();
    window.addEventListener('scroll', syncTopOffset, { passive: true });
    window.addEventListener('resize', syncTopOffset);
    return () => {
      window.removeEventListener('scroll', syncTopOffset);
      window.removeEventListener('resize', syncTopOffset);
    };
  }, []);

  const inkState = useSyncExternalStore(
    subscribeStudyInkStore,
    getStudyInkSnapshot,
    getStudyInkServerSnapshot
  );

  const effectiveMaterialId = focus.materialId || focus.focusKey;

  // Configura a Caneta Médica à esquerda em /materiais (sem afetar /questoes)
  useEffect(() => {
    configureInkContext({
      scope: 'materials',
      defaultDockPosition: 'left',
      hideFloatingFab: true,
      contextLabel: 'deste material',
      defaultOpenDesktop: true
    });
    return () => {
      configureInkContext({
        scope: 'questions',
        defaultDockPosition: 'right',
        hideFloatingFab: false,
        contextLabel: 'desta questão'
      });
    };
  }, []);

  // Hidrata em 1 chamada HTTP todas as seções de tinta deste material + versão
  useEffect(() => {
    if (!user?.id) return;
    void prefetchStudyInkPrefix(`material:${effectiveMaterialId}:${mode}:`, user.id);
  }, [effectiveMaterialId, mode, user?.id]);

  // Abre automaticamente o Sumário Direito no desktop (>= 1024px) salvo preferência contrária do aluno
  useEffect(() => {
    if (window.innerWidth < 1024) return;
    try {
      const saved = localStorage.getItem(TOC_OPEN_STORAGE_KEY);
      const shouldOpen = saved !== null ? saved === 'true' : true;
      if (shouldOpen) {
        const frame = window.requestAnimationFrame(() => setIsTocOpen(true));
        return () => window.cancelAnimationFrame(frame);
      }
    } catch {
      const frame = window.requestAnimationFrame(() => setIsTocOpen(true));
      return () => window.cancelAnimationFrame(frame);
    }
  }, []);

  const activeMarkdown = mode === 'book' ? detail.bookMarkdown : detail.summaryMarkdown;

  const parsedDoc = useMemo(
    () => (activeMarkdown ? parseMaterialMarkdown(activeMarkdown) : { sections: [], toc: [] }),
    [activeMarkdown]
  );

  const TOPIC_ZERO_ID = 'o-que-mais-cai-na-residencia';
  const hasTopicZeroInToc = parsedDoc.toc.some((entry) =>
    entry.title.toLowerCase().includes('o que mais cai')
  );
  const effectiveToc = useMemo(() => {
    if (!detail.recurrenceStats || hasTopicZeroInToc) return parsedDoc.toc;
    return [
      { id: TOPIC_ZERO_ID, title: '0. O que mais cai na residência médica?', subtopics: [] },
      ...parsedDoc.toc
    ];
  }, [detail.recurrenceStats, hasTopicZeroInToc, parsedDoc.toc]);

  const { activeHeadingId, readProgressPct, scrollToHeading } = useMaterialTocSpy(effectiveToc);

  const {
    highlights,
    activeSelection,
    activeEditing,
    clearSelection,
    clearEditing,
    addHighlightFromSelection,
    updateHighlight,
    removeHighlight,
    focusHighlightInDom
  } = useMaterialHighlights({
    materialId: effectiveMaterialId,
    mode,
    userId: user?.id,
    containerRef: articleRef,
    isSelectionAllowed: !inkState.open || inkState.tool === 'read',
    renderKey: `${effectiveMaterialId}-${mode}-${parsedDoc.sections.length}`
  });

  const sidebarNotes = useMemo<MaterialSidebarNoteItem[]>(
    () =>
      highlights.map((hl) => ({
        id: hl.id,
        quote: hl.textQuote,
        note: hl.note,
        color: hl.color,
        sectionId: hl.sectionId
      })),
    [highlights]
  );

  const openFlashcardCreator = useCallback(
    (prefill?: { front?: string; back?: string; comment?: string }) => {
      clearSelection();
      clearEditing();
      setFlashcardDraft({
        isOpen: true,
        front: prefill?.front,
        back: prefill?.back,
        comment: prefill?.comment
      });
    },
    [clearSelection, clearEditing]
  );

  // Salva telemetria de leitura (nunca marca material_completed automaticamente)
  useEffect(() => {
    void saveMaterialReadingTelemetry(
      {
        focusKey: focus.focusKey,
        materialId: focus.materialId,
        mode,
        sectionId: activeHeadingId,
        readProgressPct
      },
      user?.id
    );
  }, [focus.focusKey, focus.materialId, mode, user?.id, activeHeadingId, readProgressPct]);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((current) => (current === msg ? null : current));
    }, 2800);
  }, []);

  const handleToggleToc = useCallback(() => {
    setIsTocOpen((prev) => {
      const next = !prev;
      if (typeof window !== 'undefined' && window.innerWidth >= 1024) {
        try {
          localStorage.setItem(TOC_OPEN_STORAGE_KEY, String(next));
        } catch {
          // ignore
        }
      }
      return next;
    });
  }, []);

  const handleToggleMaterial = useCallback(async () => {
    const next = await toggleMaterial(focus);
    showToast(
      next ? 'Material marcado como visto.' : 'Material removido dos materiais vistos.'
    );
  }, [focus, toggleMaterial, showToast]);

  const handleToggleSchedule = useCallback(async () => {
    const next = await toggleScheduleConfirm(focus);
    showToast(
      next
        ? 'Foco confirmado no checklist do Cronograma.'
        : 'Foco desmarcado do checklist do Cronograma.'
    );
  }, [focus, toggleScheduleConfirm, showToast]);

  const handleSelectSubfocus = useCallback(
    (subfocoName: string, banca: string) => {
      const params = new URLSearchParams({
        especialidade: focus.especialidade,
        tema: focus.tema,
        foco: focus.foco,
        mode: 'filtros'
      });
      if (subfocoName) params.set('subfoco', subfocoName);
      if (banca && banca !== 'Todas') params.set('banca', banca);
      window.open(`/questoes?${params.toString()}`, '_blank', 'noopener,noreferrer');
    },
    [focus.especialidade, focus.tema, focus.foco]
  );

  const completed = isMaterialCompleted(focus.focusKey);
  const scheduled = isScheduleConfirmed(focus.focusKey);
  const totalKeyPoints = detail.keyPoints.length;

  return (
    <div className="min-w-0 max-w-full">
      <div ref={topBarWrapperRef} className="sticky top-0 z-20">
        <MaterialTopBar
        especialidade={focus.especialidade}
        tema={focus.tema}
        mode={mode}
        hasSummary={focus.hasSummary}
        hasBook={focus.hasBook}
        onChangeMode={setMode}
        isMaterialCompleted={completed}
        isScheduleConfirmed={scheduled}
        onToggleMaterial={() => void handleToggleMaterial()}
        onToggleSchedule={() => void handleToggleSchedule()}
        isTocOpen={isTocOpen}
        onToggleToc={handleToggleToc}
        tocCount={parsedDoc.toc.length}
        leftSlot={
          <button
            type="button"
            onClick={toggleInkOpen}
            aria-pressed={inkState.open}
            title={inkState.open ? 'Ocultar barra da caneta' : 'Abrir barra da caneta à esquerda'}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer shrink-0',
              inkState.open
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                : 'border-zinc-200 dark:border-zinc-800 bg-[var(--bg-card,#ffffff)] dark:bg-[#121215] text-zinc-700 dark:text-zinc-300 hover:border-zinc-300 dark:hover:border-zinc-700'
            )}
          >
            <Pencil className="h-3.5 w-3.5" strokeWidth={1.8} />
            <span>Caneta</span>
          </button>
        }
          rightExtraSlot={
            <button
              type="button"
              onClick={() => openFlashcardCreator()}
              title="Criar flashcard vinculado a este foco durante a leitura"
              className="inline-flex items-center gap-1 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-[var(--bg-card,#ffffff)] dark:bg-[#121215] px-2.5 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:border-[var(--primary-color)] hover:text-[var(--primary-color)] transition-colors cursor-pointer shrink-0"
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={2} />
              <span className="hidden sm:inline">Flashcard</span>
            </button>
          }
        />
      </div>

      <div
        className={cn(
          'max-w-7xl mx-auto pt-5 sm:pt-6 min-w-0 transition-all duration-200',
          inkState.open && !inkState.isDockCollapsed && inkState.dockPosition === 'left'
            ? 'md:pl-14'
            : '',
          isTocOpen ? 'lg:pr-[316px] xl:pr-[332px]' : ''
        )}
      >
        {/* Coluna Central de Leitura (largura configurável: Estreita / Média / Larga) */}
        <div
          className={cn(
            'w-full min-w-0 mx-auto transition-all duration-200',
            activeWidthClass
          )}
        >
          {/* Cabeçalho Editorial do Foco */}
          <header className="mb-6 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-[var(--bg-card,#ffffff)] dark:bg-[#121215] p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400">
                <span className="font-medium text-zinc-700 dark:text-zinc-300">
                  {focus.especialidade}
                </span>
                <span aria-hidden="true">•</span>
                <span>{focus.tema}</span>
                {focus.lastUpdatedYear && (
                  <>
                    <span aria-hidden="true">•</span>
                    <span className="tabular-nums">Atualizado {focus.lastUpdatedYear}</span>
                  </>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <div
                  className="inline-flex items-center rounded-xl border border-zinc-200 dark:border-zinc-800 bg-[var(--bg-card,#ffffff)] dark:bg-[#121215] p-0.5"
                  role="group"
                  aria-label="Tamanho do texto"
                >
                  <button
                    type="button"
                    onClick={() => handleChangeFontSize(-1)}
                    disabled={fontSizeIdx === 0}
                    title="Diminuir tamanho do texto"
                    className="px-2 py-0.5 rounded-lg text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40 cursor-pointer transition-colors"
                  >
                    A-
                  </button>
                  <span className="px-1 text-[11px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                    {activeFontSizePx}px
                  </span>
                  <button
                    type="button"
                    onClick={() => handleChangeFontSize(1)}
                    disabled={fontSizeIdx === FONT_SIZE_STEPS.length - 1}
                    title="Aumentar tamanho do texto"
                    className="px-2 py-0.5 rounded-lg text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40 cursor-pointer transition-colors"
                  >
                    A+
                  </button>
                </div>
                <div
                  className="hidden md:inline-flex items-center rounded-xl border border-zinc-200 dark:border-zinc-800 bg-[var(--bg-card,#ffffff)] dark:bg-[#121215] p-0.5 shrink-0"
                  title="Largura da área de leitura"
                >
                  {READING_WIDTH_OPTIONS.map((opt) => {
                    const active = readingWidth === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => handleChangeReadingWidth(opt.id)}
                        title={`Largura ${opt.label}`}
                        className={cn(
                          'px-2 py-0.5 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer',
                          active
                            ? 'bg-[var(--accent-subtle)] text-[var(--primary-color)]'
                            : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                        )}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
                {prevFocus && (
                  <Link
                    href={`/materiais/${prevFocus.slug}`}
                    title={`Foco Anterior: ${prevFocus.foco}`}
                    className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 dark:border-zinc-800 px-2 py-1 text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:border-[var(--primary-color)] hover:text-[var(--primary-color)] transition-colors"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" strokeWidth={1.75} />
                    <span className="hidden sm:inline">Anterior</span>
                  </Link>
                )}
                {nextFocus && (
                  <Link
                    href={`/materiais/${nextFocus.slug}`}
                    title={`Próximo Foco: ${nextFocus.foco}`}
                    className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 dark:border-zinc-800 px-2 py-1 text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:border-[var(--primary-color)] hover:text-[var(--primary-color)] transition-colors"
                  >
                    <span className="hidden sm:inline">Próximo</span>
                    <ChevronRight className="h-3.5 w-3.5" strokeWidth={1.75} />
                  </Link>
                )}
              </div>
            </div>

            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50 leading-tight break-words">
              {focus.title}
            </h1>

            {focus.guidelineBadge && (
              <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                <ShieldCheck className="h-3.5 w-3.5 shrink-0" strokeWidth={1.8} />
                <span>{focus.guidelineBadge}</span>
              </div>
            )}
          </header>

          {/* Corpo do Material ou Estado em Preparação */}
          {parsedDoc.sections.length > 0 ? (() => {
            const certifiedRecurrence = (detail.recurrenceStats ??
              null) as unknown as FocusExamAnalytics | null;
            const hasEmbeddedRecurrence = parsedDoc.sections.some((sec) =>
              sec.blocks.some(
                (b) =>
                  b.type === 'widget' &&
                  (b.lang === 'exam-stats' ||
                    b.lang === 'hpp-exam-stats' ||
                    b.lang.startsWith('gem-stats-'))
              )
            );
            const hasCuratedInlineQuestions =
              detail.inlineBlocks.some((b) => b.type === 'questions') ||
              parsedDoc.sections.some((sec) =>
                sec.blocks.some((b) => b.type === 'widget' && b.lang === 'inline-questions')
              );

            return (
            <article
              ref={articleRef}
              style={{ fontSize: `${activeFontSizePx}px` }}
              className="space-y-5 rounded-2xl border border-zinc-200/80 dark:border-zinc-800/80 bg-[var(--bg-card,#ffffff)] dark:bg-[#121215] p-5 sm:p-8"
            >
              {!hasEmbeddedRecurrence && certifiedRecurrence && (
                <section id={TOPIC_ZERO_ID} className="scroll-mt-28 pt-2 space-y-3">
                  <h2 className="font-heading text-xl sm:text-[22px] font-bold tracking-tight text-zinc-950 dark:text-zinc-50 leading-snug pb-2 border-b border-zinc-200/70 dark:border-zinc-800/70 flex items-center gap-2.5">
                    <span
                      aria-hidden="true"
                      className="w-1.5 h-6 rounded-full bg-[var(--primary-color)] shrink-0"
                    />
                    <span>0. O que mais cai na residência médica?</span>
                  </h2>
                  <UniversalRecurrenceStatsCard
                    analytics={certifiedRecurrence}
                    focusTitle={focus.foco}
                    onSelectSubfocus={handleSelectSubfocus}
                  />
                </section>
              )}
              {parsedDoc.sections.map((section) => {
                const sectionInlineBlocks = extractSectionInlineBlocks(
                  section,
                  detail.inlineBlocks
                );

                return (
                  <React.Fragment key={`${mode}-${section.id}`}>
                    <MaterialSectionRenderer
                      materialId={effectiveMaterialId}
                      mode={mode}
                      section={section}
                      focusTitle={focus.title}
                      recurrenceStats={certifiedRecurrence}
                      onSelectSubfocus={handleSelectSubfocus}
                    />

                    {/* Blocos compactos inline de Questões/Flashcards fora da camada de tinta */}
                    {sectionInlineBlocks.map((inlineBlock) =>
                      inlineBlock.type === 'questions' ? (
                        <InlineMaterialQuestionBlock
                          key={inlineBlock.id}
                          title={inlineBlock.title}
                          especialidade={focus.especialidade}
                          tema={focus.tema}
                          foco={focus.foco}
                          subfocus={inlineBlock.subfocus}
                          questionIds={inlineBlock.questionIds}
                          limit={inlineBlock.limit ?? inlineBlock.targetCount ?? 3}
                          incidenceTier={inlineBlock.incidenceTier}
                          incidencePct={inlineBlock.incidencePct}
                          defaultExpanded={false}
                          onCreateFlashcard={openFlashcardCreator}
                        />
                      ) : (
                        <InlineMaterialFlashcardBlock
                          key={inlineBlock.id}
                          title={inlineBlock.title}
                          especialidade={focus.especialidade}
                          tema={focus.tema}
                          foco={focus.foco}
                          subfocus={inlineBlock.subfocus}
                          flashcardIds={inlineBlock.flashcardIds}
                          limit={inlineBlock.limit ?? 8}
                          onCreateFlashcard={openFlashcardCreator}
                        />
                      )
                    )}
                  </React.Fragment>
                );
              })}

              {/* Prática Compacta do Foco (sob demanda, fora da camada de tinta) */}
              <div className="space-y-3 pt-2">
                {!hasCuratedInlineQuestions && (
                  <InlineMaterialQuestionBlock
                    especialidade={focus.especialidade}
                    tema={focus.tema}
                    foco={focus.foco}
                    questionIds={
                      detail.linkedQuestionIds.length > 0 ? detail.linkedQuestionIds : undefined
                    }
                    limit={3}
                    defaultExpanded={false}
                    onCreateFlashcard={openFlashcardCreator}
                  />
                )}
                <InlineMaterialFlashcardBlock
                  especialidade={focus.especialidade}
                  tema={focus.tema}
                  foco={focus.foco}
                  limit={8}
                  defaultExpanded={false}
                  onCreateFlashcard={openFlashcardCreator}
                />
              </div>

              {/* Carrossel enxuto de Pontos-Chave (quando existirem no material) */}
              {totalKeyPoints > 0 && (
                <section className="rounded-2xl border border-[var(--accent-border)] bg-[var(--accent-subtle)]/50 p-4 sm:p-5 space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="ds-overline text-[var(--primary-color)]">
                        Pontos-Chave de Prova
                      </p>
                      <p className="text-xs text-zinc-600 dark:text-zinc-400 tabular-nums">
                        {activeKeyPointIdx + 1} de {totalKeyPoints}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        aria-label="Ponto-chave anterior"
                        onClick={() =>
                          setActiveKeyPointIdx((i) => (i - 1 + totalKeyPoints) % totalKeyPoints)
                        }
                        className="flex h-8 w-8 items-center justify-center rounded-xl border border-zinc-200 dark:border-zinc-800 bg-[var(--bg-card,#ffffff)] dark:bg-[#121215] text-zinc-700 dark:text-zinc-200 hover:border-[var(--primary-color)] cursor-pointer"
                      >
                        <ChevronLeft className="h-4 w-4" strokeWidth={1.75} />
                      </button>
                      <button
                        type="button"
                        aria-label="Próximo ponto-chave"
                        onClick={() => setActiveKeyPointIdx((i) => (i + 1) % totalKeyPoints)}
                        className="flex h-8 w-8 items-center justify-center rounded-xl border border-zinc-200 dark:border-zinc-800 bg-[var(--bg-card,#ffffff)] dark:bg-[#121215] text-zinc-700 dark:text-zinc-200 hover:border-[var(--primary-color)] cursor-pointer"
                      >
                        <ChevronRight className="h-4 w-4" strokeWidth={1.75} />
                      </button>
                    </div>
                  </div>
                  <p className="text-sm sm:text-[15px] font-medium text-zinc-900 dark:text-zinc-100 leading-relaxed">
                    {detail.keyPoints[activeKeyPointIdx]}
                  </p>
                </section>
              )}
            </article>
            );
          })() : (
            <div className="space-y-5">
              {detail.recurrenceStats && (
                <section id={TOPIC_ZERO_ID} className="scroll-mt-28 pt-2 space-y-3">
                  <h2 className="font-heading text-xl sm:text-[22px] font-bold tracking-tight text-zinc-950 dark:text-zinc-50 leading-snug pb-2 border-b border-zinc-200/70 dark:border-zinc-800/70 flex items-center gap-2.5">
                    <span
                      aria-hidden="true"
                      className="w-1.5 h-6 rounded-full bg-[var(--primary-color)] shrink-0"
                    />
                    <span>0. O que mais cai na residência médica?</span>
                  </h2>
                  <UniversalRecurrenceStatsCard
                    analytics={detail.recurrenceStats as unknown as FocusExamAnalytics}
                    focusTitle={focus.foco}
                    onSelectSubfocus={handleSelectSubfocus}
                  />
                </section>
              )}
              <MaterialEmptyState
                focus={focus}
                requestedMode={mode}
                onSwitchToAvailable={(nextMode) => setMode(nextMode)}
              />
            </div>
          )}

          {/* Rodapé com Checklist + Resolver Questões + Flashcards + Próximo Foco */}
          <MaterialFooterActions
            focus={focus}
            prevFocus={prevFocus}
            nextFocus={nextFocus}
            isMaterialCompleted={completed}
            isScheduleConfirmed={scheduled}
            onToggleMaterial={() => void handleToggleMaterial()}
            onToggleSchedule={() => void handleToggleSchedule()}
          />
        </div>

        {/* Painel Direito Retrátil: Sumário (H2/H3) + Notas */}
        <MaterialTocSidebar
          isOpen={isTocOpen}
          onClose={handleToggleToc}
          toc={effectiveToc}
          activeHeadingId={activeHeadingId}
          readProgressPct={readProgressPct}
          onSelectHeading={scrollToHeading}
          prevFocus={prevFocus}
          nextFocus={nextFocus}
          notes={sidebarNotes}
          onSelectNote={(noteItem) => focusHighlightInDom(noteItem.id, noteItem.sectionId)}
          desktopTopOffset={tocTopOffset}
        />
      </div>

      {/* Menu Flutuante de Seleção (Grifar, Comentar, Criar Flashcard) */}
      {activeSelection && (
        <StudySelectionFloatingMenu
          selectedText={activeSelection.text}
          sentenceContext={activeSelection.sentenceContext}
          anchorRect={activeSelection.anchorRect}
          onHighlight={(color, style, note) => {
            addHighlightFromSelection(color, style, note);
            showToast(note ? 'Marcação e comentário salvos.' : 'Trecho marcado.');
          }}
          onCreateFlashcardAuto={(text, context) => {
            openFlashcardCreator({
              front: `Sobre ${focus.foco}: qual o conceito-chave relacionado a "${text}"?`,
              back: context || text,
              comment: `Extraído de ${focus.title} (${mode === 'book' ? 'Livro' : 'Resumo'})`
            });
          }}
          onOpenFlashcardDrawer={(text, context) => {
            openFlashcardCreator({
              front: text,
              back: context && context !== text ? context : '',
              comment: `Extraído de ${focus.title} (${mode === 'book' ? 'Livro' : 'Resumo'})`
            });
          }}
          onClose={clearSelection}
        />
      )}

      {/* Popover de Edição de Marcação / Comentário */}
      {activeEditing && (
        <HighlightDetailPopover
          highlight={activeEditing.highlight}
          anchorRect={activeEditing.anchorRect}
          onUpdate={(id, updates) => {
            updateHighlight(id, updates);
            if (updates.note !== undefined) {
              showToast('Comentário atualizado.');
            }
          }}
          onRemove={(id) => {
            removeHighlight(id);
            showToast('Marcação removida.');
          }}
          onClose={clearEditing}
          onCreateFlashcard={(hl) => {
            openFlashcardCreator({
              front: hl.textQuote,
              back: hl.note || '',
              comment: `Destaque de ${focus.title} (${mode === 'book' ? 'Livro' : 'Resumo'})`
            });
          }}
        />
      )}

      {/* Drawer de Criação de Flashcard durante a leitura */}
      {flashcardDraft.isOpen && (
        <AddFlashcardDrawer
          isOpen={flashcardDraft.isOpen}
          onClose={() => setFlashcardDraft({ isOpen: false })}
          onCardSaved={(_card, deckName) => {
            setFlashcardDraft({ isOpen: false });
            showToast(
              deckName
                ? `Flashcard salvo no baralho "${deckName}".`
                : 'Flashcard criado com sucesso.'
            );
          }}
          initialSpecialty={focus.especialidade}
          initialTema={focus.tema}
          initialFoco={focus.foco}
          initialFront={flashcardDraft.front}
          initialBack={flashcardDraft.back}
          initialComment={flashcardDraft.comment}
        />
      )}

      {/* Toast discreto */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-[calc(5.25rem+env(safe-area-inset-bottom))] md:bottom-6 left-1/2 -translate-x-1/2 z-40 inline-flex items-center gap-2 rounded-2xl border border-zinc-800 bg-zinc-950/95 px-4 py-2.5 text-xs sm:text-sm font-medium text-zinc-100 shadow-lg backdrop-blur-md max-w-[calc(100vw-24px)]"
        >
          <CalendarCheck2 className="h-4 w-4 shrink-0 text-emerald-400" strokeWidth={1.9} />
          <span className="truncate">{toastMessage}</span>
        </div>
      )}
    </div>
  );
};
