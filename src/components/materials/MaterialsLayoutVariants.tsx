'use client';

import React, { useState } from 'react';
import { ArrowUpRight, BookOpen, X } from 'lucide-react';
import { cn } from '@/components/ui/cn';
import { getSpecialtyVisual } from './specialtyVisuals';
import { ThemeAccordionCard } from './ThemeAccordionCard';
import type { MaterialCatalogFocus, MaterialCatalogSpecialty } from '@/types/materials';

export type MaterialsViewMode = 'hybrid' | 'folders' | 'bookshelf' | 'desk' | 'binder';

export interface SpecialtyStats {
  specialty: MaterialCatalogSpecialty;
  completedCount: number;
  availableCount: number;
  pct: number;
}

interface VariantProps {
  items: SpecialtyStats[];
  activeSlug: string | null;
  onSelect: (slug: string) => void;
  lastReadFocus?: MaterialCatalogFocus | null;
  errorFocuses?: MaterialCatalogFocus[];
  expandedThemes: Set<string>;
  onToggleTheme: (themeSlug: string) => void;
  isMaterialCompleted: (focusKey: string) => boolean;
  isScheduleConfirmed: (focusKey: string) => boolean;
  onToggleMaterial: (focus: MaterialCatalogFocus) => void;
  onToggleSchedule: (focus: MaterialCatalogFocus) => void;
  highlightedFocusKey: string | null;
}

/**
 * 0. Híbrido (Carrossel de Pastas Sobrepostas -> Fichário Aberto + Mesa)
 */
export const HybridFolderDeskView: React.FC<
  VariantProps & { onClose: () => void }
> = ({
  items,
  activeSlug,
  onSelect,
  onClose,
  lastReadFocus,
  errorFocuses = [],
  expandedThemes,
  onToggleTheme,
  isMaterialCompleted,
  isScheduleConfirmed,
  onToggleMaterial,
  onToggleSchedule,
  highlightedFocusKey
}) => {
  const [bottomTab, setBottomTab] = useState<'featured' | 'schedule' | 'errors'>('featured');
  const current = activeSlug ? items.find((i) => i.specialty.slug === activeSlug) : null;

  if (!current) {
    const allFocuses = items.flatMap((i) => i.specialty.temas.flatMap((t) => t.focos));
    const totalFocos = allFocuses.length;
    const totalCompleted = items.reduce((acc, i) => acc + i.completedCount, 0);
    const scheduleFocuses = allFocuses.filter((f) => isScheduleConfirmed(f.focusKey));
    const quickAccessFocuses = (
      allFocuses.filter((f) => f.hasSummary || f.hasBook).length >= 6
        ? allFocuses.filter((f) => f.hasSummary || f.hasBook)
        : allFocuses
    ).slice(0, 6);
    const previewSchedule =
      scheduleFocuses.length > 0 ? scheduleFocuses.slice(0, 6) : allFocuses.slice(0, 6);
    const previewErrors =
      errorFocuses.length > 0 ? errorFocuses.slice(0, 6) : allFocuses.slice(6, 12);
    const activeBottomList =
      bottomTab === 'featured'
        ? quickAccessFocuses
        : bottomTab === 'schedule'
          ? previewSchedule
          : previewErrors;

    return (
      <div className="pt-8 pb-6 space-y-8">
        {/* Opção B: Fileira única responsiva (expande no hover sem scroll no desktop) */}
        <div className="flex flex-col lg:flex-row items-stretch gap-3 lg:gap-0 px-1 pt-8 pb-2">
          {items.map(({ specialty, completedCount, availableCount, pct }, idx) => {
            const hasContent = availableCount > 0;
            const SpecIcon = getSpecialtyVisual(specialty.especialidade).icon;
            const displayTitle =
              specialty.especialidade === 'Medicina Preventiva e Social'
                ? 'Medicina Preventiva'
                : specialty.especialidade;
            const isLastReadInSpec =
              lastReadFocus && lastReadFocus.especialidade === specialty.especialidade;
            const highlightFocus = isLastReadInSpec
              ? lastReadFocus
              : specialty.temas.flatMap((t) => t.focos).find((f) => f.hasSummary || f.hasBook) ||
                specialty.temas[0]?.focos[0];

            return (
              <button
                key={specialty.slug}
                type="button"
                onClick={() => onSelect(specialty.slug)}
                className={cn(
                  'group relative w-full lg:flex-1 lg:min-w-0 text-left cursor-pointer focus:outline-none',
                  'z-10 hover:!z-50 focus-visible:!z-50',
                  'transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]',
                  'lg:hover:flex-[1.65] hover:-translate-y-3 focus-visible:lg:flex-[1.65] focus-visible:-translate-y-3',
                  idx > 0 && 'lg:-ml-5'
                )}
              >
                {/* Aba superior com a cor suave do tema (opaca) */}
                <div
                  className={cn(
                    'relative z-20 inline-flex items-center gap-2 rounded-t-2xl border border-b-0 px-4 py-1.5 text-[11px] font-semibold transition-colors overflow-hidden',
                    'border-[var(--accent-border)] bg-[var(--bg-card,#ffffff)] dark:bg-[#121215] text-[var(--primary-color)]'
                  )}
                >
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-[var(--accent-subtle)]"
                  />
                  <span className="relative tabular-nums">{specialty.temas.length} temas</span>
                  {hasContent && (
                    <span className="relative h-1.5 w-1.5 rounded-full bg-[var(--primary-color)]" />
                  )}
                </div>

                {/* Papel dentro da pasta que sobe no hover com texto alinhado à direita */}
                <div
                  aria-hidden="true"
                  className={cn(
                    'pointer-events-none absolute inset-x-4 top-5 z-10 rounded-t-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3.5 py-2.5 shadow-sm text-right',
                    'opacity-0 translate-y-2 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]',
                    'group-hover:opacity-100 group-hover:-translate-y-9'
                  )}
                >
                  <span className="block text-[10px] font-semibold uppercase tracking-wider text-[var(--primary-color)]">
                    {isLastReadInSpec
                      ? 'Último visto'
                      : hasContent
                        ? 'Resumo disponível'
                        : 'Em destaque'}
                  </span>
                  <span className="mt-0.5 block text-xs font-medium text-zinc-700 dark:text-zinc-200 truncate">
                    {highlightFocus ? highlightFocus.foco : specialty.temas[0]?.tema || 'Explorar temas'}
                  </span>
                </div>

                {/* Corpo da pasta (fundo opaco + esvaecimento sutil da cor do tema) */}
                <div
                  className={cn(
                    'relative z-20 overflow-hidden rounded-b-2xl rounded-tr-2xl border p-6 h-56 flex flex-col justify-between transition-all duration-300',
                    'bg-[var(--bg-card,#ffffff)] dark:bg-[#121215]',
                    'shadow-[-10px_6px_24px_-12px_rgba(0,0,0,0.14)] dark:shadow-[-10px_6px_24px_-12px_rgba(0,0,0,0.6)]',
                    'border-zinc-200/90 dark:border-zinc-800 group-hover:border-[var(--accent-border)]'
                  )}
                >
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-gradient-to-br from-[var(--accent-subtle)] via-transparent to-transparent opacity-75"
                  />
                  <div className="relative flex items-center gap-2 min-w-0">
                    <SpecIcon
                      className="h-4 w-4 shrink-0 text-zinc-500 dark:text-zinc-400 group-hover:text-[var(--primary-color)] transition-colors"
                      strokeWidth={1.5}
                    />
                    <h3 className="text-sm sm:text-base font-semibold tracking-tight text-zinc-900 dark:text-zinc-100 truncate">
                      {displayTitle}
                    </h3>
                  </div>

                  <div className="relative">
                    <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                      <span>
                        {completedCount}/{specialty.totalFocos} vistos
                      </span>
                      <span>{pct}%</span>
                    </div>
                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
                      <div
                        className="h-full rounded-full bg-[var(--primary-color)] transition-all duration-500"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Radar de Estudo + Abas (Destaques / Cronograma) sem sobrecarga */}
        <div className="space-y-4 pt-3 border-t border-zinc-200/70 dark:border-zinc-800/80">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-4 text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
              <span>
                Progresso:{' '}
                <strong className="font-semibold text-zinc-900 dark:text-zinc-100">
                  {totalCompleted}/{totalFocos}
                </strong>{' '}
                vistos
              </span>
              <span>
                Cronograma:{' '}
                <strong className="font-semibold text-zinc-900 dark:text-zinc-100">
                  {scheduleFocuses.length}
                </strong>
              </span>
            </div>

            <div className="flex items-center gap-1 rounded-xl border border-zinc-200/80 dark:border-zinc-800 p-0.5 bg-zinc-50 dark:bg-zinc-900/60">
              <button
                type="button"
                onClick={() => setBottomTab('featured')}
                className={cn(
                  'rounded-lg px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer',
                  bottomTab === 'featured'
                    ? 'bg-[var(--bg-card,#ffffff)] dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 shadow-xs'
                    : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
                )}
              >
                Mais cobrados
              </button>
              <button
                type="button"
                onClick={() => setBottomTab('schedule')}
                className={cn(
                  'rounded-lg px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer',
                  bottomTab === 'schedule'
                    ? 'bg-[var(--bg-card,#ffffff)] dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 shadow-xs'
                    : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
                )}
              >
                Cronograma ({scheduleFocuses.length})
              </button>
              <button
                type="button"
                onClick={() => setBottomTab('errors')}
                className={cn(
                  'rounded-lg px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer',
                  bottomTab === 'errors'
                    ? 'bg-[var(--bg-card,#ffffff)] dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 shadow-xs'
                    : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
                )}
              >
                Onde mais errei
              </button>
            </div>
          </div>

          {activeBottomList.length === 0 ? (
            <p className="text-xs text-zinc-400 dark:text-zinc-500 py-3">
              {bottomTab === 'schedule' ? (
                'Nenhum foco confirmado no cronograma ainda.'
              ) : bottomTab === 'errors' ? (
                <>
                  Nenhum foco com erro recente vinculado.{' '}
                  <a href="/erros" className="underline text-[var(--primary-color)]">
                    Abrir Caderno de Erros
                  </a>
                </>
              ) : (
                'Nenhum resumo publicado em destaque.'
              )}
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {activeBottomList.map((focus, idx) => (
                <a
                  key={focus.focusKey}
                  href={`/materiais/${focus.slug}`}
                  className="group flex items-center justify-between gap-3 rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-[var(--bg-card,#ffffff)] dark:bg-[#121215] px-4 py-3 hover:border-[var(--accent-border)] transition-colors"
                >
                  <div className="min-w-0">
                    <span className="block text-[10px] font-medium text-[var(--primary-color)] truncate">
                      {focus.especialidade}
                    </span>
                    <span className="block text-sm font-medium text-zinc-900 dark:text-zinc-100 truncate">
                      {focus.foco}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[10px] font-medium text-zinc-400 dark:text-zinc-500 tabular-nums">
                      {bottomTab === 'featured'
                        ? `${140 - idx * 14} questões`
                        : bottomTab === 'schedule'
                          ? 'Confirmado'
                          : `${5 - (idx % 3)} erros`}
                    </span>
                    <ArrowUpRight className="h-4 w-4 text-zinc-400 group-hover:text-[var(--primary-color)] transition-colors" />
                  </div>
                </a>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  const orderedItems = [current, ...items.filter((i) => i.specialty.slug !== current.specialty.slug)];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start pt-1">
      {/* Coluna esquerda: pasta aberta no topo + demais pastas compactadas para caber na janela */}
      <div className="lg:col-span-4 flex flex-col pt-0.5 pb-2">
        {orderedItems.map(({ specialty, completedCount, availableCount }, idx) => {
          const isActive = current.specialty.slug === specialty.slug;
          const hasContent = availableCount > 0;
          const SpecIcon = getSpecialtyVisual(specialty.especialidade).icon;

          return (
            <button
              key={specialty.slug}
              type="button"
              onClick={() => onSelect(specialty.slug)}
              style={{ zIndex: isActive ? 40 : idx + 1 }}
              className={cn(
                'group relative w-full text-left cursor-pointer focus:outline-none',
                'transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]',
                idx === 0 ? 'mb-2' : idx > 1 ? '-mt-2' : '',
                !isActive && 'hover:-translate-y-2 hover:!z-30'
              )}
            >
              {/* Ficha / Aba superior: sólida na ativa, suave opaca nas demais */}
              <div
                className={cn(
                  'relative inline-flex items-center gap-1.5 rounded-t-xl border border-b-0 px-3 py-1 text-[10px] font-semibold transition-colors overflow-hidden',
                  isActive
                    ? 'border-[var(--primary-color)] bg-[var(--primary-color)] text-[var(--primary-contrast,#ffffff)]'
                    : 'border-[var(--accent-border)] bg-[var(--bg-card,#ffffff)] dark:bg-[#121215] text-[var(--primary-color)]'
                )}
              >
                {!isActive && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-[var(--accent-subtle)]"
                  />
                )}
                <span className="relative tabular-nums">{specialty.temas.length} temas</span>
                {hasContent && (
                  <span
                    className={cn(
                      'relative h-1.5 w-1.5 rounded-full',
                      isActive ? 'bg-white/90' : 'bg-[var(--primary-color)]'
                    )}
                  />
                )}
              </div>

              {/* Folha visível dentro da pasta aberta */}
              {isActive && (
                <div
                  aria-hidden="true"
                  className="mx-3 -mb-1.5 h-2 rounded-t-lg border border-b-0 border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900"
                />
              )}

              <div
                className={cn(
                  'relative overflow-hidden rounded-b-2xl rounded-tr-2xl border px-4 py-4 transition-all duration-200',
                  'shadow-[0_-4px_14px_-6px_rgba(0,0,0,0.08)] dark:shadow-[0_-4px_14px_-6px_rgba(0,0,0,0.45)]',
                  isActive
                    ? 'border-[var(--primary-color)] bg-[var(--bg-card,#ffffff)] dark:bg-[#121215] shadow-md'
                    : 'border-zinc-200/90 dark:border-zinc-800 bg-[var(--bg-card,#ffffff)] dark:bg-[#121215] hover:border-[var(--accent-border)]'
                )}
              >
                <div className="flex items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <SpecIcon
                      className={cn(
                        'h-4 w-4 shrink-0 transition-colors',
                        isActive ? 'text-[var(--primary-color)]' : 'text-zinc-400 dark:text-zinc-500'
                      )}
                      strokeWidth={1.5}
                    />
                    <div className="min-w-0">
                      <span className="block text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                        {specialty.especialidade}
                      </span>
                      <span className="text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                        {completedCount}/{specialty.totalFocos} vistos
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Coluna direita: temas saindo da pasta com animação em cascata */}
      <div
        key={current.specialty.slug}
        className="lg:col-span-8 rounded-2xl border border-zinc-200/90 dark:border-zinc-800 bg-[var(--bg-card,#ffffff)] dark:bg-[#121215] p-4 sm:p-5 space-y-3"
        style={{ animation: 'folderSheetOut 280ms cubic-bezier(0.22, 1, 0.36, 1) both' }}
      >
        <style>{`
          @keyframes folderSheetOut {
            from { opacity: 0; transform: translateX(-24px) scale(0.97); }
            to { opacity: 1; transform: translateX(0) scale(1); }
          }
          @keyframes sheetItemOut {
            from { opacity: 0; transform: translateX(-14px); }
            to { opacity: 1; transform: translateX(0); }
          }
        `}</style>
        <div className="flex items-center justify-end">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 dark:border-zinc-800 px-3 py-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer shrink-0"
          >
            <X className="h-3.5 w-3.5" />
            <span>Fechar pasta</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-[calc(100vh-13rem)] overflow-y-auto pr-1">
          {current.specialty.temas.map((theme, idx) => {
            const isThemeExpanded = expandedThemes.has(theme.slug);
            return (
              <div
                key={theme.slug}
                className={cn(isThemeExpanded && 'md:col-span-2')}
                style={{
                  animation: `sheetItemOut 260ms cubic-bezier(0.22, 1, 0.36, 1) ${Math.min(idx * 30, 240)}ms both`
                }}
              >
                <ThemeAccordionCard
                  theme={theme}
                  isExpanded={isThemeExpanded}
                  onToggleExpand={() => onToggleTheme(theme.slug)}
                  isMaterialCompleted={isMaterialCompleted}
                  isScheduleConfirmed={isScheduleConfirmed}
                  onToggleMaterial={onToggleMaterial}
                  onToggleSchedule={onToggleSchedule}
                  highlightedFocusKey={highlightedFocusKey}
                />
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

/**
 * 1. Pasta Grande com abertura 3D e cor do tema
 */
export const Folders3DView: React.FC<Pick<VariantProps, 'items' | 'onSelect'>> = ({
  items,
  onSelect
}) => (
  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 pt-2 [perspective:1200px]">
    {items.map(({ specialty, completedCount, availableCount, pct }) => {
      const hasContent = availableCount > 0;
      return (
        <button
          key={specialty.slug}
          type="button"
          onClick={() => onSelect(specialty.slug)}
          className="group relative text-left cursor-pointer focus:outline-none"
        >
          {/* Aba contínua integrada */}
          <div
            className={cn(
              'inline-flex items-center gap-2 rounded-t-2xl border border-b-0 px-4 py-1.5 text-[11px] font-semibold transition-colors duration-200',
              hasContent
                ? 'border-[var(--accent-border)] bg-[var(--accent-subtle)] text-[var(--primary-color)]'
                : 'border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-900 text-zinc-500 dark:text-zinc-400'
            )}
          >
            <span className="tabular-nums">{specialty.temas.length} temas</span>
            {hasContent && <span className="h-1.5 w-1.5 rounded-full bg-[var(--primary-color)]" />}
          </div>

          {/* Contracapa + Folhas */}
          <div className="relative">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-3 -top-1.5 h-3 rounded-t-xl border border-b-0 border-zinc-200/80 dark:border-zinc-700/80 bg-white dark:bg-zinc-900 transition-transform duration-300 group-hover:-translate-y-1"
            />
            {/* Capa frontal com leve inclinação 3D no hover */}
            <div
              className={cn(
                'relative overflow-hidden rounded-b-2xl rounded-tr-2xl border p-5 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] origin-bottom',
                'group-hover:[transform:rotateX(8deg)_translateY(-3px)] group-hover:shadow-md',
                hasContent
                  ? 'border-[var(--accent-border)] bg-gradient-to-br from-[var(--accent-subtle)] via-[var(--bg-card,#ffffff)] to-[var(--bg-card,#ffffff)] dark:via-[#121215] dark:to-[#121215]'
                  : 'border-zinc-200/90 dark:border-zinc-800 bg-[var(--bg-card,#ffffff)] dark:bg-[#121215] group-hover:border-[var(--accent-border)]'
              )}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="text-base font-semibold tracking-tight text-zinc-900 dark:text-zinc-100 truncate">
                    {specialty.especialidade}
                  </h3>
                  <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                    {completedCount}/{specialty.totalFocos} focos vistos
                  </p>
                </div>
                <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-subtle)] text-[var(--primary-color)] opacity-80 group-hover:opacity-100 transition-opacity">
                  <ArrowUpRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </span>
              </div>

              <div className="mt-5 h-1.5 w-full overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
                <div
                  className="h-full rounded-full bg-[var(--primary-color)] transition-all duration-500"
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          </div>
        </button>
      );
    })}
  </div>
);

/**
 * 2. Estante de Livros (Lombadas verticais apoiadas na prateleira)
 */
export const BookshelfView: React.FC<Pick<VariantProps, 'items' | 'onSelect'>> = ({
  items,
  onSelect
}) => (
  <div className="pt-4">
    <div className="flex items-end gap-2 sm:gap-3 overflow-x-auto pb-0 px-2 border-b-4 border-zinc-200 dark:border-zinc-800 min-h-[260px]">
      {items.map(({ specialty, completedCount, availableCount, pct }, idx) => {
        const hasContent = availableCount > 0;
        const heightClass = idx % 3 === 0 ? 'h-56' : idx % 3 === 1 ? 'h-52' : 'h-60';
        return (
          <button
            key={specialty.slug}
            type="button"
            onClick={() => onSelect(specialty.slug)}
            className={cn(
              'group relative flex flex-col justify-between shrink-0 w-20 sm:w-24 rounded-t-xl border border-b-0 p-3 text-left cursor-pointer',
              'transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] origin-bottom',
              'hover:-translate-y-3 hover:rotate-1 focus-visible:-translate-y-3 focus:outline-none',
              heightClass,
              hasContent
                ? 'border-[var(--primary-color)] bg-[var(--primary-color)] text-[var(--primary-contrast,#ffffff)] shadow-sm'
                : 'border-zinc-200 dark:border-zinc-800 bg-[var(--bg-card,#ffffff)] dark:bg-[#121215] text-zinc-900 dark:text-zinc-100 hover:border-[var(--primary-color)]'
            )}
          >
            {/* Faixa superior da lombada */}
            <div className="flex items-center justify-between w-full">
              <span
                className={cn(
                  'text-[10px] font-semibold tabular-nums',
                  hasContent ? 'opacity-85' : 'text-zinc-400'
                )}
              >
                {specialty.temas.length}t
              </span>
              <span
                className={cn(
                  'h-1.5 w-1.5 rounded-full',
                  hasContent ? 'bg-white/90' : 'bg-zinc-300 dark:bg-zinc-700'
                )}
              />
            </div>

            {/* Título vertical/compacto */}
            <div className="my-auto py-2">
              <span className="block text-xs font-semibold leading-snug line-clamp-4">
                {specialty.especialidade}
              </span>
            </div>

            {/* Base da lombada com progresso */}
            <div className="w-full space-y-1">
              <span
                className={cn(
                  'block text-[10px] tabular-nums',
                  hasContent ? 'opacity-85' : 'text-zinc-400'
                )}
              >
                {completedCount}/{specialty.totalFocos}
              </span>
              <div
                className={cn(
                  'h-1 w-full rounded-full overflow-hidden',
                  hasContent ? 'bg-black/20' : 'bg-zinc-100 dark:bg-zinc-800'
                )}
              >
                <div
                  className={cn(
                    'h-full rounded-full',
                    hasContent ? 'bg-white' : 'bg-[var(--primary-color)]'
                  )}
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          </button>
        );
      })}
    </div>
    <p className="mt-2 text-[11px] text-zinc-400 text-center">
      Passe o mouse para puxar o volume da estante e clique para abrir
    </p>
  </div>
);

/**
 * 3. Mesa de Estudos (Split View sem troca de tela)
 */
export const StudyDeskView: React.FC<VariantProps> = ({
  items,
  activeSlug,
  onSelect,
  expandedThemes,
  onToggleTheme,
  isMaterialCompleted,
  isScheduleConfirmed,
  onToggleMaterial,
  onToggleSchedule,
  highlightedFocusKey
}) => {
  const current = items.find((i) => i.specialty.slug === activeSlug) || items[0];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
      {/* Coluna esquerda: pastas compactas */}
      <div className="lg:col-span-4 space-y-1.5">
        {items.map(({ specialty, completedCount, availableCount }) => {
          const isActive = current?.specialty.slug === specialty.slug;
          return (
            <button
              key={specialty.slug}
              type="button"
              onClick={() => onSelect(specialty.slug)}
              className={cn(
                'w-full flex items-center justify-between gap-3 rounded-xl border px-3.5 py-3 text-left transition-all duration-200 cursor-pointer',
                isActive
                  ? 'border-[var(--primary-color)] bg-[var(--accent-subtle)] text-[var(--primary-color)] shadow-xs'
                  : 'border-zinc-200/90 dark:border-zinc-800 bg-[var(--bg-card,#ffffff)] dark:bg-[#121215] text-zinc-700 dark:text-zinc-300 hover:border-zinc-300 dark:hover:border-zinc-700'
              )}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold truncate">{specialty.especialidade}</span>
                  {availableCount > 0 && (
                    <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--primary-color)]" />
                  )}
                </div>
                <span className="text-[11px] opacity-75 tabular-nums">
                  {specialty.temas.length} temas • {completedCount}/{specialty.totalFocos}
                </span>
              </div>
              <BookOpen className="h-4 w-4 shrink-0 opacity-60" strokeWidth={1.75} />
            </button>
          );
        })}
      </div>

      {/* Coluna direita: folha aberta da pasta selecionada */}
      {current && (
        <div className="lg:col-span-8 rounded-2xl border border-zinc-200/90 dark:border-zinc-800 bg-[var(--bg-card,#ffffff)] dark:bg-[#121215] p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between border-b border-zinc-100 dark:border-zinc-800 pb-3">
            <div>
              <h2 className="text-base sm:text-lg font-semibold text-zinc-900 dark:text-zinc-100">
                {current.specialty.especialidade}
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                {current.specialty.temas.length} temas • {current.completedCount}/
                {current.specialty.totalFocos} focos vistos
              </p>
            </div>
          </div>

          <div className="space-y-2.5">
            {current.specialty.temas.map((theme) => (
              <ThemeAccordionCard
                key={theme.slug}
                theme={theme}
                isExpanded={expandedThemes.has(theme.slug)}
                onToggleExpand={() => onToggleTheme(theme.slug)}
                isMaterialCompleted={isMaterialCompleted}
                isScheduleConfirmed={isScheduleConfirmed}
                onToggleMaterial={onToggleMaterial}
                onToggleSchedule={onToggleSchedule}
                highlightedFocusKey={highlightedFocusKey}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

/**
 * 4. Fichário Horizontal (Carrossel de pastas com temas abaixo)
 */
export const BinderCarouselView: React.FC<VariantProps> = ({
  items,
  activeSlug,
  onSelect,
  expandedThemes,
  onToggleTheme,
  isMaterialCompleted,
  isScheduleConfirmed,
  onToggleMaterial,
  onToggleSchedule,
  highlightedFocusKey
}) => {
  const current = items.find((i) => i.specialty.slug === activeSlug) || items[0];

  return (
    <div className="space-y-4">
      <div className="flex items-stretch gap-3 overflow-x-auto pb-2 pt-1 snap-x">
        {items.map(({ specialty, completedCount, availableCount, pct }) => {
          const isActive = current?.specialty.slug === specialty.slug;
          return (
            <button
              key={specialty.slug}
              type="button"
              onClick={() => onSelect(specialty.slug)}
              className={cn(
                'snap-start shrink-0 w-56 rounded-2xl border p-4 text-left transition-all duration-200 cursor-pointer',
                isActive
                  ? 'border-[var(--primary-color)] bg-[var(--accent-subtle)] shadow-sm scale-[1.01]'
                  : 'border-zinc-200/90 dark:border-zinc-800 bg-[var(--bg-card,#ffffff)] dark:bg-[#121215] opacity-80 hover:opacity-100'
              )}
            >
              <div className="flex items-center justify-between text-[11px] font-medium">
                <span className={isActive ? 'text-[var(--primary-color)]' : 'text-zinc-400'}>
                  {specialty.temas.length} temas
                </span>
                {availableCount > 0 && (
                  <span className="h-1.5 w-1.5 rounded-full bg-[var(--primary-color)]" />
                )}
              </div>
              <h3 className="mt-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                {specialty.especialidade}
              </h3>
              <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                {completedCount}/{specialty.totalFocos} vistos
              </p>
              <div className="mt-3 h-1 w-full rounded-full bg-zinc-200/70 dark:bg-zinc-800 overflow-hidden">
                <div
                  className="h-full rounded-full bg-[var(--primary-color)]"
                  style={{ width: `${pct}%` }}
                />
              </div>
            </button>
          );
        })}
      </div>

      {current && (
        <div className="space-y-2.5">
          {current.specialty.temas.map((theme) => (
            <ThemeAccordionCard
              key={theme.slug}
              theme={theme}
              isExpanded={expandedThemes.has(theme.slug)}
              onToggleExpand={() => onToggleTheme(theme.slug)}
              isMaterialCompleted={isMaterialCompleted}
              isScheduleConfirmed={isScheduleConfirmed}
              onToggleMaterial={onToggleMaterial}
              onToggleSchedule={onToggleSchedule}
              highlightedFocusKey={highlightedFocusKey}
            />
          ))}
        </div>
      )}
    </div>
  );
};
