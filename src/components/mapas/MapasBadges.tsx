'use client';

import React from 'react';
import { TrendingUp, TrendingDown, Minus, HelpCircle } from 'lucide-react';
import { Badge } from '@/components/ui';
import type {
  RecurrencePriorityTier,
  RecurrenceTrendStatus,
  TaxonomyLevel,
  YearlyQuestionCounts
} from '@/types/recurrenceMap';

export const TAXONOMY_LEVEL_LABELS: Record<TaxonomyLevel, string> = {
  1: 'Especialidade',
  2: 'Tema',
  3: 'Foco',
  4: 'Subfoco',
  5: 'Sub-subfoco'
};

export function PriorityTierBadge({ tier }: { tier: RecurrencePriorityTier }) {
  switch (tier) {
    case 'critica':
      return (
        <Badge variant="destructive" className="tabular-nums">
          Crítica
        </Badge>
      );
    case 'alta':
      return (
        <Badge variant="warning" className="tabular-nums">
          Alta
        </Badge>
      );
    case 'media':
      return (
        <Badge variant="theme" className="tabular-nums">
          Média
        </Badge>
      );
    default:
      return (
        <Badge variant="secondary" className="tabular-nums">
          Baixa
        </Badge>
      );
  }
}

export function TrendBadge({ trend }: { trend: RecurrenceTrendStatus }) {
  if (trend === 'alta') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400 tabular-nums">
        <TrendingUp className="w-3.5 h-3.5" strokeWidth={1.75} />
        Em alta
      </span>
    );
  }
  if (trend === 'queda') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 dark:text-rose-400 tabular-nums">
        <TrendingDown className="w-3.5 h-3.5" strokeWidth={1.75} />
        Em queda
      </span>
    );
  }
  if (trend === 'estavel') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-zinc-600 dark:text-zinc-400 tabular-nums">
        <Minus className="w-3.5 h-3.5" strokeWidth={1.75} />
        Estável
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-xs font-medium text-zinc-500 dark:text-zinc-500 tabular-nums">
      <HelpCircle className="w-3.5 h-3.5" strokeWidth={1.75} />
      Amostra &lt; 6
    </span>
  );
}

export function YearlyMiniDistribution({ byYear }: { byYear: YearlyQuestionCounts }) {
  const entries = Object.entries(byYear)
    .filter(([, count]) => count > 0)
    .sort((a, b) => a[0].localeCompare(b[0]))
    .slice(-6);

  if (entries.length === 0) {
    return <span className="text-xs text-zinc-400 dark:text-zinc-500 tabular-nums">—</span>;
  }

  const maxVal = Math.max(...entries.map(([, c]) => c), 1);

  return (
    <div className="flex items-end gap-1 h-6" title={entries.map(([y, c]) => `${y}: ${c}`).join(' | ')}>
      {entries.map(([yr, count]) => {
        const heightPct = Math.max(20, Math.round((count / maxVal) * 100));
        return (
          <div key={yr} className="flex flex-col items-center gap-0.5">
            <div
              className="w-2 rounded-sm bg-[var(--primary-color)]/80"
              style={{ height: `${Math.round((heightPct / 100) * 18)}px` }}
            />
            <span className="text-[9px] leading-none text-zinc-500 dark:text-zinc-400 tabular-nums">
              {yr.slice(-2)}
            </span>
          </div>
        );
      })}
    </div>
  );
}
