'use client';

import React from 'react';
import { Activity, Layers, Target } from 'lucide-react';
import type { LeagueComponentsBreakdown } from '@/types/ranking';

interface LeaguePillarsCardProps {
  components?: LeagueComponentsBreakdown;
  compact?: boolean;
  accentColor?: string;
}

export function LeaguePillarsCard({ components, compact = false, accentColor }: LeaguePillarsCardProps) {
  if (!components) return null;

  const pillars = [
    {
      key: 'performance' as const,
      label: 'Desempenho',
      value: components.performance,
      icon: Target,
    },
    {
      key: 'variety' as const,
      label: 'Variedade',
      value: components.variety,
      icon: Layers,
    },
    {
      key: 'consistency' as const,
      label: 'Constância',
      value: components.consistency,
      icon: Activity,
    },
  ];

  return (
    <div
      className={
        compact
          ? 'border-t border-zinc-200/70 pt-3.5 dark:border-zinc-800/80'
          : 'rounded-2xl border border-zinc-200/80 bg-zinc-50/75 p-4 dark:border-zinc-800 dark:bg-zinc-900/45'
      }
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {pillars.map((pillar) => {
          const Icon = pillar.icon;
          return (
            <div key={pillar.key} className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1.5 font-semibold text-zinc-700 dark:text-zinc-300">
                  <Icon className="size-3.5 text-zinc-400 dark:text-zinc-500" strokeWidth={1.75} aria-hidden="true" />
                  {pillar.label}
                </span>
                <span className="font-bold tabular-nums text-zinc-900 dark:text-zinc-100">
                  {pillar.value}%
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-200/90 dark:bg-zinc-800">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${Math.max(4, Math.min(100, pillar.value))}%`,
                    backgroundColor: accentColor || 'var(--primary-color)',
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
