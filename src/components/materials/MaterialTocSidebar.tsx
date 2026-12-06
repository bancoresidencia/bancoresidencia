'use client';

import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import {
  ChevronLeft,
  ChevronRight,
  ListTree,
  StickyNote,
  X
} from 'lucide-react';
import { Drawer } from '@/components/ui';
import { cn } from '@/components/ui/cn';
import type { MaterialFocusNeighbor } from '@/types/materials';
import type { MaterialTocEntry } from '@/utils/materialMarkdownParser';

export interface MaterialSidebarNoteItem {
  id: string;
  quote: string;
  note?: string;
  color: string;
  sectionId?: string | null;
}

interface MaterialTocSidebarProps {
  isOpen: boolean;
  onClose: () => void;
  toc: MaterialTocEntry[];
  activeHeadingId: string | null;
  readProgressPct: number;
  onSelectHeading: (id: string) => void;
  prevFocus: MaterialFocusNeighbor | null;
  nextFocus: MaterialFocusNeighbor | null;
  notes?: MaterialSidebarNoteItem[];
  onSelectNote?: (note: MaterialSidebarNoteItem) => void;
  desktopTopOffset?: number;
}

export const MaterialTocSidebar: React.FC<MaterialTocSidebarProps> = ({
  isOpen,
  onClose,
  toc,
  activeHeadingId,
  readProgressPct,
  onSelectHeading,
  prevFocus,
  nextFocus,
  notes = [],
  onSelectNote,
  desktopTopOffset = 148
}) => {
  const [activeTab, setActiveTab] = useState<'toc' | 'notes'>('toc');
  const [isMobileViewport, setIsMobileViewport] = useState<boolean>(false);
  const [isMounted, setIsMounted] = useState<boolean>(false);
  const tocContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  useEffect(() => {
    if (!isOpen || activeTab !== 'toc' || !activeHeadingId || !tocContainerRef.current) return;
    const container = tocContainerRef.current;
    const activeBtn = container.querySelector<HTMLElement>(
      `[data-toc-id="${CSS.escape(activeHeadingId)}"]`
    );
    if (!activeBtn) return;
    const cRect = container.getBoundingClientRect();
    const bRect = activeBtn.getBoundingClientRect();
    if (bRect.top < cRect.top || bRect.bottom > cRect.bottom) {
      container.scrollTop += bRect.top - cRect.top - container.clientHeight / 3;
    }
  }, [activeHeadingId, isOpen, activeTab]);

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 1023px)');
    const sync = () => setIsMobileViewport(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  const sidebarBody = (isMobile: boolean) => (
    <div className="flex flex-col h-full min-h-0">
      {/* Progresso de leitura */}
      <div className="space-y-1.5 pb-3 border-b border-zinc-200/80 dark:border-zinc-800/80">
        <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
          <span>Progresso da leitura</span>
          <span className="font-semibold text-zinc-800 dark:text-zinc-200 tabular-nums">
            {readProgressPct}%
          </span>
        </div>
        <div className="h-1.5 w-full rounded-full bg-zinc-200/80 dark:bg-zinc-800 overflow-hidden">
          <div
            className="h-full rounded-full bg-[var(--primary-color)] transition-all duration-200"
            style={{ width: `${readProgressPct}%` }}
          />
        </div>
      </div>

      {/* Abas Sumário | Notas */}
      <div className="grid grid-cols-2 gap-1 rounded-xl bg-zinc-100/90 dark:bg-zinc-900 p-1 my-3">
        <button
          type="button"
          onClick={() => setActiveTab('toc')}
          className={cn(
            'inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium transition-colors cursor-pointer',
            activeTab === 'toc'
              ? 'bg-[var(--bg-card,#ffffff)] dark:bg-[#18181b] text-zinc-900 dark:text-zinc-100 shadow-xs'
              : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
          )}
        >
          <ListTree className="h-3.5 w-3.5" strokeWidth={1.8} />
          <span>Sumário</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('notes')}
          className={cn(
            'inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium transition-colors cursor-pointer',
            activeTab === 'notes'
              ? 'bg-[var(--bg-card,#ffffff)] dark:bg-[#18181b] text-zinc-900 dark:text-zinc-100 shadow-xs'
              : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
          )}
        >
          <StickyNote className="h-3.5 w-3.5" strokeWidth={1.8} />
          <span>Notas</span>
          {notes.length > 0 && (
            <span className="tabular-nums text-[11px] opacity-80">({notes.length})</span>
          )}
        </button>
      </div>

      {/* Conteúdo rolável */}
      <div ref={tocContainerRef} className="flex-1 overflow-y-auto pr-1 space-y-1">
        {activeTab === 'toc' ? (
          toc.length === 0 ? (
            <p className="py-6 text-center text-xs text-zinc-500 dark:text-zinc-400">
              Este foco ainda não possui tópicos indexados.
            </p>
          ) : (
            <nav aria-label="Sumário do material" className="space-y-1">
              {toc.map((entry) => {
                const isMainActive = activeHeadingId === entry.id;
                return (
                  <div key={entry.id} className="space-y-0.5">
                    <button
                      type="button"
                      data-toc-id={entry.id}
                      onClick={() => {
                        onSelectHeading(entry.id);
                        if (isMobile) onClose();
                      }}
                      className={cn(
                        'w-full text-left rounded-lg px-2.5 py-1.5 text-xs sm:text-[13px] leading-snug transition-colors cursor-pointer border-l-2',
                        isMainActive
                          ? 'border-[var(--primary-color)] bg-[var(--accent-subtle)] text-[var(--primary-color)] font-semibold'
                          : 'border-transparent text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800/70'
                      )}
                    >
                      {entry.title}
                    </button>

                    {entry.subtopics.length > 0 && (
                      <div className="pl-3 space-y-0.5">
                        {entry.subtopics.map((sub) => {
                          const isSubActive = activeHeadingId === sub.id;
                          return (
                            <button
                              key={sub.id}
                              type="button"
                              data-toc-id={sub.id}
                              onClick={() => {
                                onSelectHeading(sub.id);
                                if (isMobile) onClose();
                              }}
                              className={cn(
                                'w-full text-left rounded-lg px-2.5 py-1 text-xs leading-snug transition-colors cursor-pointer border-l',
                                isSubActive
                                  ? 'border-[var(--primary-color)] text-[var(--primary-color)] font-medium bg-[var(--accent-subtle)]/60'
                                  : 'border-zinc-200 dark:border-zinc-800 text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                              )}
                            >
                              {sub.title}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </nav>
          )
        ) : notes.length === 0 ? (
          <p className="py-6 text-center text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
            Selecione qualquer trecho do texto para destacar ou adicionar um comentário vinculado à sua conta.
          </p>
        ) : (
          <div className="space-y-2">
            {notes.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectNote?.(item);
                  if (isMobile) onClose();
                }}
                className="w-full text-left rounded-xl border border-zinc-200 dark:border-zinc-800 bg-[var(--bg-card,#ffffff)] dark:bg-[#121215] p-2.5 space-y-1 hover:border-[var(--primary-color)] transition-colors cursor-pointer"
              >
                <p className="text-xs text-zinc-700 dark:text-zinc-300 line-clamp-2 italic">
                  &ldquo;{item.quote}&rdquo;
                </p>
                {item.note && (
                  <p className="text-xs font-medium text-zinc-900 dark:text-zinc-100 line-clamp-3">
                    {item.note}
                  </p>
                )}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Navegação sequencial discreta na base do sumário */}
      <div className="pt-3 mt-3 border-t border-zinc-200/80 dark:border-zinc-800/80 grid grid-cols-2 gap-2">
        {prevFocus ? (
          <Link
            href={`/materiais/${prevFocus.slug}`}
            onClick={() => {
              if (isMobile) onClose();
            }}
            title={`Foco Anterior: ${prevFocus.foco}`}
            className="inline-flex items-center justify-center gap-1 rounded-xl border border-zinc-200 dark:border-zinc-800 px-2.5 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:border-[var(--primary-color)] hover:text-[var(--primary-color)] transition-colors"
          >
            <ChevronLeft className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
            <span className="truncate">Anterior</span>
          </Link>
        ) : (
          <span />
        )}

        {nextFocus ? (
          <Link
            href={`/materiais/${nextFocus.slug}`}
            onClick={() => {
              if (isMobile) onClose();
            }}
            title={`Próximo Foco: ${nextFocus.foco}`}
            className="inline-flex items-center justify-center gap-1 rounded-xl border border-[var(--accent-border)] bg-[var(--accent-subtle)] px-2.5 py-2 text-xs font-medium text-[var(--primary-color)] hover:opacity-90 transition-opacity"
          >
            <span className="truncate">Próximo</span>
            <ChevronRight className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
          </Link>
        ) : (
          <span />
        )}
      </div>
    </div>
  );

  const desktopAside =
    isOpen && !isMobileViewport ? (
      <aside
        aria-label="Painel lateral de sumário"
        style={{ top: `${desktopTopOffset}px` }}
        className="hidden lg:flex flex-col fixed right-5 bottom-5 w-[292px] xl:w-[308px] z-30 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-[var(--bg-card,#ffffff)]/95 dark:bg-[#121215]/95 backdrop-blur-md shadow-lg p-4 transition-opacity duration-150"
      >
        <div className="flex items-center justify-between pb-2.5 mb-2.5 border-b border-zinc-200/80 dark:border-zinc-800/80">
          <span className="ds-overline text-zinc-500 dark:text-zinc-400">Navegação</span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Ocultar sumário"
            className="rounded-lg p-1 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
          >
            <X className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </div>
        {sidebarBody(false)}
      </aside>
    ) : null;

  return (
    <>
      {/* Desktop (>= 1024px): Portal direto no body para blindar position:fixed contra ancestrais com transform */}
      {isMounted && desktopAside ? createPortal(desktopAside, document.body) : null}

      {/* Mobile / Tablet (< 1024px): Drawer montado somente em viewport < 1024px para nunca travar scroll no desktop */}
      {isMobileViewport && (
        <Drawer
          isOpen={isOpen}
          onClose={onClose}
          title="Sumário"
          side="right"
          widthClassName="max-w-xs"
        >
          {sidebarBody(true)}
        </Drawer>
      )}
    </>
  );
};
