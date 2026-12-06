'use client';

import React from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Layers,
  Pill,
  ShieldAlert,
  Stethoscope,
  TrendingUp
} from 'lucide-react';
import type { NormalizedClinicalScheme, SchemeTone } from '@/utils/materialWidgetSchemas';
import { MaterialInlineText } from '../MaterialInlineText';

interface MaterialClinicalSchemeWidgetProps {
  data: NormalizedClinicalScheme;
}

const TONE_CLASSES: Record<
  SchemeTone,
  { card: string; heading: string; dot: string; badge: string; alert: string }
> = {
  rose: {
    card: 'border-rose-500/30 bg-rose-500/5',
    heading: 'text-rose-700 dark:text-rose-400',
    dot: 'bg-rose-500',
    badge: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30',
    alert: 'bg-rose-500/10 border-rose-500/25 text-rose-900 dark:text-rose-200'
  },
  emerald: {
    card: 'border-emerald-500/30 bg-emerald-500/5',
    heading: 'text-emerald-700 dark:text-emerald-400',
    dot: 'bg-emerald-500',
    badge: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
    alert: 'bg-amber-500/10 border-amber-500/25 text-amber-900 dark:text-amber-200'
  },
  amber: {
    card: 'border-amber-500/30 bg-amber-500/5',
    heading: 'text-amber-700 dark:text-amber-400',
    dot: 'bg-amber-500',
    badge: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
    alert: 'bg-amber-500/10 border-amber-500/25 text-amber-900 dark:text-amber-200'
  },
  accent: {
    card: 'border-[var(--accent-border)] bg-[var(--accent-subtle)]/60',
    heading: 'text-[var(--primary-color)]',
    dot: 'bg-[var(--primary-color)]',
    badge: 'bg-[var(--accent-subtle)] text-[var(--primary-color)] border-[var(--accent-border)]',
    alert: 'bg-[var(--accent-subtle)] border-[var(--accent-border)] text-zinc-900 dark:text-zinc-100'
  },
  purple: {
    card: 'border-purple-500/30 bg-purple-500/5',
    heading: 'text-purple-700 dark:text-purple-400',
    dot: 'bg-purple-500',
    badge: 'bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/30',
    alert: 'bg-purple-500/10 border-purple-500/25 text-purple-900 dark:text-purple-200'
  },
  neutral: {
    card: 'border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-900/40',
    heading: 'text-zinc-900 dark:text-zinc-100',
    dot: 'bg-zinc-400',
    badge: 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700',
    alert: 'bg-amber-500/10 border-amber-500/25 text-amber-900 dark:text-amber-200'
  }
};

function renderVariantIcon(variant: NormalizedClinicalScheme['variant']) {
  if (variant === 'pipeline') return <ArrowRight className="h-4 w-4" />;
  if (variant === 'scenarios') return <Stethoscope className="h-4 w-4" />;
  if (variant === 'matrix-4q') return <ShieldAlert className="h-4 w-4" />;
  if (variant === 'step-up') return <TrendingUp className="h-4 w-4" />;
  if (variant === 'timeline') return <Clock className="h-4 w-4" />;
  return <Layers className="h-4 w-4" />;
}

export const MaterialClinicalSchemeWidget: React.FC<MaterialClinicalSchemeWidgetProps> = React.memo(
  function MaterialClinicalSchemeWidget({ data }) {
    return (
      <section
        data-no-ink="true"
        data-no-highlight="true"
        className="my-6 rounded-2xl border border-zinc-200/90 dark:border-zinc-800 bg-[var(--bg-card,#ffffff)] dark:bg-[#121215] overflow-hidden"
      >
        {data.title ? (
          <div className="px-5 py-4 border-b border-zinc-100 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-3 bg-zinc-50/60 dark:bg-zinc-900/50">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl flex items-center justify-center bg-[var(--primary-color)] text-white shrink-0">
                {renderVariantIcon(data.variant)}
              </div>
              <div className="min-w-0">
                <h3 className="font-heading font-bold text-sm sm:text-base text-zinc-900 dark:text-zinc-100">
                  <MaterialInlineText text={data.title} />
                </h3>
                {data.subtitle && (
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                    <MaterialInlineText text={data.subtitle} />
                  </p>
                )}
              </div>
            </div>
            {data.badge && (
              <span className="px-2.5 py-0.5 rounded-md text-[10px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30 shrink-0">
                {data.badge}
              </span>
            )}
          </div>
        ) : data.badge ? (
          <div className="px-5 pt-4 pb-1 flex justify-end">
            <span className="px-2.5 py-0.5 rounded-md text-[10px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30 shrink-0">
              {data.badge}
            </span>
          </div>
        ) : null}

        <div className="p-4 sm:p-5">
          {data.geometry === 'comparison' ? (
            <div className="space-y-4">
              <div
                className={`grid grid-cols-1 gap-4 items-stretch ${
                  data.variant === 'scenarios' && data.cards.length >= 3
                    ? 'md:grid-cols-3'
                    : 'md:grid-cols-2'
                }`}
              >
                {data.cards.map((card, idx) => {
                  const tone = TONE_CLASSES[card.tone];
                  return (
                    <div
                      key={`${card.title}-${idx}`}
                      className={`rounded-2xl border p-4 flex flex-col justify-between gap-3.5 ${tone.card}`}
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between gap-2 border-b border-zinc-200/50 dark:border-zinc-800 pb-2">
                          <h4 className={`font-heading font-bold text-xs sm:text-sm ${tone.heading}`}>
                            <MaterialInlineText text={card.title} />
                          </h4>
                          {card.badge && (
                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md border shrink-0 ${tone.badge}`}>
                              <MaterialInlineText text={card.badge} />
                            </span>
                          )}
                        </div>
                        {card.label && (
                          <p className={`text-xs font-semibold ${tone.heading}`}>
                            <MaterialInlineText text={card.label} />
                          </p>
                        )}
                        {card.items.length > 0 && (
                          <ul className="text-xs space-y-2 text-zinc-700 dark:text-zinc-300 leading-relaxed">
                            {card.items.map((it, i) => (
                              <li key={i} className="flex items-start gap-2">
                                <span className={`w-1.5 h-1.5 rounded-full mt-1.5 shrink-0 ${tone.dot}`} />
                                <span>
                                  <MaterialInlineText text={it} />
                                </span>
                              </li>
                            ))}
                          </ul>
                        )}
                        {card.conduct && (
                          <div className="p-3 rounded-xl bg-[var(--bg-card,#ffffff)] dark:bg-[#121215] border border-zinc-200/80 dark:border-zinc-800 space-y-1">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
                              <CheckCircle2 className="h-3 w-3" /> Conduta Recomendada
                            </span>
                            <p className="text-xs font-medium text-zinc-800 dark:text-zinc-200 leading-snug">
                              <MaterialInlineText text={card.conduct} />
                            </p>
                          </div>
                        )}
                      </div>
                      {card.alert && (
                        <div className={`p-3 rounded-xl border text-xs font-medium leading-snug ${tone.alert}`}>
                          <strong className="block font-bold mb-0.5">Atenção de prova:</strong>
                          <MaterialInlineText text={card.alert} />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {data.pharmacotherapy && (
                <div className="p-4 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/30 space-y-3">
                  <div className="flex items-center gap-2 border-b border-zinc-200/60 dark:border-zinc-800 pb-2">
                    <Pill className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                    <span className="font-heading font-bold text-xs sm:text-sm text-zinc-900 dark:text-zinc-100">
                      <MaterialInlineText text={data.pharmacotherapy.title} />
                    </span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {data.pharmacotherapy.columns.map((col, idx) => (
                      <div key={idx} className="space-y-1.5">
                        {col.title && (
                          <h5 className="font-bold text-xs text-zinc-800 dark:text-zinc-200">
                            <MaterialInlineText text={col.title} />
                          </h5>
                        )}
                        <ul className="text-xs space-y-1.5 text-zinc-600 dark:text-zinc-400 leading-relaxed">
                          {col.items.map((it, i) => (
                            <li key={i} className="flex items-start gap-1.5">
                              <span className="w-1 h-1 rounded-full bg-emerald-500 mt-1.5 shrink-0" />
                              <span>
                                <MaterialInlineText text={it} />
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {data.footerAlert && (
                <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/25 flex items-start gap-2.5 text-xs text-rose-950 dark:text-rose-200 font-medium">
                  <AlertTriangle className="h-4 w-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                  <div>
                    <strong className="block font-bold mb-0.5">{data.footerAlert.title}</strong>
                    <MaterialInlineText text={data.footerAlert.text} />
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div
              className={
                data.variant === 'pipeline'
                  ? 'grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch'
                  : 'space-y-3.5'
              }
            >
              {data.steps.map((step, idx) => (
                <div
                  key={`${step.title}-${idx}`}
                  className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/30 p-4 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200/60 dark:border-zinc-800 pb-2">
                      <span className="inline-flex items-center rounded-lg bg-[var(--primary-color)] px-2.5 py-0.5 text-[11px] font-bold text-white shrink-0">
                        {step.marker}
                      </span>
                      {step.badge && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30">
                          <MaterialInlineText text={step.badge} />
                        </span>
                      )}
                    </div>
                    <h4 className="font-heading font-bold text-xs sm:text-sm text-zinc-900 dark:text-zinc-100">
                      <MaterialInlineText text={step.title} />
                    </h4>
                    {step.description && (
                      <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                        <MaterialInlineText text={step.description} />
                      </p>
                    )}
                    {step.items && step.items.length > 0 && (
                      <ul className="text-xs space-y-1.5 text-zinc-600 dark:text-zinc-400 leading-relaxed">
                        {step.items.map((it, i) => (
                          <li key={i} className="flex items-start gap-1.5">
                            <span className="w-1 h-1 rounded-full bg-zinc-400 mt-1.5 shrink-0" />
                            <span>
                              <MaterialInlineText text={it} />
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                    {(step.criteria || step.therapy) && (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1 text-xs">
                        {step.criteria && (
                          <div className="p-3 rounded-xl bg-[var(--bg-card,#ffffff)] dark:bg-[#121215] border border-zinc-200/80 dark:border-zinc-800 space-y-1">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-500 block">
                              Critérios de Indicação
                            </span>
                            <p className="text-zinc-700 dark:text-zinc-300 leading-relaxed">
                              <MaterialInlineText text={step.criteria} />
                            </p>
                          </div>
                        )}
                        {step.therapy && (
                          <div className="p-3 rounded-xl bg-emerald-500/5 border border-emerald-500/25 space-y-1">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
                              <CheckCircle2 className="h-3 w-3" /> Conduta Padrão-Ouro
                            </span>
                            <p className="text-zinc-800 dark:text-zinc-200 font-medium leading-relaxed">
                              <MaterialInlineText text={step.therapy} />
                            </p>
                          </div>
                        )}
                      </div>
                    )}
                    {step.conduct && (
                      <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                        Conduta: <MaterialInlineText text={step.conduct} />
                      </p>
                    )}
                  </div>
                  {step.alert && (
                    <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/25 text-xs text-amber-900 dark:text-amber-200 font-medium leading-snug">
                      <strong className="font-bold mr-1">Atenção de prova:</strong>
                      <MaterialInlineText text={step.alert} />
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    );
  }
);
