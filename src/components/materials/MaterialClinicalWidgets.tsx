'use client';

import React from 'react';
import { Activity, AlertTriangle, CheckCircle2, ClipboardList, Stethoscope } from 'lucide-react';
import { MaterialInlineText } from './MaterialInlineText';

export interface DiffDiagnosisEntity {
  name: string;
  period?: string;
  feverDuration?: string;
  uterineSigns?: string;
  lochia?: string;
  hallmark?: string;
  keyConduct?: string;
  [key: string]: unknown;
}

export interface DiffDiagnosisPayload {
  diffId?: string;
  title?: string;
  subtitle?: string;
  entities?: DiffDiagnosisEntity[];
}

export interface ClinicalScoreParameter {
  parameter: string;
  normalRange?: string;
  alertTrigger?: string;
  clinicalMeaning?: string;
  points?: string | number;
}

export interface ClinicalScorePayload {
  scoreId?: string;
  title?: string;
  subtitle?: string;
  parameters?: ClinicalScoreParameter[];
  actionThreshold?: {
    triggerCondition?: string;
    bundleProtocol?: string;
    mandatorySteps?: string[];
  };
}

const KNOWN_ENTITY_FIELDS: Array<{ key: string; label: string }> = [
  { key: 'period', label: 'Período típico' },
  { key: 'feverDuration', label: 'Padrão febril' },
  { key: 'uterineSigns', label: 'Exame físico / Sinais' },
  { key: 'lochia', label: 'Lóquios / Secreção' },
  { key: 'hallmark', label: 'Achado-chave' }
];

export const MaterialDiffDiagnosisWidget: React.FC<{ data: DiffDiagnosisPayload }> = ({ data }) => {
  const entities = Array.isArray(data.entities) ? data.entities : [];
  if (entities.length === 0) return null;

  return (
    <section className="my-5 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-[var(--bg-subtle,#f8fafc)] dark:bg-[#151519] p-4 sm:p-5 space-y-4">
      <div className="flex items-start gap-2.5">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[var(--accent-border)] bg-[var(--accent-subtle)] text-[var(--primary-color)]">
          <Stethoscope className="h-4 w-4" strokeWidth={1.8} />
        </div>
        <div className="min-w-0">
          <p className="ds-overline text-[var(--primary-color)]">Diagnóstico Diferencial</p>
          {data.title && (
            <h4 className="text-sm sm:text-base font-semibold text-zinc-900 dark:text-zinc-100 leading-snug">
              {data.title}
            </h4>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {entities.map((entity, idx) => (
          <div
            key={`${entity.name}-${idx}`}
            className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-[var(--bg-card,#ffffff)] dark:bg-[#121215] p-3.5 sm:p-4 flex flex-col justify-between gap-3"
          >
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-zinc-200/80 dark:border-zinc-800/80">
                <h5 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                  {entity.name}
                </h5>
                {entity.period && (
                  <span className="rounded-full bg-zinc-100 dark:bg-zinc-800 px-2 py-0.5 text-[11px] font-medium text-zinc-600 dark:text-zinc-300 shrink-0">
                    {entity.period}
                  </span>
                )}
              </div>

              <dl className="space-y-1.5 text-xs sm:text-[13px] leading-relaxed">
                {KNOWN_ENTITY_FIELDS.filter((f) => f.key !== 'period' && typeof entity[f.key] === 'string' && String(entity[f.key]).trim()).map(
                  (field) => (
                    <div key={field.key}>
                      <dt className="inline font-semibold text-zinc-800 dark:text-zinc-200">
                        {field.label}:{' '}
                      </dt>
                      <dd className="inline text-zinc-600 dark:text-zinc-400">
                        <MaterialInlineText text={String(entity[field.key])} />
                      </dd>
                    </div>
                  )
                )}
              </dl>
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
};

export const MaterialClinicalScoreWidget: React.FC<{ data: ClinicalScorePayload }> = ({ data }) => {
  const parameters = Array.isArray(data.parameters) ? data.parameters : [];
  if (parameters.length === 0 && !data.actionThreshold) return null;

  return (
    <section className="my-5 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-[var(--bg-subtle,#f8fafc)] dark:bg-[#151519] p-4 sm:p-5 space-y-4">
      <div className="flex items-start gap-2.5">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400">
          <Activity className="h-4 w-4" strokeWidth={1.8} />
        </div>
        <div className="min-w-0">
          <p className="ds-overline text-amber-700 dark:text-amber-400">Escore & Critérios Clínicos</p>
          {data.title && (
            <h4 className="text-sm sm:text-base font-semibold text-zinc-900 dark:text-zinc-100 leading-snug">
              {data.title}
            </h4>
          )}
        </div>
      </div>

      {parameters.length > 0 && (
        <div className="overflow-x-auto rounded-xl border border-zinc-200 dark:border-zinc-800 bg-[var(--bg-card,#ffffff)] dark:bg-[#121215]">
          <table className="w-full min-w-[540px] border-collapse text-left text-xs sm:text-sm">
            <thead className="bg-zinc-100/80 dark:bg-zinc-900/90 border-b border-zinc-200 dark:border-zinc-800">
              <tr>
                <th className="px-3.5 py-2.5 font-semibold text-zinc-900 dark:text-zinc-100">Parâmetro</th>
                <th className="px-3.5 py-2.5 font-semibold text-zinc-900 dark:text-zinc-100">Faixa Normal</th>
                <th className="px-3.5 py-2.5 font-semibold text-rose-700 dark:text-rose-400">Gatilho de Alerta</th>
                <th className="px-3.5 py-2.5 font-semibold text-zinc-900 dark:text-zinc-100">Significado Clínico</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200/80 dark:divide-zinc-800/80">
              {parameters.map((row, idx) => (
                <tr key={`${row.parameter}-${idx}`} className="hover:bg-zinc-50/70 dark:hover:bg-zinc-900/40">
                  <td className="px-3.5 py-2.5 font-semibold text-zinc-900 dark:text-zinc-100">
                    {row.parameter}
                  </td>
                  <td className="px-3.5 py-2.5 text-zinc-600 dark:text-zinc-400 tabular-nums">
                    {row.normalRange || '—'}
                  </td>
                  <td className="px-3.5 py-2.5 font-medium text-rose-700 dark:text-rose-300 tabular-nums">
                    {row.alertTrigger || '—'}
                  </td>
                  <td className="px-3.5 py-2.5 text-zinc-700 dark:text-zinc-300 leading-relaxed">
                    {row.clinicalMeaning ? <MaterialInlineText text={row.clinicalMeaning} /> : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {data.actionThreshold && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/[0.06] dark:bg-rose-500/[0.09] p-4 space-y-2.5">
          <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-rose-700 dark:text-rose-300">
            <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={1.9} />
            <span>{data.actionThreshold.bundleProtocol || 'Conduta Imediata'}</span>
          </div>
          {data.actionThreshold.triggerCondition && (
            <p className="text-xs sm:text-sm font-medium text-zinc-800 dark:text-zinc-200">
              <ClipboardList className="inline h-3.5 w-3.5 mr-1.5 -mt-0.5 text-rose-500" />
              {data.actionThreshold.triggerCondition}
            </p>
          )}
          {Array.isArray(data.actionThreshold.mandatorySteps) &&
            data.actionThreshold.mandatorySteps.length > 0 && (
              <ul className="space-y-1.5 pt-1">
                {data.actionThreshold.mandatorySteps.map((step, idx) => (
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
        </div>
      )}
    </section>
  );
};
