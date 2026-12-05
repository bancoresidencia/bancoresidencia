'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, BookOpen, CalendarCheck2, ChevronRight, Play, Search, X } from 'lucide-react';
import { EmptyState, PageHeader } from '@/components/ui';
import { cn } from '@/components/ui/cn';
import { useMaterialChecklistSync } from '@/hooks/useMaterialChecklistSync';
import { SpecialtyAccordionCard } from './SpecialtyAccordionCard';
import { ThemeAccordionCard } from './ThemeAccordionCard';
import {
  BinderCarouselView,
  BookshelfView,
  Folders3DView,
  HybridFolderDeskView,
  StudyDeskView,
  type MaterialsViewMode,
  type SpecialtyStats
} from './MaterialsLayoutVariants';
import type {
  MaterialCatalogFocus,
  MaterialCatalogResponse,
  MaterialCatalogSpecialty
} from '@/types/materials';

type CatalogFilterMode = 'all' | 'pending' | 'completed' | 'available';

interface MaterialsCatalogViewProps {
  catalog: MaterialCatalogResponse;
  initialSpecialty?: string;
  initialTema?: string;
  initialFoco?: string;
  initialQuery?: string;
}

function normalizeSearch(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export const MaterialsCatalogView: React.FC<MaterialsCatalogViewProps> = ({
  catalog,
  initialSpecialty,
  initialTema,
  initialFoco,
  initialQuery
}) => {
  const {
    lastReadFocusKey,
    isMaterialCompleted,
    isScheduleConfirmed,
    toggleMaterial,
    toggleScheduleConfirm
  } = useMaterialChecklistSync();

  const [searchQuery, setSearchQuery] = useState<string>(initialQuery || initialFoco || '');
  const [filterMode, setFilterMode] = useState<CatalogFilterMode>('all');
  const [feedbackToast, setFeedbackToast] = useState<string | null>(null);

  const initialExpandedState = useMemo(() => {
    const specSet = new Set<string>();
    const themeSet = new Set<string>();
    let targetFocusKey: string | null = null;

    const normSpec = initialSpecialty ? normalizeSearch(initialSpecialty) : '';
    const normTema = initialTema ? normalizeSearch(initialTema) : '';
    const normFoco = initialFoco ? normalizeSearch(initialFoco) : '';

    for (const spec of catalog.specialties) {
      if (normSpec && normalizeSearch(spec.especialidade).includes(normSpec)) {
        specSet.add(spec.slug);
      }
      for (const theme of spec.temas) {
        if (normTema && normalizeSearch(theme.tema).includes(normTema)) {
          specSet.add(spec.slug);
          themeSet.add(theme.slug);
        }
        if (normFoco) {
          const found = theme.focos.find((f) => normalizeSearch(f.foco).includes(normFoco));
          if (found) {
            specSet.add(spec.slug);
            themeSet.add(theme.slug);
            targetFocusKey = found.focusKey;
          }
        }
      }
    }

    return { specSet, themeSet, targetFocusKey };
  }, [catalog.specialties, initialSpecialty, initialTema, initialFoco]);

  const [expandedSpecialties, setExpandedSpecialties] = useState<Set<string>>(
    () => initialExpandedState.specSet
  );
  const [expandedThemes, setExpandedThemes] = useState<Set<string>>(
    () => initialExpandedState.themeSet
  );
  const [activeSpecialtySlug, setActiveSpecialtySlug] = useState<string | null>(() => {
    if (initialExpandedState.specSet.size === 1) {
      return Array.from(initialExpandedState.specSet)[0];
    }
    return null;
  });
  const [viewMode, setViewMode] = useState<MaterialsViewMode>('hybrid');

  const handleClearSearch = () => {
    setSearchQuery('');
    setExpandedSpecialties(new Set());
    setExpandedThemes(new Set());
  };

  const showToast = (message: string) => {
    setFeedbackToast(message);
    window.setTimeout(() => {
      setFeedbackToast((current) => (current === message ? null : current));
    }, 2800);
  };

  const handleToggleMaterial = async (focus: MaterialCatalogFocus) => {
    const next = await toggleMaterial(focus);
    showToast(
      next
        ? `"${focus.foco}" marcado como visto.`
        : `"${focus.foco}" removido dos materiais vistos.`
    );
  };

  const handleToggleSchedule = async (focus: MaterialCatalogFocus) => {
    const next = await toggleScheduleConfirm(focus);
    showToast(
      next
        ? `"${focus.foco}" confirmado no checklist do Cronograma.`
        : `"${focus.foco}" desmarcado do checklist do Cronograma.`
    );
  };

  const lastReadFocus = useMemo(() => {
    if (!lastReadFocusKey) return null;
    for (const spec of catalog.specialties) {
      for (const theme of spec.temas) {
        const found = theme.focos.find((f) => f.focusKey === lastReadFocusKey);
        if (found) return found;
      }
    }
    return null;
  }, [catalog.specialties, lastReadFocusKey]);

  const counts = useMemo(() => {
    let completed = 0;
    let available = 0;
    for (const spec of catalog.specialties) {
      for (const theme of spec.temas) {
        for (const f of theme.focos) {
          if (isMaterialCompleted(f.focusKey)) completed += 1;
          if (f.hasSummary || f.hasBook) available += 1;
        }
      }
    }
    return {
      all: catalog.totalFoci,
      completed,
      pending: Math.max(0, catalog.totalFoci - completed),
      available
    };
  }, [catalog.specialties, catalog.totalFoci, isMaterialCompleted]);

  const normalizedQuery = normalizeSearch(searchQuery);
  const isFiltering = normalizedQuery.length > 0 || filterMode !== 'all';

  const filteredSpecialties = useMemo<MaterialCatalogSpecialty[]>(() => {
    if (!isFiltering) return catalog.specialties;

    const result: MaterialCatalogSpecialty[] = [];

    for (const spec of catalog.specialties) {
      const specMatchesQuery =
        normalizedQuery.length > 0 && normalizeSearch(spec.especialidade).includes(normalizedQuery);
      const filteredThemes = [];

      for (const theme of spec.temas) {
        const themeMatchesQuery =
          normalizedQuery.length > 0 && normalizeSearch(theme.tema).includes(normalizedQuery);

        const matchingFocos = theme.focos.filter((focus) => {
          const matchesMode =
            filterMode === 'all' ||
            (filterMode === 'completed' && isMaterialCompleted(focus.focusKey)) ||
            (filterMode === 'pending' && !isMaterialCompleted(focus.focusKey)) ||
            (filterMode === 'available' && (focus.hasSummary || focus.hasBook));

          if (!matchesMode) return false;
          if (!normalizedQuery) return true;
          if (specMatchesQuery || themeMatchesQuery) return true;

          return (
            normalizeSearch(focus.foco).includes(normalizedQuery) ||
            normalizeSearch(focus.title).includes(normalizedQuery)
          );
        });

        if (matchingFocos.length > 0) {
          filteredThemes.push({
            ...theme,
            focos: matchingFocos
          });
        }
      }

      if (filteredThemes.length > 0) {
        result.push({
          ...spec,
          temas: filteredThemes,
          totalTemas: filteredThemes.length,
          totalFocos: filteredThemes.reduce((acc, t) => acc + t.focos.length, 0)
        });
      }
    }

    return result;
  }, [catalog.specialties, isFiltering, normalizedQuery, filterMode, isMaterialCompleted]);

  const effectiveExpandedSpecs = useMemo(() => {
    if (normalizedQuery.length >= 2) {
      return new Set(filteredSpecialties.map((s) => s.slug));
    }
    return expandedSpecialties;
  }, [normalizedQuery, filteredSpecialties, expandedSpecialties]);

  const effectiveExpandedThemes = useMemo(() => {
    if (normalizedQuery.length >= 2) {
      const set = new Set<string>();
      for (const spec of filteredSpecialties) {
        for (const theme of spec.temas) {
          set.add(theme.slug);
        }
      }
      return set;
    }
    return expandedThemes;
  }, [normalizedQuery, filteredSpecialties, expandedThemes]);

  const handleToggleSpecialty = (slug: string) => {
    setExpandedSpecialties((prev) => {
      const next = new Set(prev);
      if (next.has(slug)) {
        next.delete(slug);
      } else {
        next.add(slug);
      }
      return next;
    });
  };

  const handleToggleTheme = (themeSlug: string) => {
    setExpandedThemes((prev) => {
      const next = new Set(prev);
      if (next.has(themeSlug)) {
        next.delete(themeSlug);
      } else {
        next.add(themeSlug);
      }
      return next;
    });
  };

  const filterTabs: Array<{ id: CatalogFilterMode; label: string; count: number }> = [
    { id: 'all', label: 'Todos', count: counts.all },
    { id: 'pending', label: 'Pendentes', count: counts.pending },
    { id: 'completed', label: 'Vistos', count: counts.completed },
    { id: 'available', label: 'Com conteúdo', count: counts.available }
  ];

  return (
    <div className="space-y-4 sm:space-y-5 min-w-0 max-w-full">
      <PageHeader
        title="Materiais"
        icon={<BookOpen className="h-5 w-5" strokeWidth={1.75} />}
        actions={
          lastReadFocus ? (
            <Link
              href={`/materiais/${lastReadFocus.slug}`}
              className="inline-flex items-center gap-2 rounded-xl border border-[var(--accent-border)] bg-[var(--accent-subtle)] px-3 py-2 text-xs sm:text-sm font-medium text-[var(--primary-color)] hover:opacity-90 transition-opacity max-w-full sm:max-w-xs"
            >
              <Play className="h-3.5 w-3.5 shrink-0 fill-current" />
              <span className="truncate">Continuar: {lastReadFocus.foco}</span>
            </Link>
          ) : undefined
        }
      />

      {/* Busca + Filtros compactos */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-3 min-w-0">
        <div className="relative flex-1 min-w-0">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400"
            strokeWidth={1.75}
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar por especialidade, tema ou foco..."
            aria-label="Buscar materiais por especialidade, tema ou foco"
            className="w-full rounded-xl border border-zinc-200 dark:border-zinc-800 bg-[var(--bg-card,#ffffff)] dark:bg-[#121215] py-2.5 pl-10 pr-9 text-base sm:text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:border-[var(--primary-color)] focus:outline-none transition-colors"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={handleClearSearch}
              aria-label="Limpar busca"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
            >
              <X className="h-4 w-4" strokeWidth={1.75} />
            </button>
          )}
        </div>

        <div
          className="flex items-center gap-1.5 overflow-x-auto pb-0.5 sm:pb-0 shrink-0"
          role="tablist"
          aria-label="Filtrar materiais"
        >
          {filterTabs.map((tab) => {
            const active = filterMode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilterMode(tab.id)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer',
                  active
                    ? 'border-[var(--primary-color)] bg-[var(--primary-color)] text-[var(--primary-contrast,#ffffff)]'
                    : 'border-zinc-200 dark:border-zinc-800 bg-[var(--bg-card,#ffffff)] dark:bg-[#121215] text-zinc-600 dark:text-zinc-300 hover:border-zinc-300 dark:hover:border-zinc-700'
                )}
              >
                <span>{tab.label}</span>
                <span
                  className={cn(
                    'tabular-nums text-[11px]',
                    active ? 'opacity-90' : 'text-zinc-400 dark:text-zinc-500'
                  )}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Seletor de layout para comparação */}
      {!searchQuery.trim() && (
        <div className="flex items-center justify-end gap-1.5 flex-wrap">
          <span className="text-[11px] text-zinc-400 mr-1">Visualização:</span>
          {(
            [
              { id: 'hybrid', label: 'Híbrido' },
              { id: 'folders', label: 'Pastas 3D' },
              { id: 'bookshelf', label: 'Estante' },
              { id: 'desk', label: 'Mesa' },
              { id: 'binder', label: 'Fichário' }
            ] as const
          ).map((mode) => (
            <button
              key={mode.id}
              type="button"
              onClick={() => {
                setViewMode(mode.id);
                if (mode.id === 'hybrid' || mode.id === 'folders' || mode.id === 'bookshelf') {
                  setActiveSpecialtySlug(null);
                }
              }}
              className={cn(
                'rounded-lg px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer',
                viewMode === mode.id
                  ? 'bg-[var(--accent-subtle)] text-[var(--primary-color)] border border-[var(--accent-border)]'
                  : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 border border-transparent'
              )}
            >
              {mode.label}
            </button>
          ))}
        </div>
      )}

      {/* Lista de Especialidades / Modos de Visualização */}
      {filteredSpecialties.length === 0 ? (
        <EmptyState
          icon={<BookOpen className="h-6 w-6" strokeWidth={1.75} />}
          title="Nenhum foco encontrado"
          description="Tente ajustar o termo de busca ou alterar o filtro selecionado."
          action={
            <button
              type="button"
              onClick={() => {
                handleClearSearch();
                setFilterMode('all');
              }}
              className="rounded-xl bg-[var(--primary-color)] px-4 py-2 text-xs sm:text-sm font-medium text-[var(--primary-contrast,#ffffff)] cursor-pointer"
            >
              Limpar filtros
            </button>
          }
        />
      ) : searchQuery.trim() ? (
        <div className="space-y-3">
          {filteredSpecialties.map((spec) => (
            <SpecialtyAccordionCard
              key={spec.slug}
              specialty={spec}
              isExpanded={effectiveExpandedSpecs.has(spec.slug)}
              onToggleExpand={() => handleToggleSpecialty(spec.slug)}
              expandedThemes={effectiveExpandedThemes}
              onToggleTheme={handleToggleTheme}
              isMaterialCompleted={isMaterialCompleted}
              isScheduleConfirmed={isScheduleConfirmed}
              onToggleMaterial={handleToggleMaterial}
              onToggleSchedule={handleToggleSchedule}
              highlightedFocusKey={initialExpandedState.targetFocusKey}
            />
          ))}
        </div>
      ) : (
        (() => {
          const statsItems: SpecialtyStats[] = filteredSpecialties.map((spec) => {
            let completedCount = 0;
            let availableCount = 0;
            for (const theme of spec.temas) {
              for (const f of theme.focos) {
                if (isMaterialCompleted(f.focusKey)) completedCount += 1;
                if (f.hasSummary || f.hasBook) availableCount += 1;
              }
            }
            const pct = spec.totalFocos > 0 ? Math.round((completedCount / spec.totalFocos) * 100) : 0;
            return { specialty: spec, completedCount, availableCount, pct };
          });

          if (viewMode === 'hybrid') {
            return (
              <HybridFolderDeskView
                items={statsItems}
                activeSlug={activeSpecialtySlug}
                onSelect={setActiveSpecialtySlug}
                lastReadFocus={lastReadFocus}
                onClose={() => {
                  setActiveSpecialtySlug(null);
                  setExpandedThemes(new Set());
                }}
                expandedThemes={effectiveExpandedThemes}
                onToggleTheme={handleToggleTheme}
                isMaterialCompleted={isMaterialCompleted}
                isScheduleConfirmed={isScheduleConfirmed}
                onToggleMaterial={handleToggleMaterial}
                onToggleSchedule={handleToggleSchedule}
                highlightedFocusKey={initialExpandedState.targetFocusKey}
              />
            );
          }

          if (viewMode === 'desk') {
            return (
              <StudyDeskView
                items={statsItems}
                activeSlug={activeSpecialtySlug}
                onSelect={setActiveSpecialtySlug}
                expandedThemes={effectiveExpandedThemes}
                onToggleTheme={handleToggleTheme}
                isMaterialCompleted={isMaterialCompleted}
                isScheduleConfirmed={isScheduleConfirmed}
                onToggleMaterial={handleToggleMaterial}
                onToggleSchedule={handleToggleSchedule}
                highlightedFocusKey={initialExpandedState.targetFocusKey}
              />
            );
          }

          if (viewMode === 'binder') {
            return (
              <BinderCarouselView
                items={statsItems}
                activeSlug={activeSpecialtySlug}
                onSelect={setActiveSpecialtySlug}
                expandedThemes={effectiveExpandedThemes}
                onToggleTheme={handleToggleTheme}
                isMaterialCompleted={isMaterialCompleted}
                isScheduleConfirmed={isScheduleConfirmed}
                onToggleMaterial={handleToggleMaterial}
                onToggleSchedule={handleToggleSchedule}
                highlightedFocusKey={initialExpandedState.targetFocusKey}
              />
            );
          }

          if (activeSpecialtySlug) {
            const activeSpec = filteredSpecialties.find((s) => s.slug === activeSpecialtySlug);
            if (activeSpec) {
              return (
                <div className="space-y-4 animate-in fade-in slide-in-from-bottom-1 duration-200">
                  <div className="flex items-center gap-2 text-xs sm:text-sm text-zinc-500 dark:text-zinc-400">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveSpecialtySlug(null);
                        setExpandedThemes(new Set());
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800/80 transition-colors cursor-pointer"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.75} />
                      <span>Voltar</span>
                    </button>
                    <ChevronRight className="h-3.5 w-3.5 text-zinc-400" />
                    <span className="font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                      {activeSpec.especialidade}
                    </span>
                  </div>

                  <div className="space-y-2.5">
                    {activeSpec.temas.map((theme) => (
                      <ThemeAccordionCard
                        key={theme.slug}
                        theme={theme}
                        isExpanded={effectiveExpandedThemes.has(theme.slug)}
                        onToggleExpand={() => handleToggleTheme(theme.slug)}
                        isMaterialCompleted={isMaterialCompleted}
                        isScheduleConfirmed={isScheduleConfirmed}
                        onToggleMaterial={handleToggleMaterial}
                        onToggleSchedule={handleToggleSchedule}
                        highlightedFocusKey={initialExpandedState.targetFocusKey}
                      />
                    ))}
                  </div>
                </div>
              );
            }
          }

          if (viewMode === 'bookshelf') {
            return <BookshelfView items={statsItems} onSelect={setActiveSpecialtySlug} />;
          }

          return <Folders3DView items={statsItems} onSelect={setActiveSpecialtySlug} />;
        })()
      )}

      {/* Toast discreto de confirmação */}
      {feedbackToast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-[calc(5.25rem+env(safe-area-inset-bottom))] md:bottom-6 left-1/2 -translate-x-1/2 z-40 inline-flex items-center gap-2 rounded-2xl border border-zinc-800 bg-zinc-950/95 px-4 py-2.5 text-xs sm:text-sm font-medium text-zinc-100 shadow-lg backdrop-blur-md max-w-[calc(100vw-24px)]"
        >
          <CalendarCheck2 className="h-4 w-4 shrink-0 text-emerald-400" strokeWidth={1.9} />
          <span className="truncate">{feedbackToast}</span>
        </div>
      )}
    </div>
  );
};
