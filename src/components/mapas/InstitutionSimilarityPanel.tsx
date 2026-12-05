'use client';

import React from 'react';
import { GitCompare, ArrowLeftRight } from 'lucide-react';
import { Card, Select, Badge, EmptyState, Skeleton } from '@/components/ui';
import type {
  InstitutionSimilarityRecord,
  SimilarityComparisonLevel
} from '@/types/recurrenceMap';

interface InstitutionSimilarityPanelProps {
  targetInstitution: string;
  comparisonLevel: SimilarityComparisonLevel;
  onComparisonLevelChange: (lvl: SimilarityComparisonLevel) => void;
  similarInstitutions: InstitutionSimilarityRecord[];
  isLoading: boolean;
  hasCensusData: boolean;
}

export function InstitutionSimilarityPanel({
  targetInstitution,
  comparisonLevel,
  onComparisonLevelChange,
  similarInstitutions,
  isLoading,
  hasCensusData
}: InstitutionSimilarityPanelProps) {
  return (
    <div className="space-y-4 min-w-0">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-2">
          <GitCompare className="w-4 h-4 text-[var(--primary-color)]" strokeWidth={1.75} />
          <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-300">
            Similaridade estatística entre bancas por perfil de cobrança (Cosseno + Jensen-Shannon + Overlap).
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-2 shrink-0">
          <Select
            id="mapas-similarity-level"
            name="similarityLevel"
            aria-label="Selecionar nível de comparação"
            value={String(comparisonLevel)}
            onChange={(e) =>
              onComparisonLevelChange(Number(e.target.value) === 3 ? 3 : 2)
            }
            className="text-base sm:text-sm sm:w-44"
          >
            <option value="2">Por Tema (Nível 2)</option>
            <option value="3">Por Foco (Nível 3)</option>
          </Select>
        </div>
      </div>

      {isLoading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((n) => (
            <Skeleton key={n} className="h-32 rounded-2xl" />
          ))}
        </div>
      ) : !hasCensusData ? (
        <EmptyState
          title="Mapa de similaridade aguardando censo"
          description="Após a publicação do censo, este painel classificará automaticamente as instituições com perfil de cobrança mais parecido com a sua prova-alvo."
        />
      ) : similarInstitutions.length === 0 ? (
        <EmptyState
          title="Sem pares elegíveis para comparação"
          description="São necessárias ao menos duas instituições com 30 ou mais questões nesta modalidade para calcular a similaridade estatística."
        />
      ) : (
        <div className="space-y-3">
          {similarInstitutions.map((pair) => {
            const partner =
              pair.institutionA === targetInstitution ? pair.institutionB : pair.institutionA;
            const partnerSample =
              pair.institutionA === targetInstitution ? pair.sampleSizeB : pair.sampleSizeA;
            const similarityPct = (pair.compositeSimilarity * 100).toFixed(1);

            return (
              <Card key={`${pair.institutionA}-${pair.institutionB}`} className="p-4 sm:p-5 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <ArrowLeftRight className="w-4 h-4 text-[var(--primary-color)] shrink-0" />
                    <div>
                      <h3 className="font-semibold text-sm sm:text-base text-zinc-900 dark:text-zinc-100">
                        {targetInstitution} × {partner}
                      </h3>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                        Amostra {partner}: {partnerSample} questões
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="theme" className="tabular-nums">
                      Similaridade: {similarityPct}%
                    </Badge>
                    <span className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                      Cosseno {(pair.cosineSimilarity * 100).toFixed(0)}% · JS{' '}
                      {(pair.jsSimilarity * 100).toFixed(0)}% · Overlap{' '}
                      {(pair.overlapScore * 100).toFixed(0)}%
                    </span>
                  </div>
                </div>

                {(pair.sharedTopNodes.length > 0 || pair.divergentNodes.length > 0) && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-zinc-100 dark:border-zinc-800/80 text-xs">
                    <div>
                      <span className="ds-overline text-emerald-600 dark:text-emerald-400 block mb-1.5">
                        Coincidências de Alta Incidência
                      </span>
                      <ul className="space-y-1">
                        {pair.sharedTopNodes.slice(0, 3).map((item) => (
                          <li
                            key={item.nodeKey}
                            className="flex items-center justify-between gap-2 text-zinc-700 dark:text-zinc-300"
                          >
                            <span className="truncate">{item.label}</span>
                            <span className="tabular-nums text-zinc-500 shrink-0">
                              {item.pctA.toFixed(1)}% vs {item.pctB.toFixed(1)}%
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div>
                      <span className="ds-overline text-amber-600 dark:text-amber-400 block mb-1.5">
                        Maiores Divergências
                      </span>
                      <ul className="space-y-1">
                        {pair.divergentNodes.slice(0, 3).map((item) => (
                          <li
                            key={item.nodeKey}
                            className="flex items-center justify-between gap-2 text-zinc-700 dark:text-zinc-300"
                          >
                            <span className="truncate">{item.label}</span>
                            <span className="tabular-nums text-zinc-500 shrink-0">
                              {item.pctA.toFixed(1)}% vs {item.pctB.toFixed(1)}%
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
