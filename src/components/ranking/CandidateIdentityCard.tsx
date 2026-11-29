'use client';

import React from 'react';
import { RefreshCw, TrendingUp, Target, Building2, Stethoscope, EyeOff, Shield } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { cn } from '@/components/ui/cn';
import { getLeagueTierById } from '@/config/leagueConfig';
import type { LeaderboardResponse, RankingTab } from '@/types/ranking';
import { getLevelProgress } from '@/utils/xpModel';
import { EvaluationNeutralBadge, LeagueMedalBadge, LeagueMedalIcon } from './LeagueMedalBadge';
import { LeaguePillarsCard } from './LeaguePillarsCard';

const integer = new Intl.NumberFormat('pt-BR');

interface CandidateIdentityCardProps {
  summary: LeaderboardResponse;
  data?: LeaderboardResponse;
  tab: RankingTab;
  loading: boolean;
  onRefresh: () => void;
  onOpenEvolution: () => void;
}

export function CandidateIdentityCard({
  summary,
  data,
  tab,
  loading,
  onRefresh,
  onOpenEvolution,
}: CandidateIdentityCardProps) {
  const student = summary.currentUser;
  const progress = summary.currentUserProgress;
  const scopeRank = data?.currentScopeRank;
  const levelData = getLevelProgress(progress.totalXP);

  const isUnderEvaluation =
    progress.integrityStatus === 'quarantined' ||
    progress.integrityStatus === 'suspended_month' ||
    progress.integrityStatus === 'suspended_permanent';
  const isPrivateMode = progress.rankingOptOut;
  const isUnranked = !student && !isUnderEvaluation && !isPrivateMode;

  const displayName = student?.displayName || 'Dr(a). Candidato(a)';
  const initials = displayName
    .replace(/^@/, '')
    .split(/\s+/)
    .map((n) => n[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase() || 'DR';

  const scoreToShow = student ? student.leagueScore : progress.privateLeagueScore;
  const percentileLabel = student
    ? student.formattedPercentile
    : progress.privateEstimatedPercentile !== null
    ? progress.privateEstimatedPercentile.toFixed(1).replace('.', ',')
    : '—';
  const componentsToShow = student?.components ?? progress.privateComponents;

  const activeTier = getLeagueTierById(
    isUnderEvaluation || isPrivateMode ? 'unranked' : (student?.leagueTier ?? progress.leagueTier ?? 'unranked'),
  );

  return (
    <Card
      className={cn(
        'rounded-2xl border p-4 shadow-xs transition-all duration-200 sm:p-5 space-y-4',
        activeTier.cardSurfaceClass,
      )}
    >
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between lg:gap-6">
        {/* Esquerda: Identidade, Medalha da Liga e Metadados */}
        <div className="flex min-w-0 items-start gap-3.5 sm:items-center sm:gap-4">
          {student?.avatarUrl ? (
            <img
              src={student.avatarUrl}
              alt={displayName}
              className={cn(
                'size-14 shrink-0 rounded-2xl border-2 object-cover shadow-sm sm:size-16',
                activeTier.avatarSurfaceClass,
              )}
            />
          ) : (
            <div
              className={cn(
                'flex size-14 shrink-0 items-center justify-center rounded-2xl border-2 font-heading text-lg font-black shadow-sm sm:size-16 sm:text-xl',
                activeTier.avatarSurfaceClass,
              )}
            >
              {initials}
            </div>
          )}

          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="truncate font-heading text-base font-bold tracking-tight text-zinc-900 dark:text-zinc-100 sm:text-lg">
                {displayName}
              </h2>

              {isUnderEvaluation ? (
                <EvaluationNeutralBadge />
              ) : isPrivateMode ? (
                <Badge variant="outline" size="sm" className="gap-1 font-medium text-zinc-600 dark:text-zinc-400">
                  <EyeOff className="size-3" aria-hidden="true" />
                  Modo Privado
                </Badge>
              ) : (
                <LeagueMedalBadge tierId={student?.leagueTier ?? 'unranked'} size="sm" />
              )}

              <Badge variant="outline" size="sm" className="font-mono text-zinc-600 dark:text-zinc-400">
                Nível {levelData.currentLevel}
              </Badge>
            </div>

            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-zinc-600 dark:text-zinc-400">
              {student?.specialtyTarget ? (
                <span className="flex items-center gap-1 font-medium text-zinc-800 dark:text-zinc-200">
                  <Stethoscope className="size-3.5 text-zinc-400 dark:text-zinc-500" />
                  {student.specialtyTarget}
                </span>
              ) : (
                <span className="text-zinc-500">Liga {summary.leagueMonth}</span>
              )}

              <span className="text-zinc-300 dark:text-zinc-700">•</span>

              <span className="flex items-center gap-1">
                <Target className="size-3.5 text-zinc-400 dark:text-zinc-500" />
                Foco: {student?.bancaFoco || 'Todas as Bancas'}
              </span>

              {student?.college && (
                <>
                  <span className="text-zinc-300 dark:text-zinc-700">•</span>
                  <span className="flex items-center gap-1">
                    <Building2 className="size-3.5 text-zinc-400 dark:text-zinc-500" />
                    {student.college}
                  </span>
                </>
              )}
            </div>

            {/* Status da Posição / Progresso / Avaliação / Privacidade */}
            {isUnderEvaluation ? (
              <p className="flex items-center gap-1.5 pt-0.5 text-xs text-zinc-600 dark:text-zinc-400">
                <Shield className="size-3.5 shrink-0 text-zinc-500" />
                <span>
                  Status: <strong className="text-zinc-800 dark:text-zinc-200">Em avaliação</strong>. Seu rendimento
                  pessoal permanece disponível normalmente enquanto sua classificação na liga passa por revisão.
                </span>
              </p>
            ) : isPrivateMode ? (
              <p className="pt-0.5 text-xs text-zinc-600 dark:text-zinc-400">
                Seus dados estão ocultos dos rankings públicos. Você continua acompanhando seu rendimento individual abaixo.
              </p>
            ) : student ? (
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 pt-0.5 text-xs text-zinc-600 dark:text-zinc-400 sm:text-sm">
                <span className="inline-flex items-center gap-1">
                  <LeagueMedalIcon tierId={student.leagueTier} className="size-4.5" />
                  <span>Liga {activeTier.name}</span>
                </span>
                <span className="text-zinc-300 dark:text-zinc-700">•</span>
                <span>
                  Posição:{' '}
                  <strong className="font-heading font-black tabular-nums text-[var(--primary-color)]">
                    #{integer.format(student.rank)}
                  </strong>
                  <span className="text-xs text-zinc-500 dark:text-zinc-400">
                    {' '}de {integer.format(summary.globalTotalCandidates)}
                  </span>
                </span>

                {scopeRank && tab !== 'league' && (
                  <span className="text-xs text-zinc-500 dark:text-zinc-400">
                    • #{integer.format(scopeRank)} na aba atual
                  </span>
                )}
              </div>
            ) : isUnranked ? (
              <div className="pt-1">
                <p className="text-xs font-medium text-amber-700 dark:text-amber-400">
                  Não classificado: faltam {progress.missingForLeague}{' '}
                  {progress.missingForLeague === 1 ? 'questão válida' : 'questões válidas'} neste mês para entrar na Liga
                  (mínimo {progress.minMonthAnswers}).
                </p>
                <div className="mt-1.5 h-1.5 w-52 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
                  <div
                    className="h-full rounded-full bg-amber-500 transition-all duration-300"
                    style={{
                      width: `${Math.min(100, Math.max(4, (progress.monthValidAnswers / progress.minMonthAnswers) * 100))}%`,
                    }}
                  />
                </div>
              </div>
            ) : null}
          </div>
        </div>

        {/* Direita: Percentil 0,0-100,0 + Score + Ações */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-100 pt-3 dark:border-zinc-800/80 sm:flex-nowrap lg:border-t-0 lg:pt-0">
          <div className="flex items-center gap-2.5">
            <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/80 px-3.5 py-2 text-right dark:border-zinc-800 dark:bg-zinc-900/50">
              <span className="block text-[10px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                {student ? 'Percentil' : 'Ref. Privada'}
              </span>
              <span className="font-heading text-2xl font-black tracking-tight tabular-nums text-zinc-900 dark:text-zinc-50">
                {percentileLabel}
              </span>
            </div>

            <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/80 px-3.5 py-2 text-right dark:border-zinc-800 dark:bg-zinc-900/50">
              <span className="block text-[10px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                Score
              </span>
              <span className="font-heading text-2xl font-black tracking-tight tabular-nums text-[var(--primary-color)]">
                {scoreToShow.toFixed(1).replace('.', ',')}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={onOpenEvolution}
              className="min-h-9 gap-1.5 font-medium"
            >
              <TrendingUp className="size-3.5 text-[var(--primary-color)]" />
              <span>Evolução</span>
            </Button>

            <Button
              variant="outline"
              size="sm"
              onClick={onRefresh}
              aria-label="Atualizar dados do ranking"
              className="min-h-9 gap-1 px-2.5 text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
            >
              <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Atualizar</span>
            </Button>
          </div>
        </div>
      </div>

      {/* Painel simplificado dos 3 pilares */}
      <LeaguePillarsCard components={componentsToShow} compact accentColor={activeTier.color} />
    </Card>
  );
}
