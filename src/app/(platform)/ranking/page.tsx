'use client';

import { useEffect, useRef, useState } from 'react';
import { Trophy } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { PageContainer } from '@/components/ui/PageContainer';
import { PageHeader } from '@/components/ui/PageHeader';
import { OfficialRanking } from '@/components/OfficialRanking';
import { useAuth } from '@/context/AuthContext';
import { useStudentData } from '@/context/StudentDataContext';
import type { LeagueTierId } from '@/config/leagueConfig';
import type { LeaderboardResponse, RankingModality, RankingTab } from '@/types/ranking';
import { RANKING_PERCENTILE_EVENT, rankingPercentileStorageKey } from '@/utils/rankingPercentileCache';

const PAGE_SIZE = 25;
const MAX_CACHED_SCOPES = 8;

interface Selection {
  tab: RankingTab;
  modalidade: RankingModality | '';
  tierFilter: LeagueTierId | '';
  offset: number;
  revision: number;
  refresh: boolean;
}

interface RankingState {
  scopes: Map<string, LeaderboardResponse>;
  latest: { data: LeaderboardResponse; filterKey: string } | null;
  completedRequest: string | null;
  error: boolean;
}

function StudentRanking({ userId }: { userId: string }) {
  const { performanceFilters } = useStudentData();
  const [selection, setSelection] = useState<Selection>({
    tab: 'league',
    modalidade: '',
    tierFilter: '',
    offset: 0,
    revision: 0,
    refresh: false,
  });
  const [state, setState] = useState<RankingState>(() => ({
    scopes: new Map(),
    latest: null,
    completedRequest: null,
    error: false,
  }));
  const queryCacheRef = useRef<Map<string, LeaderboardResponse>>(new Map());

  const filters = new URLSearchParams({ limit: String(PAGE_SIZE), platformScores: 'false' });
  const banca = performanceFilters.banca === 'Todas' ? '' : performanceFilters.banca;
  const institutions = performanceFilters.institutions.slice(0, 15);
  if (banca) filters.set('banca', banca);
  for (const institution of institutions) filters.append('institution', institution);
  if (selection.modalidade) filters.set('modalidade', selection.modalidade);
  const filterKey = filters.toString();
  filters.set('tab', selection.tab);
  if (selection.tab === 'league' && selection.tierFilter) filters.set('tier', selection.tierFilter);
  const scopeKey = filters.toString();
  filters.set('offset', String(selection.offset));
  if (selection.refresh) filters.set('refresh', 'true');
  const query = filters.toString();
  const requestKey = `${query}:${selection.revision}`;

  useEffect(() => {
    const cachedResponse = !selection.refresh ? queryCacheRef.current.get(query) : undefined;
    if (cachedResponse) {
      setState((previous) => {
        const scopes = new Map(previous.scopes);
        scopes.delete(scopeKey);
        scopes.set(scopeKey, cachedResponse);
        return { scopes, latest: { data: cachedResponse, filterKey }, completedRequest: requestKey, error: false };
      });
      return;
    }

    const controller = new AbortController();
    async function loadRanking() {
      try {
        const response = await fetch(`/api/ranking?${query}`, { signal: controller.signal });
        if (!response.ok) throw new Error('Ranking indisponível.');
        const data: LeaderboardResponse = await response.json();
        if (controller.signal.aborted) return;
        if (!data.success) throw new Error('Ranking indisponível.');

        queryCacheRef.current.set(query, data);
        if (queryCacheRef.current.size > MAX_CACHED_SCOPES * 2) {
          const oldest = queryCacheRef.current.keys().next().value;
          if (oldest) queryCacheRef.current.delete(oldest);
        }

        setState((previous) => {
          const scopes = new Map(previous.scopes);
          scopes.delete(scopeKey);
          scopes.set(scopeKey, data);
          const oldestScope = scopes.keys().next().value;
          if (scopes.size > MAX_CACHED_SCOPES && oldestScope) scopes.delete(oldestScope);
          return { scopes, latest: { data, filterKey }, completedRequest: requestKey, error: false };
        });

        try {
          const key = rankingPercentileStorageKey(userId);
          if (data.currentUser) localStorage.setItem(key, String(data.currentUser.percentile));
          else localStorage.removeItem(key);
          window.dispatchEvent(new Event(RANKING_PERCENTILE_EVENT));
        } catch {
          // Local storage indisponível
        }
      } catch {
        if (controller.signal.aborted) return;
        setState((previous) => ({ ...previous, completedRequest: requestKey, error: true }));
      }
    }
    void loadRanking();
    return () => controller.abort();
  }, [query, requestKey, scopeKey, filterKey, userId, selection.refresh]);

  function changeSelection(changes: Partial<Omit<Selection, 'revision'>>) {
    setSelection((previous) => ({ ...previous, refresh: false, ...changes, revision: previous.revision + 1 }));
  }

  const loading = state.completedRequest !== requestKey;
  const activeData = state.scopes.get(scopeKey);
  const counts = activeData ?? (state.latest?.filterKey === filterKey ? state.latest.data : undefined);

  return (
    <OfficialRanking
      data={activeData}
      summary={state.latest?.data}
      counts={counts}
      tab={selection.tab}
      modalidade={selection.modalidade}
      tierFilter={selection.tierFilter}
      loading={loading}
      error={state.error}
      onTabChange={(tab) => changeSelection({ tab, tierFilter: '', offset: 0 })}
      onModalityChange={(modalidade) => changeSelection({ modalidade, offset: 0 })}
      onTierChange={(tierFilter) => changeSelection({ tierFilter, offset: 0 })}
      onPageChange={(offset) => changeSelection({ offset })}
      onRefresh={() => changeSelection({ refresh: true })}
    />
  );
}

export default function RankingPage() {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return (
      <PageContainer>
        <PageHeader
          title="Ranking"
          icon={<Trophy className="size-5" strokeWidth={1.75} />}
        />
      </PageContainer>
    );
  }

  if (!user) {
    return (
      <PageContainer>
        <Card className="p-5 text-center">
          <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
            Faça login na plataforma para acessar a Liga Nacional e o Ranking.
          </p>
        </Card>
      </PageContainer>
    );
  }

  return (
    <PageContainer>
      <StudentRanking userId={user.id} />
    </PageContainer>
  );
}
