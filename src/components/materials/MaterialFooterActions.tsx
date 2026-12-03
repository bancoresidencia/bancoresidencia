'use client';

import React from 'react';
import Link from 'next/link';
import {
  Brain,
  ChevronLeft,
  ChevronRight,
  FileQuestion
} from 'lucide-react';
import { MaterialChecklistControl } from './MaterialChecklistControl';
import type { MaterialCatalogFocus, MaterialFocusNeighbor } from '@/types/materials';

interface MaterialFooterActionsProps {
  focus: MaterialCatalogFocus;
  prevFocus: MaterialFocusNeighbor | null;
  nextFocus: MaterialFocusNeighbor | null;
  isMaterialCompleted: boolean;
  isScheduleConfirmed: boolean;
  onToggleMaterial: () => void;
  onToggleSchedule: () => void;
}

export const MaterialFooterActions: React.FC<MaterialFooterActionsProps> = ({
  focus,
  prevFocus,
  nextFocus,
  isMaterialCompleted,
  isScheduleConfirmed,
  onToggleMaterial,
  onToggleSchedule
}) => {
  const questionsParams = new URLSearchParams({
    especialidade: focus.especialidade,
    tema: focus.tema,
    foco: focus.foco,
    mode: 'filtros'
  });

  const flashcardsParams = new URLSearchParams({
    especialidade: focus.especialidade,
    tema: focus.tema,
    foco: focus.foco
  });

  return (
    <footer className="mt-8 space-y-4">
      {/* Checklist de Conclusão + Confirmação no Cronograma */}
      <section className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-[var(--bg-card,#ffffff)] dark:bg-[#121215] p-4 sm:p-5 space-y-3">
        <div className="space-y-0.5">
          <p className="ds-overline text-zinc-500 dark:text-zinc-400">Progresso do Foco</p>
          <p className="text-sm text-zinc-700 dark:text-zinc-300">
            Marque este material como visto e, se desejar, confirme também no checklist do seu Cronograma.
          </p>
        </div>

        <MaterialChecklistControl
          isMaterialCompleted={isMaterialCompleted}
          isScheduleConfirmed={isScheduleConfirmed}
          onToggleMaterial={onToggleMaterial}
          onToggleSchedule={onToggleSchedule}
        />
      </section>

      {/* 3 CTAs principais ao final do material */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <Link
          href={`/questoes?${questionsParams.toString()}`}
          className="inline-flex items-center justify-center gap-2 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-[var(--bg-card,#ffffff)] dark:bg-[#121215] px-4 py-3 text-sm font-semibold text-zinc-900 dark:text-zinc-100 hover:border-[var(--primary-color)] hover:text-[var(--primary-color)] transition-colors"
        >
          <FileQuestion className="h-4 w-4 shrink-0" strokeWidth={1.8} />
          <span>Resolver Questões</span>
        </Link>

        <Link
          href={`/flashcards?${flashcardsParams.toString()}`}
          className="inline-flex items-center justify-center gap-2 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-[var(--bg-card,#ffffff)] dark:bg-[#121215] px-4 py-3 text-sm font-semibold text-zinc-900 dark:text-zinc-100 hover:border-[var(--primary-color)] hover:text-[var(--primary-color)] transition-colors"
        >
          <Brain className="h-4 w-4 shrink-0" strokeWidth={1.8} />
          <span>Flashcards</span>
        </Link>

        {nextFocus ? (
          <Link
            href={`/materiais/${nextFocus.slug}`}
            className="inline-flex items-center justify-center gap-2 rounded-2xl bg-[var(--primary-color)] px-4 py-3 text-sm font-semibold text-[var(--primary-contrast,#ffffff)] hover:opacity-95 transition-opacity"
          >
            <span>Próximo Foco</span>
            <ChevronRight className="h-4 w-4 shrink-0" strokeWidth={2} />
          </Link>
        ) : (
          <Link
            href="/materiais"
            className="inline-flex items-center justify-center gap-2 rounded-2xl bg-[var(--primary-color)] px-4 py-3 text-sm font-semibold text-[var(--primary-contrast,#ffffff)] hover:opacity-95 transition-opacity"
          >
            <span>Voltar aos Materiais</span>
          </Link>
        )}
      </div>

      {/* Navegação sequencial detalhada (Foco Anterior ↔ Próximo Foco) */}
      {(prevFocus || nextFocus) && (
        <nav
          aria-label="Ordem sequencial de focos"
          className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 pt-2"
        >
          {prevFocus ? (
            <Link
              href={`/materiais/${prevFocus.slug}`}
              className="flex items-center gap-2 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 px-3.5 py-2.5 text-left hover:border-zinc-300 dark:hover:border-zinc-700 transition-colors min-w-0 sm:max-w-[48%]"
            >
              <ChevronLeft className="h-4 w-4 shrink-0 text-zinc-400" strokeWidth={1.75} />
              <div className="min-w-0">
                <span className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                  Foco Anterior
                </span>
                <span className="block text-xs sm:text-sm font-medium text-zinc-800 dark:text-zinc-200 truncate">
                  {prevFocus.foco}
                </span>
              </div>
            </Link>
          ) : (
            <span />
          )}

          {nextFocus && (
            <Link
              href={`/materiais/${nextFocus.slug}`}
              className="flex items-center justify-end gap-2 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 px-3.5 py-2.5 text-right hover:border-zinc-300 dark:hover:border-zinc-700 transition-colors min-w-0 sm:max-w-[48%]"
            >
              <div className="min-w-0">
                <span className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                  Próximo Foco
                </span>
                <span className="block text-xs sm:text-sm font-medium text-zinc-800 dark:text-zinc-200 truncate">
                  {nextFocus.foco}
                </span>
              </div>
              <ChevronRight className="h-4 w-4 shrink-0 text-zinc-400" strokeWidth={1.75} />
            </Link>
          )}
        </nav>
      )}
    </footer>
  );
};
