'use client';

import React, { useMemo, useState } from 'react';
import { Activity, AlertTriangle, CheckCircle2, RotateCcw } from 'lucide-react';
import {
  evaluateClinicalScore,
  findCanonicalScoreByRef,
  type ClinicalScoreThreshold,
  type ClinicalScoreTier,
  type ScoreSelectionMap
} from '@/utils/canonicalClinicalScoresRegistry';
import type { NormalizedClinicalScore } from '@/utils/materialWidgetSchemas';
import { MaterialInlineText } from '../MaterialInlineText';

interface MaterialClinicalScoreWidgetProps {
  data: NormalizedClinicalScore;
}

const TIER_STYLES: Record<ClinicalScoreTier, { box: string; title: string; badge: string }> = {
  low: {
    box: 'border-emerald-500/30 bg-emerald-500/[0.06] dark:bg-emerald-500/[0.09]',
    title: 'text-emerald-800 dark:text-emerald-300',
    badge: 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border-emerald-500/30'
  },
  moderate: {
    box: 'border-amber-500/35 bg-amber-500/[0.07] dark:bg-amber-500/[0.10]',
    title: 'text-amber-800 dark:text-amber-300',
    badge: 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30'
  },
  high: {
    box: 'border-orange-500/35 bg-orange-500/[0.07] dark:bg-orange-500/[0.10]',
    title: 'text-orange-800 dark:text-orange-300',
    badge: 'bg-orange-500/15 text-orange-800 dark:text-orange-300 border-orange-500/30'
  },
  critical: {
    box: 'border-rose-500/35 bg-rose-500/[0.07] dark:bg-rose-500/[0.10]',
    title: 'text-rose-800 dark:text-rose-300',
    badge: 'bg-rose-500/15 text-rose-800 dark:text-rose-300 border-rose-500/30'
  }
};

function renderResultCard(
  threshold: ClinicalScoreThreshold | null,
  totalScore: number,
  missingCount: number,
  extraTraps?: string[]
) {
  if (!threshold) {
    return (
      <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-[var(--bg-card,#ffffff)] dark:bg-[#121215] p-4 text-xs sm:text-sm text-zinc-600 dark:text-zinc-400">
        {missingCount > 0
          ? `Selecione ${missingCount === 1 ? 'o critério restante' : `os ${missingCount} critérios restantes`} acima para calcular a conduta.`
          : 'Selecione os critérios clínicos acima para calcular a conduta.'}
      </div>
    );
  }

  const style = TIER_STYLES[threshold.tier];
  const traps = [
    ...(threshold.examTrap ? [threshold.examTrap] : []),
    ...(extraTraps ?? [])
  ];

  return (
    <div className={`rounded-xl border p-4 space-y-2.5 ${style.box}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className={`flex items-center gap-2 text-xs sm:text-sm font-bold ${style.title}`}>
          <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={1.9} />
          <span>
            <MaterialInlineText text={threshold.label} />
          </span>
        </div>
        <span className={`rounded-md border px-2 py-0.5 text-xs font-bold tabular-nums ${style.badge}`}>
          {totalScore} {Math.abs(totalScore) === 1 ? 'ponto' : 'pontos'}
        </span>
      </div>

      <p className="text-xs sm:text-sm font-medium text-zinc-800 dark:text-zinc-200 leading-relaxed">
        <MaterialInlineText text={threshold.conduct} />
      </p>

      {threshold.steps && threshold.steps.length > 0 && (
        <ul className="space-y-1.5 pt-1">
          {threshold.steps.map((step, idx) => (
            <li
              key={idx}
              className="flex items-start gap-2 text-xs sm:text-sm text-zinc-700 dark:text-zinc-200 leading-relaxed"
            >
              <CheckCircle2
                className="h-4 w-4 mt-0.5 shrink-0 text-emerald-600 dark:text-emerald-400"
                strokeWidth={1.9}
              />
              <span>
                <MaterialInlineText text={step} />
              </span>
            </li>
          ))}
        </ul>
      )}

      {traps.length > 0 && (
        <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-900 dark:text-amber-200">
          <span className="font-semibold">Atenção de prova: </span>
          <MaterialInlineText text={traps.join(' ')} />
        </div>
      )}
    </div>
  );
}

export const MaterialClinicalScoreWidget: React.FC<MaterialClinicalScoreWidgetProps> = React.memo(
  function MaterialClinicalScoreWidget({ data }) {
    const resolved = useMemo(() => {
      if (data.kind === 'canonical') {
        const spec = findCanonicalScoreByRef(data.scoreRef);
        if (!spec) return null;
        return {
          title: data.title ?? spec.title,
          subtitle: data.subtitle ?? spec.subtitle,
          badge: `${spec.guidelineRef} (${spec.guidelineYear})`,
          requireAllSelected: spec.requireAllSelected,
          criteria: spec.criteria,
          thresholds: spec.thresholds,
          initialSelections: (data.presetCase ?? {}) as ScoreSelectionMap,
          examTraps: data.examTraps
        };
      }
      return {
        title: data.title,
        subtitle: data.subtitle,
        badge: data.badge,
        requireAllSelected: data.requireAllSelected,
        criteria: data.criteria,
        thresholds: data.thresholds,
        initialSelections: {} as ScoreSelectionMap,
        examTraps: undefined
      };
    }, [data]);

    const [selections, setSelections] = useState<ScoreSelectionMap>(
      () => resolved?.initialSelections ?? {}
    );

    if (!resolved) return null;

    const evaluation = evaluateClinicalScore(resolved, selections);
    const hasAnySelection = Object.values(selections).some((v) => v !== undefined && v !== false);

    const handleSelectOption = (criterionId: string, optionId: string) => {
      setSelections((prev) => ({ ...prev, [criterionId]: optionId }));
    };

    const handleToggle = (criterionId: string) => {
      setSelections((prev) => ({ ...prev, [criterionId]: !prev[criterionId] }));
    };

    const handleReset = () => setSelections({});

    return (
      <section
        data-no-ink="true"
        data-no-highlight="true"
        className="my-5 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-[var(--bg-subtle,#f8fafc)] dark:bg-[#151519] p-4 sm:p-5 space-y-4"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400">
              <Activity className="h-4 w-4" strokeWidth={1.8} />
            </div>
            <div className="min-w-0">
              <p className="ds-overline text-amber-700 dark:text-amber-400">
                Calculadora & Escore Clínico
              </p>
              <h4 className="text-sm sm:text-base font-semibold text-zinc-900 dark:text-zinc-100 leading-snug">
                <MaterialInlineText text={resolved.title} />
              </h4>
              {resolved.subtitle && (
                <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-0.5">
                  <MaterialInlineText text={resolved.subtitle} />
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {resolved.badge && (
              <span className="rounded-md border border-amber-500/30 bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                {resolved.badge}
              </span>
            )}
            <button
              type="button"
              onClick={handleReset}
              disabled={!hasAnySelection}
              aria-label="Limpar seleção da calculadora"
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-[var(--bg-card,#ffffff)] dark:bg-[#121215] px-2.5 py-1 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:border-[var(--primary-color)] disabled:opacity-45 cursor-pointer disabled:cursor-default focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-color)]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Limpar</span>
            </button>
          </div>
        </div>

        <div className="space-y-3">
          {resolved.criteria.map((criterion) => {
            if (criterion.kind === 'toggle') {
              const checked = selections[criterion.id] === true;
              const pts = criterion.points ?? 1;
              return (
                <button
                  key={criterion.id}
                  type="button"
                  aria-pressed={checked}
                  onClick={() => handleToggle(criterion.id)}
                  className={`w-full min-h-[44px] text-left rounded-xl border px-3.5 py-2.5 transition-colors flex items-center justify-between gap-3 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-color)] ${
                    checked
                      ? 'border-[var(--primary-color)] bg-[var(--accent-subtle)] text-zinc-900 dark:text-zinc-50'
                      : 'border-zinc-200 dark:border-zinc-800 bg-[var(--bg-card,#ffffff)] dark:bg-[#121215] text-zinc-700 dark:text-zinc-300 hover:border-zinc-300 dark:hover:border-zinc-700'
                  }`}
                >
                  <div className="min-w-0">
                    <span className="text-xs sm:text-sm font-medium block">
                      <MaterialInlineText text={criterion.label} />
                    </span>
                    {criterion.hint && (
                      <span className="text-[11px] text-zinc-500 dark:text-zinc-400 block mt-0.5">
                        <MaterialInlineText text={criterion.hint} />
                      </span>
                    )}
                  </div>
                  <span
                    className={`shrink-0 rounded-md px-2 py-0.5 text-xs font-bold tabular-nums ${
                      checked
                        ? 'bg-[var(--primary-color)] text-white'
                        : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400'
                    }`}
                  >
                    {pts > 0 ? `+${pts}` : `${pts}`}
                  </span>
                </button>
              );
            }

            const selectedOptId = typeof selections[criterion.id] === 'string' ? selections[criterion.id] : undefined;
            return (
              <div
                key={criterion.id}
                className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-[var(--bg-card,#ffffff)] dark:bg-[#121215] p-3 space-y-2"
              >
                <div>
                  <p className="text-xs sm:text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    <MaterialInlineText text={criterion.label} />
                  </p>
                  {criterion.hint && (
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      <MaterialInlineText text={criterion.hint} />
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {(criterion.options ?? []).map((opt) => {
                    const active = selectedOptId === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => handleSelectOption(criterion.id, opt.id)}
                        className={`min-h-[40px] rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-color)] ${
                          active
                            ? 'border-[var(--primary-color)] bg-[var(--primary-color)] text-white'
                            : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/50 text-zinc-700 dark:text-zinc-300 hover:border-zinc-300 dark:hover:border-zinc-700'
                        }`}
                      >
                        <MaterialInlineText text={opt.label} />
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        {/* CSS Grid Ghost-Stacking: reserva a altura exata do maior estado possível (0 px de drift na caneta) */}
        <div className="grid" aria-live="polite">
          <div
            className={`col-start-1 row-start-1 ${
              evaluation.complete && evaluation.threshold
                ? 'invisible pointer-events-none'
                : 'visible'
            }`}
            aria-hidden={Boolean(evaluation.complete && evaluation.threshold)}
          >
            {renderResultCard(null, evaluation.totalScore, evaluation.missingCount)}
          </div>

          {resolved.thresholds.map((th, idx) => {
            const isActive = evaluation.complete && evaluation.threshold === th;
            return (
              <div
                key={idx}
                className={`col-start-1 row-start-1 ${
                  isActive ? 'visible' : 'invisible pointer-events-none'
                }`}
                aria-hidden={!isActive}
              >
                {renderResultCard(th, evaluation.totalScore, 0, resolved.examTraps)}
              </div>
            );
          })}
        </div>
      </section>
    );
  }
);
