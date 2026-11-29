'use client';

import React from 'react';
import { ChevronRight } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { cn } from '@/components/ui/cn';
import type { LeaderboardStudent, RankingTab } from '@/types/ranking';
import { LeagueMedalBadge } from './LeagueMedalBadge';
import { RankingPodiumOlympian } from './RankingPodiumOlympian';

export { RankingPodiumOlympian as RankingPodium };

const integer = new Intl.NumberFormat('pt-BR');
const decimal = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

const listGrid =
  'grid grid-cols-[2.5rem_minmax(0,1fr)_auto_1.25rem] items-center gap-2 px-3.5 py-3 sm:gap-4 sm:px-5 md:grid-cols-[3.25rem_minmax(0,1.7fr)_7.5rem_5.5rem_5.5rem_5.5rem_1.25rem]';

export function CandidateIdentity({ student }: { student: LeaderboardStudent }) {
  return (
    <div className="min-w-0 space-y-0.5">
      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
        <span className="truncate font-heading text-sm font-bold text-zinc-900 dark:text-zinc-100">
          {student.displayName}
        </span>
        {student.isCurrentUser && (
          <Badge variant="theme" size="sm" className="font-semibold">
            Você
          </Badge>
        )}
      </div>
      <p className="truncate text-xs text-zinc-500 dark:text-zinc-400">
        {student.specialtyTarget ? `${student.specialtyTarget} • ` : ''}
        {student.bancaFoco || 'Todas as Bancas'}
        {student.college ? ` • ${student.college}` : ''}
      </p>
    </div>
  );
}

interface RankingCandidateListProps {
  candidates: LeaderboardStudent[];
  tab: RankingTab;
  onSelectStudent?: (publicHandle: string) => void;
}

export function RankingCandidateList({ candidates, tab, onSelectStudent }: RankingCandidateListProps) {
  if (candidates.length === 0) return null;

  return (
    <section aria-labelledby="ranking-list-heading" className="space-y-3">
      <div className="flex items-center justify-between">
        <h2
          id="ranking-list-heading"
          className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
        >
          Classificação Geral de Candidatos
        </h2>
        <span className="text-xs text-zinc-400">Clique em um candidato para ver o perfil</span>
      </div>

      <Card
        noPadding
        className="overflow-hidden rounded-2xl border border-zinc-200/80 bg-white shadow-xs dark:border-zinc-800 dark:bg-[#121215]"
      >
        <div
          aria-hidden="true"
          className={cn(
            listGrid,
            'hidden border-b border-zinc-200/80 bg-zinc-50/80 text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:border-zinc-800/80 dark:bg-zinc-900/60 dark:text-zinc-400 md:grid',
          )}
        >
          <span>Pos.</span>
          <span>Candidato</span>
          <span>Liga</span>
          <span>{tab === 'league' ? 'Percentil' : tab === 'volume' ? 'Mês' : 'XP'}</span>
          <span>{tab === 'league' ? 'Score' : tab === 'volume' ? 'Total' : 'Nível'}</span>
          <span>Acertos</span>
          <span className="sr-only">Perfil</span>
        </div>

        <ol role="list" start={candidates[0].rank} className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
          {candidates.map((student) => (
            <li
              key={student.userId}
              className={cn(
                'transition-colors',
                student.isCurrentUser
                  ? 'bg-[var(--accent-subtle)] shadow-[inset_3px_0_0_var(--primary-color)]'
                  : 'hover:bg-zinc-50/70 dark:hover:bg-zinc-900/40',
              )}
            >
              <button
                type="button"
                onClick={() => onSelectStudent?.(student.publicHandle)}
                className={cn(listGrid, 'w-full text-left')}
              >
                <span className="font-heading text-sm font-bold tabular-nums text-zinc-600 dark:text-zinc-400">
                  #{integer.format(student.rank)}
                </span>

                <CandidateIdentity student={student} />

                <div className="hidden md:block">
                  <LeagueMedalBadge tierId={student.leagueTier} size="sm" />
                </div>

                {/* Coluna principal (visível em mobile também) */}
                <div className="text-right md:text-left tabular-nums">
                  {tab === 'league' ? (
                    <>
                      <span className="block font-heading text-sm font-bold text-zinc-900 dark:text-zinc-100">
                        {student.formattedPercentile}
                      </span>
                      <span className="block text-[11px] text-zinc-500 md:hidden">
                        Score {decimal.format(student.leagueScore)}
                      </span>
                    </>
                  ) : tab === 'volume' ? (
                    <span className="font-heading text-sm font-bold text-zinc-900 dark:text-zinc-100">
                      {integer.format(student.monthVolumeAnswered)}
                    </span>
                  ) : (
                    <span className="font-heading text-sm font-bold text-zinc-900 dark:text-zinc-100">
                      {integer.format(student.xp)}
                    </span>
                  )}
                </div>

                <span className="hidden font-semibold tabular-nums text-[var(--primary-color)] md:block text-sm">
                  {tab === 'league'
                    ? decimal.format(student.leagueScore)
                    : tab === 'volume'
                    ? integer.format(student.totalVolumeAnswered)
                    : `Nv. ${student.level}`}
                </span>

                <span className="hidden text-sm font-medium tabular-nums text-zinc-700 dark:text-zinc-300 md:block">
                  {decimal.format(student.accuracy)}%
                </span>

                <ChevronRight className="size-4 text-zinc-400" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ol>
      </Card>
    </section>
  );
}
