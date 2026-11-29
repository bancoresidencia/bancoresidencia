'use client';

import React, { useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { ArrowLeft, ArrowRight, RefreshCw, Trophy, Calendar } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { PageHeader } from '@/components/ui/PageHeader';
import { Select } from '@/components/ui/Select';
import { Skeleton } from '@/components/ui/Skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/Tabs';
import { CandidateIdentityCard } from '@/components/ranking/CandidateIdentityCard';
import { RankingPodiumOlympian } from '@/components/ranking/RankingPodiumOlympian';
import { RankingCandidateList } from '@/components/ranking/RankingStandings';
import { StudentEvolutionDrawer } from '@/components/ranking/StudentEvolutionDrawer';
import { PublicStudentProfileDrawer } from '@/components/ranking/PublicStudentProfileDrawer';
import { RANKED_LEAGUE_TIERS, type LeagueTierId } from '@/config/leagueConfig';
import { RANKING_MODALITIES, RANKING_TABS } from '@/types/ranking';
import type { LeaderboardResponse, RankingModality, RankingTab } from '@/types/ranking';

const integer = new Intl.NumberFormat('pt-BR');
const dateTime = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

const tabLabels: Record<RankingTab, string> = {
  league: 'Liga TRI (Mês)',
  volume: 'Ranking de Volume',
  xp: 'Ranking de XP',
};

const scopeNotes: Record<RankingTab, string> = {
  league: 'Classificação mensal dinâmica (TRI v4.1) a partir de 150 questões válidas no mês. Placar provisório até a virada do mês.',
  volume: 'Classificação independente por volume total de questões resolvidas (sem teto diário e fora da premiação da liga).',
  xp: 'Classificação por dedicação acumulada em questões, flashcards e leitura de materiais.',
};

interface OfficialRankingProps {
  data?: LeaderboardResponse;
  summary?: LeaderboardResponse;
  counts?: LeaderboardResponse;
  tab: RankingTab;
  modalidade: RankingModality | '';
  tierFilter: LeagueTierId | '';
  loading: boolean;
  error: boolean;
  onTabChange: (tab: RankingTab) => void;
  onModalityChange: (modality: RankingModality | '') => void;
  onTierChange: (tier: LeagueTierId | '') => void;
  onPageChange: (offset: number) => void;
  onRefresh: () => void;
}

function moveTabFocus(event: KeyboardEvent<HTMLDivElement>) {
  if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
  const tabs = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
  const index = tabs.findIndex((button) => button === document.activeElement);
  if (index < 0) return;
  event.preventDefault();

  let next = index;
  if (event.key === 'Home') next = 0;
  if (event.key === 'End') next = tabs.length - 1;
  if (event.key === 'ArrowRight') next = (index + 1) % tabs.length;
  if (event.key === 'ArrowLeft') next = (index + tabs.length - 1) % tabs.length;
  tabs[next]?.focus();
}

function RankingPagination({
  data,
  loading,
  onPageChange,
}: {
  data: LeaderboardResponse;
  loading: boolean;
  onPageChange: (offset: number) => void;
}) {
  if (data.scopeTotal <= data.limit && data.offset === 0) return null;
  const end = Math.min(data.offset + data.limit, data.scopeTotal);
  const start = Math.max(4, data.offset + 1);
  const previousOffset = Math.max(
    0,
    Math.min(data.offset - data.limit, Math.floor((data.scopeTotal - 1) / data.limit) * data.limit),
  );
  const range =
    start === end
      ? `Posição ${integer.format(start)}`
      : `Posições ${integer.format(start)}–${integer.format(end)}`;

  return (
    <nav aria-label="Páginas do ranking" className="flex flex-wrap items-center justify-between gap-3 pt-2">
      <p aria-live="polite" className="text-xs tabular-nums text-zinc-600 dark:text-zinc-400">
        {start <= end ? `${range} de ${integer.format(data.scopeTotal)}` : `${integer.format(data.scopeTotal)} candidatos`}
      </p>
      <div className="flex gap-2">
        <Button
          variant="outline"
          size="icon"
          className="min-h-9 min-w-9 motion-reduce:transition-none"
          aria-label="Página anterior"
          aria-disabled={loading || data.offset === 0}
          onClick={() => {
            if (!loading && data.offset > 0) onPageChange(previousOffset);
          }}
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
        </Button>
        <Button
          variant="outline"
          size="icon"
          className="min-h-9 min-w-9 motion-reduce:transition-none"
          aria-label="Próxima página"
          aria-disabled={loading || end >= data.scopeTotal}
          onClick={() => {
            if (!loading && end < data.scopeTotal) onPageChange(data.offset + data.limit);
          }}
        >
          <ArrowRight className="size-4" aria-hidden="true" />
        </Button>
      </div>
    </nav>
  );
}

export function OfficialRanking({
  data,
  summary,
  counts,
  tab,
  modalidade,
  tierFilter,
  loading,
  error,
  onTabChange,
  onModalityChange,
  onTierChange,
  onPageChange,
  onRefresh,
}: OfficialRankingProps) {
  const [focusedTab, setFocusedTab] = useState<RankingTab | null>(null);
  const [isEvolutionOpen, setIsEvolutionOpen] = useState(false);
  const [selectedProfileHandle, setSelectedProfileHandle] = useState<string | null>(null);
  const refreshButton = useRef<HTMLButtonElement>(null);

  const totals = counts
    ? {
        league: counts.eligibleCount,
        volume: counts.volumeCount,
        xp: counts.volumeCount,
      }
    : undefined;

  const rows = data?.candidates.filter((candidate) => candidate.rank > 3) ?? [];

  return (
    <div className="space-y-4 sm:space-y-6">
      <PageHeader
        title="Liga Nacional & Ranking"
        subtitle={
          summary
            ? `Placar provisório da Liga ${summary.leagueMonth} • fecha em ${summary.daysRemainingInMonth} ${
                summary.daysRemainingInMonth === 1 ? 'dia' : 'dias'
              }`
            : 'Classificação mensal dinâmica por Teoria de Resposta ao Item (TRI)'
        }
        icon={<Trophy className="size-5" strokeWidth={1.75} />}
        actions={
          <div className="flex items-center gap-2">
            {summary && (
              <span className="hidden items-center gap-1.5 rounded-lg border border-zinc-200/80 bg-zinc-50 px-2.5 py-1.5 text-xs font-medium tabular-nums text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400 sm:inline-flex">
                <Calendar className="size-3.5" aria-hidden="true" />
                Liga {summary.leagueMonth}
              </span>
            )}
            <Button
              ref={refreshButton}
              variant="outline"
              size="sm"
              className="min-h-9 gap-1.5 px-3 motion-reduce:transition-none"
              aria-label="Atualizar ranking"
              aria-disabled={loading}
              onClick={() => {
                if (!loading) onRefresh();
              }}
            >
              <RefreshCw className={`size-3.5 ${loading ? 'motion-safe:animate-spin' : ''}`} aria-hidden="true" />
              <span className="hidden sm:inline">Atualizar</span>
            </Button>
          </div>
        }
      />

      {summary ? (
        <CandidateIdentityCard
          summary={summary}
          data={data}
          tab={tab}
          loading={loading}
          onRefresh={onRefresh}
          onOpenEvolution={() => setIsEvolutionOpen(true)}
        />
      ) : (
        loading && <Skeleton variant="card" className="h-36 motion-reduce:animate-none" />
      )}

      {error && (
        <Card
          variant="flat"
          className="border-red-500/20 bg-red-50/50 p-4 text-sm text-red-900 dark:border-red-500/30 dark:bg-red-950/20 dark:text-red-200"
          role="status"
        >
          <p className="font-bold">Não foi possível atualizar o ranking neste momento.</p>
          {data && (
            <p className="mt-0.5 text-xs">Exibindo último resultado em {dateTime.format(new Date(data.generatedAt))}.</p>
          )}
          <Button
            variant="outline"
            size="sm"
            className="mt-2.5 min-h-9"
            onClick={() => {
              refreshButton.current?.focus();
              onRefresh();
            }}
          >
            Tentar novamente
          </Button>
        </Card>
      )}

      <Tabs
        value={tab}
        onValueChange={(value) => {
          const next = RANKING_TABS.find((option) => option === value);
          if (next && next !== tab) onTabChange(next);
        }}
      >
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <TabsList
            aria-label="Classificação"
            className="grid min-w-0 grid-cols-3 rounded-xl bg-zinc-100 p-1 dark:bg-zinc-900 sm:inline-flex"
            onKeyDown={moveTabFocus}
            onBlur={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget)) setFocusedTab(null);
            }}
          >
            {RANKING_TABS.map((option) => (
              <TabsTrigger
                key={option}
                id={`ranking-tab-${option}`}
                value={option}
                className="min-h-9 min-w-0 flex-wrap gap-x-1.5 px-3 text-xs font-semibold tabular-nums"
                aria-controls="ranking-results"
                tabIndex={(focusedTab ?? tab) === option ? 0 : -1}
                onFocus={() => setFocusedTab(option)}
              >
                <span>{tabLabels[option]}</span>
                {totals && totals[option] !== undefined && (
                  <span className="font-normal text-zinc-500 dark:text-zinc-400">
                    ({integer.format(totals[option])})
                  </span>
                )}
              </TabsTrigger>
            ))}
          </TabsList>

          <div className="flex flex-wrap items-center gap-2">
            {tab === 'league' && (
              <Select
                value={tierFilter}
                onChange={(event) => onTierChange((event.target.value as LeagueTierId | '') || '')}
                aria-label="Filtrar por liga"
                className="min-w-[155px]"
              >
                <option value="">Todas as Ligas</option>
                {[...RANKED_LEAGUE_TIERS].reverse().map((tier) => (
                  <option key={tier.id} value={tier.id}>
                    {tier.name} ({tier.rangeLabel})
                  </option>
                ))}
              </Select>
            )}

            <Select
              value={modalidade}
              onChange={(event) =>
                onModalityChange(RANKING_MODALITIES.find((option) => option === event.target.value) ?? '')
              }
              aria-label="Filtrar por modalidade"
              className="min-w-[175px]"
            >
              <option value="">Todas as Modalidades</option>
              {RANKING_MODALITIES.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </Select>
          </div>
        </div>

        <p className="mt-2.5 text-xs text-zinc-500 dark:text-zinc-400">{scopeNotes[tab]}</p>

        <TabsContent value={tab} id="ranking-results" className="mt-4 space-y-5">
          {loading && !data ? (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                <Skeleton variant="card" className="h-44" />
                <Skeleton variant="card" className="h-44" />
                <Skeleton variant="card" className="h-44" />
              </div>
              <Skeleton variant="card" className="h-64" />
            </div>
          ) : data && data.scopeTotal > 0 ? (
            <>
              {data.offset === 0 && (
                <RankingPodiumOlympian
                  leaders={data.leaders}
                  tab={tab}
                  onSelectStudent={setSelectedProfileHandle}
                />
              )}
              <RankingCandidateList
                candidates={data.offset === 0 ? rows : data.candidates}
                tab={tab}
                onSelectStudent={setSelectedProfileHandle}
              />
              <RankingPagination data={data} loading={loading} onPageChange={onPageChange} />
            </>
          ) : (
            <Card className="rounded-2xl border border-zinc-200/80 p-6 text-center dark:border-zinc-800">
              <p className="font-semibold text-zinc-800 dark:text-zinc-200">
                Nenhum candidato encontrado neste recorte.
              </p>
              <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                Ajuste os filtros de liga ou modalidade para visualizar a classificação geral.
              </p>
            </Card>
          )}
        </TabsContent>
      </Tabs>

      <StudentEvolutionDrawer
        isOpen={isEvolutionOpen}
        onClose={() => setIsEvolutionOpen(false)}
        history={summary?.history ?? []}
        studentName={summary?.currentUser?.displayName || 'Você'}
      />

      <PublicStudentProfileDrawer
        publicHandle={selectedProfileHandle}
        onClose={() => setSelectedProfileHandle(null)}
      />
    </div>
  );
}
