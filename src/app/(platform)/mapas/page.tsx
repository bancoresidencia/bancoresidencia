'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Compass,
  Layers,
  Flame,
  GitCompare,
  Lock,
  CalendarRange
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useSubscription } from '@/context/SubscriptionContext';
import {
  PageContainer,
  PageHeader,
  Card,
  Select,
  Button,
  Callout,
  Tabs,
  TabsList,
  TabsTrigger
} from '@/components/ui';
import {
  InstitutionPicker,
  resolveDefaultInstitutionKey
} from '@/components/mapas/InstitutionPicker';
import { TaxonomyExplorerPanel } from '@/components/mapas/TaxonomyExplorerPanel';
import { HeatmapRankingPanel } from '@/components/mapas/HeatmapRankingPanel';
import { InstitutionSimilarityPanel } from '@/components/mapas/InstitutionSimilarityPanel';
import {
  RECURRENCE_MODALIDADES,
  type InstitutionSimilarityPayload,
  type RecurrenceChildrenPayload,
  type RecurrenceModalidade,
  type RecurrenceOverviewPayload,
  type SimilarityComparisonLevel,
  type TaxonomyLevel,
  type TaxonomyNodeRecord
} from '@/types/recurrenceMap';

type MapasSubTab = 'explorer' | 'heatmap' | 'similarity';
type PeriodPreset = 'all' | '3y' | '5y' | 'custom';

export default function MapasPage() {
  const { user, isAdmin } = useAuth();
  const { plan, isSubscriptionExpired, openUpgradeModal } = useSubscription();
  const hasAccess = isAdmin || ((plan === 'pro' || plan === 'premium') && !isSubscriptionExpired);

  const [activeSubTab, setActiveSubTab] = useState<MapasSubTab>('explorer');
  const [institutionKey, setInstitutionKey] = useState<string>('');
  const [modalidade, setModalidade] = useState<RecurrenceModalidade>('Acesso Direto');

  const [periodPreset, setPeriodPreset] = useState<PeriodPreset>('all');
  const [customYearFrom, setCustomYearFrom] = useState<string>('');
  const [customYearTo, setCustomYearTo] = useState<string>('');

  const [overview, setOverview] = useState<RecurrenceOverviewPayload | null>(null);
  const [explorerData, setExplorerData] = useState<RecurrenceChildrenPayload | null>(null);
  const [parentKey, setParentKey] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [debouncedSearch, setDebouncedSearch] = useState<string>('');
  const [viewMode, setViewMode] = useState<'cards' | 'list'>('cards');

  const [heatmapLevel, setHeatmapLevel] = useState<TaxonomyLevel>(2);
  const [heatmapData, setHeatmapData] = useState<RecurrenceChildrenPayload | null>(null);

  const [simLevel, setSimLevel] = useState<SimilarityComparisonLevel>(2);
  const [simData, setSimData] = useState<InstitutionSimilarityPayload | null>(null);

  const [isLoadingExplorer, setIsLoadingExplorer] = useState<boolean>(false);
  const [isLoadingHeatmap, setIsLoadingHeatmap] = useState<boolean>(false);
  const [isLoadingSim, setIsLoadingSim] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const currentYear = new Date().getFullYear();

  const { yearFrom, yearTo } = useMemo(() => {
    if (periodPreset === '3y') {
      return { yearFrom: currentYear - 2, yearTo: currentYear };
    }
    if (periodPreset === '5y') {
      return { yearFrom: currentYear - 4, yearTo: currentYear };
    }
    if (periodPreset === 'custom') {
      const parsedFrom = Number.parseInt(customYearFrom, 10);
      const parsedTo = Number.parseInt(customYearTo, 10);
      return {
        yearFrom: Number.isFinite(parsedFrom) ? parsedFrom : null,
        yearTo: Number.isFinite(parsedTo) ? parsedTo : null
      };
    }
    return { yearFrom: null, yearTo: null };
  }, [periodPreset, customYearFrom, customYearTo, currentYear]);

  const effectiveInstitution = institutionKey || 'ENARE / ENAMED';

  const buildScopeParams = useCallback(() => {
    const params = new URLSearchParams();
    params.set('scope', 'institution');
    params.set('institution', effectiveInstitution);
    params.set('modalidade', modalidade);
    if (yearFrom !== null) params.set('yearFrom', String(yearFrom));
    if (yearTo !== null) params.set('yearTo', String(yearTo));
    return params;
  }, [effectiveInstitution, modalidade, yearFrom, yearTo]);

  useEffect(() => {
    if (!hasAccess) return;
    let cancelled = false;
    setErrorMsg(null);

    const params = buildScopeParams();
    fetch(`/api/mapas/overview?${params.toString()}`)
      .then((res) => res.json())
      .then((json) => {
        if (cancelled) return;
        if (!json.success) {
          setErrorMsg(json.error || 'Erro ao carregar mapa da prova.');
          return;
        }
        const payload = json.data as RecurrenceOverviewPayload;
        setOverview(payload);

        if (!institutionKey && payload.availableInstitutions.length > 0) {
          const resolvedDefault = resolveDefaultInstitutionKey(
            payload.availableInstitutions,
            user?.targetExamName
          );
          if (resolvedDefault !== effectiveInstitution) {
            setInstitutionKey(resolvedDefault);
          } else {
            setInstitutionKey(resolvedDefault);
          }
        }
      })
      .catch(() => {
        if (!cancelled) setErrorMsg('Falha de conexão ao carregar o Mapa de Recorrência.');
      });

    return () => {
      cancelled = true;
    };
  }, [hasAccess, buildScopeParams, institutionKey, effectiveInstitution, user?.targetExamName]);

  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (trimmed.length === 0) {
      setDebouncedSearch('');
      return;
    }
    const timer = setTimeout(() => {
      setDebouncedSearch(trimmed);
    }, 280);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  useEffect(() => {
    if (!hasAccess || activeSubTab !== 'explorer') return;
    const controller = new AbortController();
    setIsLoadingExplorer(true);

    const params = buildScopeParams();
    if (debouncedSearch.length >= 2) {
      params.set('search', debouncedSearch);
    } else if (parentKey) {
      params.set('parentKey', parentKey);
    } else {
      params.set('level', '1');
    }

    fetch(`/api/mapas/nodes?${params.toString()}`, { signal: controller.signal })
      .then((res) => res.json())
      .then((json) => {
        if (!controller.signal.aborted && json.success) {
          setExplorerData(json.data as RecurrenceChildrenPayload);
        }
      })
      .catch(() => {
        // Ignora abortos de digitação rápida
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoadingExplorer(false);
      });

    return () => {
      controller.abort();
    };
  }, [hasAccess, activeSubTab, parentKey, debouncedSearch, buildScopeParams]);

  useEffect(() => {
    if (!hasAccess || activeSubTab !== 'heatmap') return;
    let cancelled = false;
    setIsLoadingHeatmap(true);

    const params = buildScopeParams();
    params.set('level', String(heatmapLevel));
    params.set('limit', '120');

    fetch(`/api/mapas/nodes?${params.toString()}`)
      .then((res) => res.json())
      .then((json) => {
        if (cancelled) return;
        if (json.success) setHeatmapData(json.data as RecurrenceChildrenPayload);
      })
      .finally(() => {
        if (!cancelled) setIsLoadingHeatmap(false);
      });

    return () => {
      cancelled = true;
    };
  }, [hasAccess, activeSubTab, heatmapLevel, buildScopeParams]);

  useEffect(() => {
    if (!hasAccess || activeSubTab !== 'similarity' || !effectiveInstitution) return;
    let cancelled = false;
    setIsLoadingSim(true);

    const params = new URLSearchParams();
    params.set('institution', effectiveInstitution);
    params.set('modalidade', modalidade);
    params.set('level', String(simLevel));

    fetch(`/api/mapas/similarity?${params.toString()}`)
      .then((res) => res.json())
      .then((json) => {
        if (cancelled) return;
        if (json.success) setSimData(json.data as InstitutionSimilarityPayload);
      })
      .finally(() => {
        if (!cancelled) setIsLoadingSim(false);
      });

    return () => {
      cancelled = true;
    };
  }, [hasAccess, activeSubTab, effectiveInstitution, modalidade, simLevel]);

  const snapshot = overview?.snapshot ?? null;
  const selectableYears = useMemo(() => {
    const min = snapshot?.yearMin ?? 2015;
    const max = snapshot?.yearMax ?? currentYear;
    const list: number[] = [];
    for (let y = max; y >= min; y -= 1) {
      list.push(y);
    }
    return list;
  }, [snapshot?.yearMin, snapshot?.yearMax, currentYear]);

  if (!hasAccess) {
    return (
      <PageContainer>
        <PageHeader
          title="Mapas de Recorrência"
          subtitle="Investigue exatamente o que mais cai na prova que você vai prestar"
          icon={<Compass className="w-5 h-5" strokeWidth={1.75} />}
        />
        <Card className="p-5 sm:p-6 max-w-2xl space-y-4">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-xl bg-[var(--accent-subtle)] text-[var(--primary-color)] shrink-0">
              <Lock className="w-5 h-5" strokeWidth={1.75} />
            </div>
            <div className="space-y-1">
              <h2 className="font-semibold text-base text-zinc-900 dark:text-zinc-100">
                Recurso exclusivo para assinantes Pro e Premium
              </h2>
              <p className="text-sm text-zinc-600 dark:text-zinc-400">
                Explore a recorrência real da sua prova-alvo em Especialidades, Temas, Focos,
                Subfocos e Sub-subfocos, mapa de calor e bancas com perfil semelhante.
              </p>
            </div>
          </div>
          <Button onClick={() => openUpgradeModal()}>Conhecer planos Pro e Premium</Button>
        </Card>
      </PageContainer>
    );
  }

  const hasCensusData = Boolean(snapshot && snapshot.totalQuestionsScanned > 0);
  const institutions = overview?.availableInstitutions ?? [];

  const handleNavigateNode = (node: TaxonomyNodeRecord) => {
    setSearchQuery('');
    setParentKey(node.nodeKey);
  };

  const handleNavigateRoot = () => {
    setSearchQuery('');
    setParentKey(null);
  };

  const handleSelectInstitution = (nextKey: string) => {
    setInstitutionKey(nextKey);
  };

  return (
    <PageContainer>
      <PageHeader
        title="Mapas de Recorrência"
        subtitle="Raio-X tático da sua prova-alvo em 5 níveis, mapa de calor por período e bancas similares"
        icon={<Compass className="w-5 h-5" strokeWidth={1.75} />}
      />

      {errorMsg && (
        <Callout variant="destructive" title="Erro ao carregar dados">
          {errorMsg}
        </Callout>
      )}

      {/* Painel de Seleção da Prova, Modalidade e Período de Análise */}
      <Card className="p-4 sm:p-5 space-y-4">
        <div className="space-y-1.5">
          <span className="ds-overline text-zinc-500 dark:text-zinc-400 block">
            Instituição / Prova-Alvo
          </span>
          <InstitutionPicker
            institutions={institutions}
            selectedKey={effectiveInstitution}
            selectedProfile={overview?.profile ?? null}
            onSelect={handleSelectInstitution}
          />
        </div>

        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 pt-3 border-t border-zinc-100 dark:border-zinc-800/80">
          {/* Período de Análise */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 dark:text-zinc-400 mr-1">
              <CalendarRange className="w-3.5 h-3.5" strokeWidth={1.75} />
              Período:
            </span>
            {(
              [
                { id: 'all', label: 'Todo o histórico' },
                { id: '5y', label: 'Últimos 5 anos' },
                { id: '3y', label: 'Últimos 3 anos' },
                { id: 'custom', label: 'Personalizado' }
              ] as const
            ).map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => setPeriodPreset(preset.id)}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors ${
                  periodPreset === preset.id
                    ? 'bg-[var(--primary-color)] text-[var(--primary-contrast)]'
                    : 'bg-zinc-100 dark:bg-zinc-800/80 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-700'
                }`}
              >
                {preset.label}
              </button>
            ))}

            {periodPreset === 'custom' && (
              <div className="flex items-center gap-1.5 ml-1">
                <Select
                  id="mapas-year-from"
                  name="yearFrom"
                  aria-label="Ano inicial"
                  value={customYearFrom}
                  onChange={(e) => setCustomYearFrom(e.target.value)}
                  className="text-base sm:text-xs w-24"
                >
                  <option value="">De</option>
                  {selectableYears.map((yr) => (
                    <option key={yr} value={String(yr)}>
                      {yr}
                    </option>
                  ))}
                </Select>
                <span className="text-xs text-zinc-400">–</span>
                <Select
                  id="mapas-year-to"
                  name="yearTo"
                  aria-label="Ano final"
                  value={customYearTo}
                  onChange={(e) => setCustomYearTo(e.target.value)}
                  className="text-base sm:text-xs w-24"
                >
                  <option value="">Até</option>
                  {selectableYears.map((yr) => (
                    <option key={yr} value={String(yr)}>
                      {yr}
                    </option>
                  ))}
                </Select>
              </div>
            )}
          </div>

          {/* Seletor de Modalidade (padrão Acesso Direto) */}
          <div className="flex items-center gap-2 shrink-0">
            <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              Modalidade:
            </span>
            <Select
              id="mapas-modalidade-select"
              name="modalidade"
              aria-label="Selecionar modalidade"
              value={modalidade}
              onChange={(e) => {
                setModalidade(e.target.value as RecurrenceModalidade);
                setInstitutionKey('');
              }}
              className="text-base sm:text-sm sm:w-52"
            >
              {RECURRENCE_MODALIDADES.map((mod) => (
                <option key={mod} value={mod}>
                  {mod === 'ALL' ? 'Todas as Modalidades' : mod}
                </option>
              ))}
            </Select>
          </div>
        </div>
      </Card>

      {/* Navegação Interna com Primitivos Oficiais Tabs / TabsList / TabsTrigger */}
      <Tabs
        value={activeSubTab}
        onValueChange={(v) => setActiveSubTab(v as MapasSubTab)}
        className="space-y-4"
      >
        <TabsList aria-label="Visões do Mapa de Recorrência">
          <TabsTrigger value="explorer" className="inline-flex items-center gap-1.5">
            <Layers className="w-4 h-4" strokeWidth={1.75} />
            Explorador (5 Níveis)
          </TabsTrigger>
          <TabsTrigger value="heatmap" className="inline-flex items-center gap-1.5">
            <Flame className="w-4 h-4" strokeWidth={1.75} />
            Mapa de Calor
          </TabsTrigger>
          <TabsTrigger value="similarity" className="inline-flex items-center gap-1.5">
            <GitCompare className="w-4 h-4" strokeWidth={1.75} />
            Similaridade entre Bancas
          </TabsTrigger>
        </TabsList>
      </Tabs>

      {activeSubTab === 'explorer' && (
        <TaxonomyExplorerPanel
          breadcrumbs={explorerData?.breadcrumbs ?? []}
          items={explorerData?.items ?? overview?.especialidades ?? []}
          viewMode={viewMode}
          onViewModeChange={setViewMode}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          onNavigateRoot={handleNavigateRoot}
          onNavigateNode={handleNavigateNode}
          isLoading={isLoadingExplorer}
          hasCensusData={hasCensusData}
        />
      )}

      {activeSubTab === 'heatmap' && (
        <HeatmapRankingPanel
          selectedLevel={heatmapLevel}
          onLevelChange={setHeatmapLevel}
          items={heatmapData?.items ?? []}
          isLoading={isLoadingHeatmap}
          hasCensusData={hasCensusData}
        />
      )}

      {activeSubTab === 'similarity' && (
        <InstitutionSimilarityPanel
          targetInstitution={effectiveInstitution}
          comparisonLevel={simLevel}
          onComparisonLevelChange={setSimLevel}
          similarInstitutions={simData?.similarInstitutions ?? []}
          isLoading={isLoadingSim}
          hasCensusData={hasCensusData}
        />
      )}
    </PageContainer>
  );
}
