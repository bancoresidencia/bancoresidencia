'use client';

import React from 'react';
import Link from 'next/link';
import {
  ChevronRight,
  LayoutGrid,
  List,
  Search,
  BookOpen,
  ArrowUpLeft
} from 'lucide-react';
import { Card, Button, Input, EmptyState, Skeleton } from '@/components/ui';
import {
  PriorityTierBadge,
  TAXONOMY_LEVEL_LABELS,
  TrendBadge,
  YearlyMiniDistribution
} from '@/components/mapas/MapasBadges';
import type { RecurrenceNodeWithMetric, TaxonomyNodeRecord } from '@/types/recurrenceMap';

interface TaxonomyExplorerPanelProps {
  breadcrumbs: TaxonomyNodeRecord[];
  items: RecurrenceNodeWithMetric[];
  viewMode: 'cards' | 'list';
  onViewModeChange: (mode: 'cards' | 'list') => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onNavigateRoot: () => void;
  onNavigateNode: (node: TaxonomyNodeRecord) => void;
  isLoading: boolean;
  hasCensusData: boolean;
}

export function TaxonomyExplorerPanel({
  breadcrumbs,
  items,
  viewMode,
  onViewModeChange,
  searchQuery,
  onSearchChange,
  onNavigateRoot,
  onNavigateNode,
  isLoading,
  hasCensusData
}: TaxonomyExplorerPanelProps) {
  return (
    <div className="space-y-4 min-w-0">
      {/* Barra de Breadcrumb + Busca + Alternância Cards/Lista */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <nav
          aria-label="Navegação taxonômica"
          className="flex flex-wrap items-center gap-1.5 text-xs sm:text-sm min-w-0"
        >
          <button
            type="button"
            onClick={onNavigateRoot}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-medium bg-zinc-100 dark:bg-zinc-800/80 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors"
          >
            <ArrowUpLeft className="w-3.5 h-3.5" strokeWidth={1.75} />
            Especialidades
          </button>

          {breadcrumbs.map((crumb, idx) => {
            const isLast = idx === breadcrumbs.length - 1;
            return (
              <React.Fragment key={crumb.nodeKey}>
                <ChevronRight className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                <button
                  type="button"
                  onClick={() => onNavigateNode(crumb)}
                  disabled={isLast}
                  className={`px-2 py-1 rounded-lg truncate max-w-[200px] transition-colors ${
                    isLast
                      ? 'font-semibold text-[var(--primary-color)] bg-[var(--accent-subtle)]'
                      : 'text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                  }`}
                >
                  {crumb.label}
                </button>
              </React.Fragment>
            );
          })}
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <Input
              id="mapas-taxonomy-search"
              name="taxonomySearch"
              type="search"
              aria-label="Buscar tema, foco ou subfoco"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Buscar tema, foco ou subfoco..."
              className="pl-9 text-base sm:text-sm"
            />
          </div>

          <div className="inline-flex rounded-xl border border-zinc-200 dark:border-zinc-800 p-0.5 bg-white dark:bg-zinc-900">
            <button
              type="button"
              onClick={() => onViewModeChange('cards')}
              aria-label="Visualizar em cards"
              className={`p-2 rounded-lg transition-colors ${
                viewMode === 'cards'
                  ? 'bg-[var(--primary-color)] text-[var(--primary-contrast)]'
                  : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100'
              }`}
            >
              <LayoutGrid className="w-4 h-4" strokeWidth={1.75} />
            </button>
            <button
              type="button"
              onClick={() => onViewModeChange('list')}
              aria-label="Visualizar em lista"
              className={`p-2 rounded-lg transition-colors ${
                viewMode === 'list'
                  ? 'bg-[var(--primary-color)] text-[var(--primary-contrast)]'
                  : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100'
              }`}
            >
              <List className="w-4 h-4" strokeWidth={1.75} />
            </button>
          </div>
        </div>
      </div>

      {/* Estado de carregamento */}
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <Skeleton key={n} className="h-36 rounded-2xl" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          title="Nenhum nó encontrado"
          description="Tente ajustar o termo de busca ou retornar ao nível anterior da taxonomia."
          action={
            <Button variant="secondary" onClick={onNavigateRoot}>
              Voltar para Especialidades
            </Button>
          }
        />
      ) : viewMode === 'cards' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {items.map(({ node, metric }) => {
            const canDrillDown = node.level < 5;
            return (
              <Card
                key={node.nodeKey}
                className="p-4 sm:p-5 flex flex-col justify-between gap-3 min-w-0 hover:border-[var(--accent-border)] transition-colors"
              >
                <div className="space-y-2 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="ds-overline text-zinc-500 dark:text-zinc-400">
                      {TAXONOMY_LEVEL_LABELS[node.level]}
                    </span>
                    {hasCensusData && metric ? (
                      <PriorityTierBadge tier={metric.priorityTier} />
                    ) : (
                      <span className="text-[11px] font-medium text-zinc-400 dark:text-zinc-500 tabular-nums">
                        Nível {node.level}
                      </span>
                    )}
                  </div>

                  <h3 className="font-semibold text-sm sm:text-base text-zinc-900 dark:text-zinc-100 leading-snug line-clamp-2">
                    {node.label}
                  </h3>

                  {hasCensusData && metric ? (
                    <div className="space-y-2 pt-1">
                      <div className="grid grid-cols-3 gap-2 text-xs">
                        <div>
                          <span className="block text-zinc-500 dark:text-zinc-400">Questões</span>
                          <span className="font-semibold text-sm text-zinc-900 dark:text-zinc-100 tabular-nums">
                            {metric.questionCount.toLocaleString('pt-BR')}
                          </span>
                        </div>
                        <div>
                          <span className="block text-zinc-500 dark:text-zinc-400">% no nível</span>
                          <span className="font-semibold text-sm text-[var(--primary-color)] tabular-nums">
                            {metric.pctWithinParent.toFixed(1)}%
                          </span>
                        </div>
                        <div>
                          <span className="block text-zinc-500 dark:text-zinc-400">% da prova</span>
                          <span className="font-semibold text-sm text-zinc-900 dark:text-zinc-100 tabular-nums">
                            {metric.pctOfScope.toFixed(1)}%
                          </span>
                        </div>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[var(--primary-color)] transition-all duration-300"
                          style={{ width: `${Math.min(100, Math.max(2, metric.pctWithinParent))}%` }}
                        />
                      </div>
                    </div>
                  ) : (
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      Sem questões registradas neste recorte.
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-zinc-100 dark:border-zinc-800/80">
                  {hasCensusData && metric ? (
                    <div className="flex items-center gap-3">
                      <TrendBadge trend={metric.trend} />
                      <YearlyMiniDistribution byYear={metric.byYear} />
                    </div>
                  ) : (
                    <span className="text-xs text-zinc-400 dark:text-zinc-500 tabular-nums">
                      n = —
                    </span>
                  )}

                  <div className="flex items-center gap-1.5 shrink-0">
                    {node.level === 3 && node.materialSlug && (
                      <Link
                        href={`/materiais/${node.materialSlug}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                      >
                        <BookOpen className="w-3.5 h-3.5" strokeWidth={1.75} />
                        Material
                      </Link>
                    )}
                    {canDrillDown && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => onNavigateNode(node)}
                      >
                        Abrir
                        <ChevronRight className="w-3.5 h-3.5 ml-0.5" />
                      </Button>
                    )}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/60 text-zinc-500 dark:text-zinc-400">
                  <th className="py-3 px-4 font-semibold">Nó Taxonômico</th>
                  <th className="py-3 px-3 font-semibold text-right">Questões</th>
                  <th className="py-3 px-3 font-semibold text-right">% Nível</th>
                  <th className="py-3 px-3 font-semibold text-right">% Prova</th>
                  <th className="py-3 px-3 font-semibold">Tendência</th>
                  <th className="py-3 px-3 font-semibold">n / Ano</th>
                  <th className="py-3 px-4 font-semibold text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
                {items.map(({ node, metric }) => (
                  <tr
                    key={node.nodeKey}
                    className="hover:bg-zinc-50/80 dark:hover:bg-zinc-900/40 transition-colors"
                  >
                    <td className="py-3 px-4 min-w-[200px]">
                      <div className="flex flex-col">
                        <span className="font-medium text-zinc-900 dark:text-zinc-100">
                          {node.label}
                        </span>
                        <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          {TAXONOMY_LEVEL_LABELS[node.level]}
                        </span>
                      </div>
                    </td>
                    <td className="py-3 px-3 text-right font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
                      {hasCensusData && metric ? metric.questionCount.toLocaleString('pt-BR') : '—'}
                    </td>
                    <td className="py-3 px-3 text-right font-semibold tabular-nums text-[var(--primary-color)]">
                      {hasCensusData && metric ? `${metric.pctWithinParent.toFixed(1)}%` : '—'}
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums text-zinc-600 dark:text-zinc-300">
                      {hasCensusData && metric ? `${metric.pctOfScope.toFixed(1)}%` : '—'}
                    </td>
                    <td className="py-3 px-3">
                      {hasCensusData && metric ? <TrendBadge trend={metric.trend} /> : '—'}
                    </td>
                    <td className="py-3 px-3">
                      {hasCensusData && metric ? (
                        <YearlyMiniDistribution byYear={metric.byYear} />
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        {node.level === 3 && node.materialSlug && (
                          <Link
                            href={`/materiais/${node.materialSlug}`}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                          >
                            <BookOpen className="w-3.5 h-3.5" strokeWidth={1.75} />
                            Material
                          </Link>
                        )}
                        {node.level < 5 && (
                          <Button variant="ghost" size="sm" onClick={() => onNavigateNode(node)}>
                            Abrir
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
