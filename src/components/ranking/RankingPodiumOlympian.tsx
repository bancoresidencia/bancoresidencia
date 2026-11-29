'use client';

import React from 'react';
import { Trophy, Medal } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { cn } from '@/components/ui/cn';
import type { LeaderboardStudent, RankingTab } from '@/types/ranking';
import { getLeagueTierById } from '@/config/leagueConfig';
import { LeagueMedalBadge } from './LeagueMedalBadge';

const integer = new Intl.NumberFormat('pt-BR');
const decimal = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

interface RankingPodiumOlympianProps {
  leaders: LeaderboardStudent[];
  tab: RankingTab;
  onSelectStudent?: (publicHandle: string) => void;
}

export function RankingPodiumOlympian({ leaders, tab, onSelectStudent }: RankingPodiumOlympianProps) {
  if (!leaders || leaders.length === 0) return null;
  const topThree = leaders.slice(0, 3);

  const positionStyles = {
    1: {
      badgeBg: 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/25',
      icon: Trophy,
      label: '1º Lugar',
      cardBorder: 'border-amber-400/35 dark:border-amber-500/35',
    },
    2: {
      badgeBg: 'bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700',
      icon: Medal,
      label: '2º Lugar',
      cardBorder: 'border-zinc-200/80 dark:border-zinc-800',
    },
    3: {
      badgeBg: 'bg-amber-900/10 text-amber-800 dark:text-amber-500 border-amber-800/20',
      icon: Medal,
      label: '3º Lugar',
      cardBorder: 'border-zinc-200/80 dark:border-zinc-800',
    },
  } as const;

  const headingSubtitle =
    tab === 'league'
      ? 'Liga TRI (Mês Atual)'
      : tab === 'volume'
      ? 'Maior Volume de Questões'
      : 'Maior XP Acumulado';

  return (
    <section aria-labelledby="top-leaders-heading" className="space-y-3">
      <div className="flex items-center justify-between">
        <h2
          id="top-leaders-heading"
          className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
        >
          Liderança Nacional (Top 3)
        </h2>
        <span className="text-xs text-zinc-400">{headingSubtitle}</span>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:gap-4 md:grid-cols-3">
        {topThree.map((student, index) => {
          const position = (index + 1) as 1 | 2 | 3;
          const config = positionStyles[position];
          const IconComponent = config.icon;
          const initials = student.displayName
            .replace(/^@/, '')
            .split(/\s+/)
            .map((n) => n[0])
            .filter(Boolean)
            .slice(0, 2)
            .join('')
            .toUpperCase();

          const tierConfig = getLeagueTierById(student.leagueTier);

          return (
            <button
              key={student.userId}
              type="button"
              onClick={() => onSelectStudent?.(student.publicHandle)}
              className={cn(
                'relative flex flex-col justify-between rounded-2xl border p-4 text-left shadow-xs transition-all duration-200 hover:brightness-[0.99] sm:p-5',
                tab === 'league'
                  ? tierConfig.cardSurfaceClass
                  : cn('bg-white dark:bg-[#121215]', config.cardBorder),
                student.isCurrentUser && 'ring-2 ring-[var(--primary-color)]',
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-bold',
                    config.badgeBg,
                  )}
                >
                  <IconComponent className="size-3.5" aria-hidden="true" />
                  <span>{config.label}</span>
                </span>

                <div className="flex items-center gap-1.5">
                  {student.isCurrentUser && (
                    <Badge variant="theme" size="sm">
                      Você
                    </Badge>
                  )}
                  <LeagueMedalBadge tierId={student.leagueTier} size="sm" />
                </div>
              </div>

              <div className="mt-4 flex items-center gap-3">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-zinc-200 bg-zinc-100 font-heading text-xs font-bold text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
                  {initials}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-heading text-sm font-bold text-zinc-900 dark:text-zinc-100">
                    {student.displayName}
                  </p>
                  <p className="truncate text-xs text-zinc-500 dark:text-zinc-400">
                    {student.specialtyTarget || 'Residência Médica'}
                    {student.college ? ` • ${student.college}` : ''}
                  </p>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-3 gap-2 border-t border-zinc-100 pt-3 text-xs tabular-nums dark:border-zinc-800/80">
                {tab === 'league' ? (
                  <>
                    <div>
                      <span className="block text-[10px] uppercase text-zinc-400">Percentil</span>
                      <span className="font-bold text-zinc-900 dark:text-zinc-100">
                        {student.formattedPercentile}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[10px] uppercase text-zinc-400">Score</span>
                      <span className="font-bold text-[var(--primary-color)]">
                        {decimal.format(student.leagueScore)}
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="block text-[10px] uppercase text-zinc-400">Acertos</span>
                      <span className="font-semibold text-zinc-700 dark:text-zinc-300">
                        {decimal.format(student.accuracy)}%
                      </span>
                    </div>
                  </>
                ) : tab === 'volume' ? (
                  <>
                    <div>
                      <span className="block text-[10px] uppercase text-zinc-400">Mês</span>
                      <span className="font-bold text-[var(--primary-color)]">
                        {integer.format(student.monthVolumeAnswered)}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[10px] uppercase text-zinc-400">Total</span>
                      <span className="font-bold text-zinc-900 dark:text-zinc-100">
                        {integer.format(student.totalVolumeAnswered)}
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="block text-[10px] uppercase text-zinc-400">Acertos</span>
                      <span className="font-semibold text-zinc-700 dark:text-zinc-300">
                        {decimal.format(student.accuracy)}%
                      </span>
                    </div>
                  </>
                ) : (
                  <>
                    <div>
                      <span className="block text-[10px] uppercase text-zinc-400">XP</span>
                      <span className="font-bold text-[var(--primary-color)]">
                        {integer.format(student.xp)}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[10px] uppercase text-zinc-400">Nível</span>
                      <span className="font-bold text-zinc-900 dark:text-zinc-100">
                        {student.level}
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="block text-[10px] uppercase text-zinc-400">Questões</span>
                      <span className="font-semibold text-zinc-700 dark:text-zinc-300">
                        {integer.format(student.totalVolumeAnswered)}
                      </span>
                    </div>
                  </>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
