'use client';

import React from 'react';
import Link from 'next/link';
import { Flame, BookOpen } from 'lucide-react';
import { Card, Select, EmptyState, Skeleton } from '@/components/ui';
import {
  PriorityTierBadge,
  TAXONOMY_LEVEL_LABELS,
  TrendBadge
} from '@/components/mapas/MapasBadges';
import type { RecurrenceNodeWithMetric, TaxonomyLevel } from '@/types/recurrenceMap';

interface HeatmapRankingPanelProps {
  selectedLevel: TaxonomyLevel;
  onLevelChange: (level: TaxonomyLevel) => void;
  items: RecurrenceNodeWithMetric[];
  isLoading: boolean;
  hasCensusData: boolean;
}

export function HeatmapRankingPanel({
  selectedLevel,
  onLevelChange,
  items,
  isLoading,
  hasCensusData
}: HeatmapRankingPanelProps) {
  const sorted = [...items].sort((a, b) => {
    const heatDiff = (b.metric?.heatScore ?? 0) - (a.metric?.heatScore ?? 0);
    if (heatDiff !== 0) return heatDiff;
    return (b.metric?.questionCount ?? 0) - (a.metric?.questionCount ?? 0);
  });

  return (
    <div className="space-y-4 min-w-0">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-2">
          <Flame className="w-4 h-4 text-[var(--primary-color)]" strokeWidth={1.75} />
          <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-300">
            Ranking de densidade e calor para priorização de estudos, resumos, flashcards e livros.
          </p>
        </div>

        <div className="w-full sm:w-52 shrink-0">
          <Select
            id="mapas-heatmap-level"
            name="heatmapLevel"
            aria-label="Selecionar nível do mapa de calor"
            value={String(selectedLevel)}
            onChange={(e) => onLevelChange(Number(e.target.value) as TaxonomyLevel)}
            className="text-base sm:text-sm"
          >
            <option value="1">Nível 1: Especialidades</option>
            <option value="2">Nível 2: Temas</option>
            <option value="3">Nível 3: Focos</option>
            <option value="4">Nível 4: Subfocos</option>
            <option value="5">Nível 5: Sub-subfocos</option>
          </Select>
        </div>
      </div>

      {isLoading ? (
        <div className="space-y-2.5">
          {[1, 2, 3, 4, 5].map((n) => (
            <Skeleton key={n} className="h-20 rounded-2xl" />
          ))}
        </div>
      ) : !hasCensusData ? (
        <EmptyState
          title="Mapa de calor aguardando censo"
          description="A estrutura de 5 níveis já está ativa. Assim que a reclassificação das questões for concluída e o censo for publicado, o ranking de calor aparecerá aqui automaticamente."
        />
      ) : sorted.length === 0 ? (
        <EmptyState
          title="Sem registros neste recorte"
          description="Nenhuma questão contabilizada neste nível para o filtro selecionado."
        />
      ) : (
        <div className="space-y-2.5">
          {sorted.map(({ node, metric }, index) => {
            const heat = metric?.heatScore ?? 0;
            const count = metric?.questionCount ?? 0;
            return (
              <Card key={node.nodeKey} className="p-4 sm:p-5 space-y-2.5 min-w-0">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <div className="flex items-start gap-3 min-w-0">
                    <span className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-xs font-bold text-zinc-700 dark:text-zinc-200 tabular-nums shrink-0">
                      #{index + 1}
                    </span>
                    <div className="min-w-0">
                      <h3 className="font-semibold text-sm text-zinc-900 dark:text-zinc-100 truncate">
                        {node.label}
                      </h3>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                        {[node.especialidade, node.tema, node.foco, node.subfoco]
                          .filter(Boolean)
                          .slice(0, Math.max(1, node.level - 1))
                          .join(' › ') || TAXONOMY_LEVEL_LABELS[node.level]}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    {metric && <PriorityTierBadge tier={metric.priorityTier} />}
                    {metric && <TrendBadge trend={metric.trend} />}
                    <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
                      n = {count}
                    </span>
                    <span className="text-xs font-bold text-[var(--primary-color)] tabular-nums">
                      {heat.toFixed(1)}
                    </span>
                    {node.level === 3 && node.materialSlug && (
                      <Link
                        href={`/materiais/${node.materialSlug}`}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                      >
                        <BookOpen className="w-3.5 h-3.5" strokeWidth={1.75} />
                        Material
                      </Link>
                    )}
                  </div>
                </div>

                <div className="h-2 w-full rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[var(--primary-color)] transition-all duration-300"
                    style={{ width: `${Math.min(100, Math.max(2, heat))}%` }}
                  />
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
