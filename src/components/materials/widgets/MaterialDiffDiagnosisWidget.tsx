'use client';

import React from 'react';
import { Stethoscope } from 'lucide-react';
import type { NormalizedDiffDiagnosis } from '@/utils/materialWidgetSchemas';
import { MaterialInlineText } from '../MaterialInlineText';

interface MaterialDiffDiagnosisWidgetProps {
  data: NormalizedDiffDiagnosis;
}

export const MaterialDiffDiagnosisWidget: React.FC<MaterialDiffDiagnosisWidgetProps> = React.memo(
  function MaterialDiffDiagnosisWidget({ data }) {
    if (data.entities.length === 0) return null;

    return (
      <section
        data-no-ink="true"
        data-no-highlight="true"
        className="my-5 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-[var(--bg-subtle,#f8fafc)] dark:bg-[#151519] p-4 sm:p-5 space-y-4"
      >
        <div className="flex items-start gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[var(--accent-border)] bg-[var(--accent-subtle)] text-[var(--primary-color)]">
            <Stethoscope className="h-4 w-4" strokeWidth={1.8} />
          </div>
          <div className="min-w-0">
            <p className="ds-overline text-[var(--primary-color)]">Diagnóstico Diferencial</p>
            {data.title && (
              <h4 className="text-sm sm:text-base font-semibold text-zinc-900 dark:text-zinc-100 leading-snug">
                <MaterialInlineText text={data.title} />
              </h4>
            )}
            {data.subtitle && (
              <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-0.5">
                <MaterialInlineText text={data.subtitle} />
              </p>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {data.entities.map((entity, idx) => (
            <div
              key={`${entity.name}-${idx}`}
              className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-[var(--bg-card,#ffffff)] dark:bg-[#121215] p-3.5 sm:p-4 flex flex-col justify-between gap-3"
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-zinc-200/80 dark:border-zinc-800/80">
                  <h5 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                    <MaterialInlineText text={entity.name} />
                  </h5>
                  {entity.badge && (
                    <span className="rounded-full bg-zinc-100 dark:bg-zinc-800 px-2 py-0.5 text-[11px] font-medium text-zinc-600 dark:text-zinc-300 shrink-0">
                      <MaterialInlineText text={entity.badge} />
                    </span>
                  )}
                </div>

                {entity.fields.length > 0 && (
                  <dl className="space-y-1.5 text-xs sm:text-[13px] leading-relaxed">
                    {entity.fields.map((field, fIdx) => (
                      <div key={`${field.label}-${fIdx}`}>
                        <dt className="inline font-semibold text-zinc-800 dark:text-zinc-200">
                          {field.label}:{' '}
                        </dt>
                        <dd className="inline text-zinc-600 dark:text-zinc-400">
                          <MaterialInlineText text={field.value} />
                        </dd>
                      </div>
                    ))}
                  </dl>
                )}
              </div>

              {entity.keyConduct && (
                <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/[0.07] dark:bg-emerald-500/[0.09] px-3 py-2 text-xs leading-relaxed text-emerald-900 dark:text-emerald-200">
                  <span className="font-semibold">Conduta: </span>
                  <MaterialInlineText text={entity.keyConduct} />
                </div>
              )}
            </div>
          ))}
        </div>
      </section>
    );
  }
);
