'use client';

import React from 'react';
import {
  ShieldAlert,
  AlertTriangle,
  Flame,
  CheckCircle2,
  ArrowRight,
  ArrowDown,
  TrendingUp,
  Scissors,
  Layers,
  HeartPulse,
  Clock,
  Pill,
  Stethoscope,
  Info,
  ChevronRight,
  Zap
} from 'lucide-react';
import { useTheme } from '@/context/ThemeContext';

export interface VisualSchemeStep {
  step?: string | number;
  level?: number;
  badge?: string;
  title?: string;
  name?: string;
  next?: string;
  desc?: string;
  description?: string;
  items?: string[];
  alert?: string;
  criteria?: string;
  therapy?: string;
  failCriteria?: string;
}

export interface VisualSchemeFlowNode {
  id?: string;
  label?: string;
  title?: string;
  type?: string;
  shape?: string;
}

export interface VisualSchemeFlowEdge {
  from?: string;
  to?: string;
  label?: string;
}

export interface VisualSchemeScenario {
  label?: string;
  badge?: string;
  title?: string;
  desc?: string;
  description?: string;
  conduct?: string;
  alert?: string;
}

export interface VisualSchemePharmacotherapyColumn {
  title?: string;
  items?: string[];
}

export interface VisualSchemeQuadrant {
  title?: string;
  percentage?: string;
  subtitle?: string;
  items?: string[];
  alert?: string;
}

export interface VisualSchemeEvent {
  time?: string;
  title?: string;
  badge?: string;
  desc?: string;
  description?: string;
  conduct?: string;
}

export interface VisualSchemeBipolarSide {
  title?: string;
  items?: string[];
  alert?: string;
}

export interface VisualSchemeData {
  type?: string;
  title?: string;
  subtitle?: string;
  badge?: string;
  left?: VisualSchemeBipolarSide;
  right?: VisualSchemeBipolarSide;
  leftColumn?: VisualSchemeBipolarSide;
  rightColumn?: VisualSchemeBipolarSide;
  data?: VisualSchemeData;
  steps?: VisualSchemeStep[];
  scenarios?: VisualSchemeScenario[];
  pharmacotherapy?: { title?: string; columns?: VisualSchemePharmacotherapyColumn[] };
  footerAlert?: { title?: string; text?: string };
  quadrants?: VisualSchemeQuadrant[];
  events?: VisualSchemeEvent[];
  nodes?: VisualSchemeFlowNode[];
  edges?: VisualSchemeFlowEdge[];
  connections?: VisualSchemeFlowEdge[];
  rows?: Array<{ label?: string; value?: string; title?: string; desc?: string; description?: string }>;
  items?: string[];
  description?: string;
  text?: string;
  desc?: string;
}

function inferSchemeType(explicitType: string | undefined, rawData: VisualSchemeData): string {
  const normalized = (explicitType || rawData.type || '').trim().toLowerCase();
  if (normalized === 'algorithm' || normalized === 'flow') return 'flowchart';
  if (normalized && normalized !== 'bipolar') return normalized;

  if (rawData.leftColumn || rawData.rightColumn || rawData.left || rawData.right) return 'bipolar';
  if (Array.isArray(rawData.nodes) && rawData.nodes.length > 0) return 'flowchart';
  if (Array.isArray(rawData.events) && rawData.events.length > 0) return 'timeline';
  if (Array.isArray(rawData.rows) && rawData.rows.length > 0) return 'matrix';
  if (Array.isArray(rawData.quadrants) && rawData.quadrants.length > 0) return 'matrix-4q';
  if (Array.isArray(rawData.scenarios) && rawData.scenarios.length > 0) return 'scenarios';
  if (Array.isArray(rawData.steps) && rawData.steps.length > 0) return 'pipeline';
  return normalized || 'unknown';
}

export interface VisualSchemeProps {
  type: 'bipolar' | 'pipeline' | 'scenarios' | 'matrix-4q' | 'timeline' | 'step-up' | string;
  title?: string;
  subtitle?: string;
  badge?: string;
  data: VisualSchemeData;
}

export const UniversalClinicalVisualScheme: React.FC<VisualSchemeProps> = ({
  type,
  title,
  subtitle,
  badge,
  data
}) => {
  const { mode, accentConfig } = useTheme();
  const isDark = mode === 'dark';

  // Desempacotador defensivo: tolera tanto estrutura plana quanto aninhada em `data: { ... }`
  const rawData = data?.data && typeof data.data === 'object' && !Array.isArray(data.data)
    ? { ...data.data, ...data }
    : (data || {});

  const schemeType = inferSchemeType(type, rawData);
  const leftSide = rawData.leftColumn || rawData.left;
  const rightSide = rawData.rightColumn || rawData.right;
  const schemeBadge = badge || rawData.badge;
  const schemeTitle = title || rawData.title;
  const schemeSubtitle = subtitle || rawData.subtitle;

  return (
    <div
      className={`my-8 rounded-2xl border transition-all overflow-hidden ${isDark
          ? 'bg-[#121215] border-zinc-800 shadow-md'
          : 'bg-white border-zinc-200/90 shadow-xs'
        }`}
    >
      {/* Cabeçalho Canônico do Esquema */}
      {schemeTitle ? (
        <div className="px-5 py-4 border-b border-zinc-100 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-3 bg-zinc-50/60 dark:bg-zinc-900/50">
          <div className="flex items-center gap-2.5">
            <div
              className="w-8 h-8 rounded-xl flex items-center justify-center text-white shadow-xs shrink-0"
              style={{ backgroundColor: accentConfig.primaryHex }}
            >
              {schemeType === 'bipolar' ? (
                <Layers className="w-4 h-4" />
              ) : schemeType === 'pipeline' ? (
                <ArrowRight className="w-4 h-4" />
              ) : schemeType === 'scenarios' ? (
                <Stethoscope className="w-4 h-4" />
              ) : schemeType === 'matrix-4q' ? (
                <ShieldAlert className="w-4 h-4" />
              ) : schemeType === 'step-up' ? (
                <TrendingUp className="w-4 h-4" />
              ) : schemeType === 'timeline' ? (
                <Clock className="w-4 h-4" />
              ) : (
                <Layers className="w-4 h-4" />
              )}
            </div>
            <div>
              <h3 className="font-heading font-black text-sm sm:text-base text-zinc-900 dark:text-zinc-100">
                {schemeTitle}
              </h3>
              {schemeSubtitle && (
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                  {schemeSubtitle}
                </p>
              )}
            </div>
          </div>

          {schemeBadge && (
            <span className="px-2.5 py-0.5 rounded-md text-[10px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30 shrink-0">
              {schemeBadge}
            </span>
          )}
        </div>
      ) : schemeBadge ? (
        <div className="px-5 pt-4 pb-1 flex justify-end">
          <span className="px-2.5 py-0.5 rounded-md text-[10px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30 shrink-0">
            {schemeBadge}
          </span>
        </div>
      ) : null}

      {/* Conteúdo Específico por Tipo */}
      <div className="p-5 sm:p-6">
        {/* MODELO 1: BIPOLAR (2 COLUNAS - RISCO VS PROTEÇÃO / INDICAÇÕES VS CONTRAINDICAÇÕES) */}
        {schemeType === 'bipolar' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-stretch">
            {/* Coluna Esquerda */}
            <div className="rounded-2xl border border-rose-500/30 bg-rose-500/5 dark:bg-rose-500/5 p-4 sm:p-5 flex flex-col justify-between space-y-4">
              <div className="space-y-3">
                <div className="flex items-center gap-2 border-b border-rose-500/20 pb-2">
                  <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                  <span className="font-heading font-black text-xs sm:text-sm text-rose-700 dark:text-rose-400">
                    {leftSide?.title || 'FATORES DE RISCO / ALERTA'}
                  </span>
                </div>
                <ul className="text-xs space-y-2 text-zinc-700 dark:text-zinc-300 leading-relaxed">
                  {leftSide?.items?.map((item: string, idx: number) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="w-1.5 h-1.5 rounded-full bg-rose-500 mt-1.5 shrink-0" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
              {leftSide?.alert && (
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-xs text-rose-900 dark:text-rose-300 font-medium leading-snug">
                  <strong className="block font-bold text-rose-950 dark:text-rose-200 mb-0.5">
                    Atenção de prova:
                  </strong>
                  {leftSide.alert}
                </div>
              )}
            </div>

            {/* Coluna Direita */}
            <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/5 dark:bg-emerald-500/5 p-4 sm:p-5 flex flex-col justify-between space-y-4">
              <div className="space-y-3">
                <div className="flex items-center gap-2 border-b border-emerald-500/20 pb-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span className="font-heading font-black text-xs sm:text-sm text-emerald-700 dark:text-emerald-400">
                    {rightSide?.title || 'FATORES DE PROTEÇÃO / PROFILAXIA'}
                  </span>
                </div>
                <ul className="text-xs space-y-2 text-zinc-700 dark:text-zinc-300 leading-relaxed">
                  {rightSide?.items?.map((item: string, idx: number) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 mt-1.5 shrink-0" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
              {rightSide?.alert && (
                <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-900 dark:text-amber-300 font-medium leading-snug">
                  <strong className="block font-bold text-amber-950 dark:text-amber-200 mb-0.5">
                    Pegadinha clássica de banca:
                  </strong>
                  {rightSide.alert}
                </div>
              )}
            </div>
          </div>
        )}

        {/* MODELO 2: PIPELINE DECISÓRIO EM ETAPAS (INVESTIGAÇÃO EM CASCATA) */}
        {schemeType === 'pipeline' && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch">
            {(rawData.steps || rawData.data?.steps || [])?.map((step: VisualSchemeStep, idx: number) => (
              <div
                key={idx}
                className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/30 p-4 flex flex-col justify-between space-y-3"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2 border-b border-zinc-200/60 dark:border-zinc-800 pb-2">
                    <span className="w-6 h-6 rounded-full flex items-center justify-center text-white text-xs font-bold bg-rose-500 shadow-2xs">
                      {step.step || idx + 1}
                    </span>
                    {step.badge && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30">
                        {step.badge}
                      </span>
                    )}
                  </div>
                  <h4 className="font-heading font-black text-xs sm:text-sm text-zinc-900 dark:text-zinc-100">
                    {step.title || step.name}
                  </h4>
                  {step.desc && (
                    <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed font-normal">
                      {step.desc}
                    </p>
                  )}
                  {step.description && !step.desc && (
                    <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed font-normal">
                      {step.description}
                    </p>
                  )}
                  {Array.isArray(step.items) && step.items.length > 0 && (
                    <ul className="text-xs space-y-1.5 text-zinc-600 dark:text-zinc-400 leading-relaxed">
                      {step.items.map((it: string, i: number) => (
                        <li key={i} className="flex items-start gap-1.5">
                          <span className="w-1 h-1 rounded-full bg-zinc-400 mt-1.5 shrink-0" />
                          <span>{it}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                {step.alert && (
                  <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-[11px] text-amber-900 dark:text-amber-300 font-medium leading-snug">
                    <strong className="block font-bold text-amber-950 dark:text-amber-200 mb-0.5">
                      Atenção de Prova:
                    </strong>
                    {step.alert}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        {/* MODELO 3: ESCADA TERAPÊUTICA (STEP-UP PROGRESSIVO) */}
        {schemeType === 'step-up' && (
          <div className="space-y-4">
            {(rawData.steps || rawData.data?.steps || [])?.map((step: VisualSchemeStep, idx: number) => {
              const level = step.level || idx + 1;
              const isFirst = idx === 0;
              const isLast = idx === (rawData.steps?.length || 1) - 1;

              return (
                <div
                  key={idx}
                  className="rounded-2xl border border-zinc-200/90 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-900/40 p-4 sm:p-5 relative transition-all"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-zinc-200/60 dark:border-zinc-800 pb-3 mb-3">
                    <div className="flex items-center gap-2.5">
                      <span
                        className="px-2.5 py-1 rounded-xl text-white text-xs font-heading font-black shadow-2xs flex items-center gap-1.5"
                        style={{
                          backgroundColor:
                            level === 1
                              ? '#3B82F6'
                              : level === 2
                                ? '#F59E0B'
                                : '#EF4444'
                        }}
                      >
                        <TrendingUp className="w-3.5 h-3.5" />
                        DEGRAU {level}
                      </span>
                      <h4 className="font-heading font-black text-sm text-zinc-900 dark:text-zinc-100">
                        {step.title}
                      </h4>
                    </div>
                    {step.badge && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30">
                        {step.badge}
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 text-xs">
                    {/* Critérios de Entrada / Indicação */}
                    {step.criteria && (
                      <div className="p-3 rounded-xl bg-white dark:bg-[#121215] border border-zinc-200/80 dark:border-zinc-800/80 space-y-1">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 block">
                          📋 Critérios de Indicação / Diagnóstico
                        </span>
                        <p className="text-zinc-700 dark:text-zinc-300 leading-relaxed">
                          {step.criteria}
                        </p>
                      </div>
                    )}

                    {/* Conduta Terapêutica / Padrão-Ouro */}
                    {step.therapy && (
                      <div className="p-3 rounded-xl bg-emerald-500/5 dark:bg-emerald-500/5 border border-emerald-500/25 space-y-1">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 block flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3" /> Conduta Padrão-Ouro
                        </span>
                        <p className="text-zinc-800 dark:text-zinc-200 font-medium leading-relaxed">
                          {step.therapy}
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Critério de Falha & Próximo Passo */}
                  {step.failCriteria && (
                    <div className="mt-3 p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-xs text-rose-950 dark:text-rose-200 flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                      <div className="leading-snug">
                        <strong className="font-bold mr-1">Gatilho de Falha / Escalonamento:</strong>
                        <span>{step.failCriteria}</span>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* MODELO 4: CENÁRIOS CLÍNICOS & CONDUTAS */}
        {schemeType === 'scenarios' && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch">
              {(rawData.scenarios || rawData.data?.scenarios || [])?.map((sc: VisualSchemeScenario, idx: number) => {
                const badgeColor =
                  idx === 0
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30'
                    : idx === 1
                      ? 'bg-[var(--accent-subtle)] text-[var(--primary-color)] border-[var(--accent-border)]'
                      : 'bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-500/30';

                return (
                  <div
                    key={idx}
                    className="p-4 sm:p-5 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-900/40 flex flex-col justify-between space-y-3.5"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2 border-b border-zinc-200/60 dark:border-zinc-800 pb-2">
                        <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider block">
                          {sc.label || `CENÁRIO ${idx + 1}`}
                        </span>
                        {sc.badge && (
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${badgeColor}`}>
                            {sc.badge}
                          </span>
                        )}
                      </div>

                      <h4 className="font-heading font-black text-sm text-zinc-900 dark:text-zinc-100">
                        {sc.title}
                      </h4>

                      {(sc.desc || sc.description) && (
                        <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed font-normal">
                          {sc.desc || sc.description}
                        </p>
                      )}

                      {sc.conduct && (
                        <div className="p-3 rounded-xl bg-white dark:bg-[#121215] border border-zinc-200/80 dark:border-zinc-800/80 space-y-1">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 block flex items-center gap-1">
                            <CheckCircle2 className="w-3 h-3" /> Conduta Recomendada
                          </span>
                          <p className="text-xs font-semibold text-zinc-800 dark:text-zinc-200 leading-snug">
                            {sc.conduct}
                          </p>
                        </div>
                      )}
                    </div>

                    {sc.alert && (
                      <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-[11px] text-amber-900 dark:text-amber-300 font-medium leading-snug">
                        <strong className="block font-bold text-amber-950 dark:text-amber-200 mb-0.5">
                          ⚡ Alerta de Prova:
                        </strong>
                        {sc.alert}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Bloco de Farmacoterapia Comparada (Opcional) */}
            {rawData.pharmacotherapy && (
              <div className="p-4 sm:p-5 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-100/40 dark:bg-zinc-900/20 space-y-4">
                <div className="flex items-center gap-2 border-b border-zinc-200/60 dark:border-zinc-800 pb-2">
                  <Pill className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span className="font-heading font-bold text-xs sm:text-sm text-zinc-900 dark:text-zinc-100">
                    {rawData.pharmacotherapy.title || 'Manejo Farmacológico Comparado'}
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {rawData.pharmacotherapy.columns?.map((col: VisualSchemePharmacotherapyColumn, idx: number) => (
                    <div key={idx} className="space-y-2">
                      <h5 className="font-bold text-xs text-zinc-800 dark:text-zinc-200">
                        {col.title}
                      </h5>
                      <ul className="text-xs space-y-1.5 text-zinc-600 dark:text-zinc-400 leading-relaxed">
                        {col.items?.map((it: string, i: number) => (
                          <li key={i} className="flex items-start gap-1.5">
                            <span className="w-1 h-1 rounded-full bg-emerald-500 mt-1.5 shrink-0" />
                            <span>{it}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Alerta de Rodapé */}
            {rawData.footerAlert && (
              <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/25 flex items-start gap-2.5 text-xs text-rose-950 dark:text-rose-200 font-medium">
                <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                <div>
                  <strong className="block font-bold mb-0.5">
                    {rawData.footerAlert.title || 'Ponto Crítico em Prova:'}
                  </strong>
                  {rawData.footerAlert.text}
                </div>
              </div>
            )}
          </div>
        )}

        {/* MODELO 5: MATRIZ 4 QUADRANTES (2x2) */}
        {schemeType === 'matrix-4q' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5 items-stretch">
            {(rawData.quadrants || rawData.data?.quadrants || [])?.map((quad: VisualSchemeQuadrant, idx: number) => {
              const colorSchemes = [
                { border: 'border-rose-500/30', bg: 'bg-rose-500/5', text: 'text-rose-700 dark:text-rose-400', badge: 'bg-rose-500/15 text-rose-700 dark:text-rose-400', dot: 'bg-rose-500', alert: 'bg-rose-500/10 border-rose-500/25 text-rose-900 dark:text-rose-300' },
                { border: 'border-amber-500/30', bg: 'bg-amber-500/5', text: 'text-amber-700 dark:text-amber-400', badge: 'bg-amber-500/15 text-amber-700 dark:text-amber-400', dot: 'bg-amber-500', alert: 'bg-amber-500/10 border-amber-500/25 text-amber-900 dark:text-amber-300' },
                { border: 'border-[var(--accent-border)]', bg: 'bg-[var(--accent-subtle)]', text: 'text-[var(--primary-color)]', badge: 'bg-[var(--accent-subtle)] text-[var(--primary-color)]', dot: 'bg-[var(--primary-color)]', alert: 'bg-[var(--accent-subtle)] border-[var(--accent-border)] text-[var(--primary-color)]' },
                { border: 'border-purple-500/30', bg: 'bg-purple-500/5', text: 'text-purple-700 dark:text-purple-400', badge: 'bg-purple-500/15 text-purple-700 dark:text-purple-400', dot: 'bg-purple-500', alert: 'bg-purple-500/10 border-purple-500/25 text-purple-900 dark:text-purple-300' }
              ];
              const scheme = colorSchemes[idx % colorSchemes.length];

              return (
                <div
                  key={idx}
                  className={`rounded-2xl border ${scheme.border} ${scheme.bg} p-4 sm:p-5 flex flex-col justify-between space-y-4`}
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between border-b border-zinc-200/40 dark:border-zinc-800 pb-2">
                      <span className={`font-heading font-black text-sm ${scheme.text}`}>
                        {quad.title}
                      </span>
                      {quad.percentage && (
                        <span className={`text-[11px] font-bold px-2 py-0.5 rounded-md ${scheme.badge}`}>
                          {quad.percentage}
                        </span>
                      )}
                    </div>
                    {quad.subtitle && (
                      <div className={`text-xs font-bold ${scheme.text}`}>
                        ★ {quad.subtitle}
                      </div>
                    )}
                    <ul className="text-xs space-y-2 text-zinc-700 dark:text-zinc-300 leading-relaxed">
                      {quad.items?.map((it: string, i: number) => (
                        <li key={i} className="flex items-start gap-2">
                          <span className={`w-1.5 h-1.5 rounded-full ${scheme.dot} mt-1.5 shrink-0`} />
                          <span>{it}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  {quad.alert && (
                    <div className={`p-3 rounded-xl border ${scheme.alert} text-xs font-medium leading-snug`}>
                      <strong className="block font-bold mb-0.5">
                        🚫 Prova:
                      </strong>
                      {quad.alert}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* MODELO 6: LINHA DO TEMPO / CRONOLOGIA CLÍNICA */}
        {schemeType === 'timeline' && (
          <div className="space-y-4">
            {(rawData.events || rawData.steps || []).map((ev: VisualSchemeEvent, idx: number) => (
              <div
                key={idx}
                className="flex items-start gap-4 p-4 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/30"
              >
                <div
                  className="min-w-[2.5rem] min-h-[2.5rem] max-w-[140px] px-3 py-1.5 rounded-xl flex items-center justify-center text-center text-white text-xs font-bold shrink-0 shadow-xs leading-tight"
                  style={{ backgroundColor: accentConfig.primaryHex }}
                >
                  {ev.time || `${idx + 1}º`}
                </div>
                <div className="space-y-1 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="font-heading font-black text-sm text-zinc-900 dark:text-zinc-100">
                      {ev.title}
                    </h4>
                    {ev.badge && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30">
                        {ev.badge}
                      </span>
                    )}
                  </div>
                  {(ev.desc || ev.description) && (
                    <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                      {ev.desc || ev.description}
                    </p>
                  )}
                  {ev.conduct && (
                    <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400 mt-1">
                      ➔ {ev.conduct}
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* MODELO 7: MATRIZ DE CRITÉRIOS / CHAVE-VALOR (MATRIX) */}
        {schemeType === 'matrix' && (
          <div className="divide-y divide-zinc-200/80 dark:divide-zinc-800 rounded-2xl border border-zinc-200 dark:border-zinc-800 overflow-hidden bg-zinc-50/40 dark:bg-zinc-900/30">
            {(rawData.rows || []).map((row, idx) => (
              <div
                key={idx}
                className="flex flex-col sm:flex-row sm:items-baseline gap-1 sm:gap-4 px-4 py-3 text-xs sm:text-[13px]"
              >
                {(row.label || row.title) && (
                  <span className="font-bold text-zinc-900 dark:text-zinc-100 sm:w-56 shrink-0">
                    {row.label || row.title}
                  </span>
                )}
                <span className="text-zinc-700 dark:text-zinc-300 leading-relaxed">
                  {row.value || row.desc || row.description}
                </span>
              </div>
            ))}
          </div>
        )}

        {/* MODELO 8: FLUXOGRAMA DE DECISÃO INTUITIVO COM SETAS E RAMIFICAÇÕES */}
        {schemeType === 'flowchart' && (() => {
          const nodes = rawData.nodes || [];
          const edges = rawData.edges || rawData.connections || [];
          const nodeMap = new Map(nodes.map((n, i) => [n.id || String(i + 1), n]));
          const renderedIds = new Set<string>();

          const getNodeStyle = (node: VisualSchemeFlowNode) => {
            const isDecision = node.type === 'decision' || node.shape === 'diamond';
            const isAction = node.type === 'action';
            const isOutcome = node.type === 'outcome';
            if (isDecision) {
              return {
                box: 'border-amber-500/45 bg-amber-500/8 dark:bg-amber-500/10',
                badge: 'bg-amber-600 text-white',
                tag: 'Decisão'
              };
            }
            if (isAction) {
              return {
                box: 'border-emerald-500/40 bg-emerald-500/8 dark:bg-emerald-500/10',
                badge: 'bg-emerald-600 text-white',
                tag: 'Conduta'
              };
            }
            if (isOutcome) {
              return {
                box: 'border-[var(--accent-border)] bg-[var(--accent-subtle)]',
                badge: 'text-white',
                tag: 'Desfecho'
              };
            }
            return {
              box: 'border-zinc-200 dark:border-zinc-800 bg-zinc-50/80 dark:bg-zinc-900/50',
              badge: 'bg-zinc-700 dark:bg-zinc-600 text-white',
              tag: ''
            };
          };

          const renderFlowNode = (node: VisualSchemeFlowNode, edgeLabel?: string) => {
            const st = getNodeStyle(node);
            const isOutcome = node.type === 'outcome';
            return (
              <div className="flex flex-col items-center w-full">
                {edgeLabel && (
                  <div className="flex flex-col items-center my-1">
                    <div className="w-px h-2.5 bg-zinc-300 dark:bg-zinc-700" />
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-700">
                      {edgeLabel}
                    </span>
                    <ArrowDown className="w-3.5 h-3.5 text-zinc-400 dark:text-zinc-500 -mt-0.5" />
                  </div>
                )}
                <div className={`w-full rounded-xl border px-3.5 py-2.5 text-center shadow-2xs ${st.box}`}>
                  {st.tag && (
                    <span
                      className={`inline-block mb-1 px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider ${st.badge}`}
                      style={isOutcome ? { backgroundColor: accentConfig.primaryHex } : undefined}
                    >
                      {st.tag}
                    </span>
                  )}
                  <p className="text-xs sm:text-[13px] font-semibold text-zinc-900 dark:text-zinc-100 whitespace-pre-line leading-snug">
                    {node.label || node.title}
                  </p>
                </div>
              </div>
            );
          };

          const elements: React.ReactNode[] = [];
          for (let i = 0; i < nodes.length; i++) {
            const node = nodes[i];
            const nodeId = node.id || String(i + 1);
            if (renderedIds.has(nodeId)) continue;
            renderedIds.add(nodeId);

            const outgoing = edges.filter((e) => e.from === nodeId);
            const incomingFromRendered = edges.find((e) => e.to === nodeId && renderedIds.has(e.from || ''));
            const showTopArrow = elements.length > 0;

            elements.push(
              <div key={nodeId} className="flex flex-col items-center w-full max-w-2xl mx-auto">
                {showTopArrow && (
                  <div className="flex flex-col items-center my-1">
                    <div className="w-px h-3 bg-zinc-300 dark:bg-zinc-700" />
                    {incomingFromRendered?.label && (
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-700 mb-0.5">
                        {incomingFromRendered.label}
                      </span>
                    )}
                    <ArrowDown className="w-4 h-4 text-zinc-400 dark:text-zinc-500 -mt-1" />
                  </div>
                )}

                {renderFlowNode(node)}

                {/* Ramificação em 2 colunas quando o nó de decisão bifurca */}
                {outgoing.length >= 2 && outgoing.length <= 3 && (() => {
                  const branchTargets = outgoing
                    .map((edge) => ({ edge, target: edge.to ? nodeMap.get(edge.to) : undefined }))
                    .filter((b): b is { edge: VisualSchemeFlowEdge; target: VisualSchemeFlowNode } =>
                      Boolean(b.target && !renderedIds.has(b.target.id || ''))
                    );
                  if (branchTargets.length < 2) return null;
                  branchTargets.forEach((b) => {
                    if (b.target.id) renderedIds.add(b.target.id);
                  });
                  return (
                    <div className="w-full flex flex-col items-center mt-1">
                      <div className="w-px h-3 bg-zinc-300 dark:bg-zinc-700" />
                      <div
                        className={`w-full grid grid-cols-1 ${
                          branchTargets.length === 2 ? 'md:grid-cols-2' : 'md:grid-cols-3'
                        } gap-3 items-start`}
                      >
                        {branchTargets.map((b, bIdx) => (
                          <div key={bIdx} className="flex flex-col items-center">
                            {renderFlowNode(b.target, b.edge.label || `Via ${bIdx + 1}`)}
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })()}
              </div>
            );
          }

          return <div className="flex flex-col items-center py-1">{elements}</div>;
        })()}

        {/* FALLBACK DEFENSIVO (CASO TIPO DESCONHECIDO MAS HAJA DADOS ESTRUTURADOS) */}
        {!['bipolar', 'pipeline', 'step-up', 'scenarios', 'matrix-4q', 'timeline', 'matrix', 'flowchart'].includes(schemeType) && (
          <div className="p-4 rounded-2xl bg-zinc-100/50 dark:bg-zinc-900/50 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-600 dark:text-zinc-400">
            {rawData.rows && Array.isArray(rawData.rows) ? (
              <div className="space-y-2">
                {rawData.rows.map((row, idx) => (
                  <div key={idx} className="flex flex-col sm:flex-row gap-1 sm:gap-3">
                    {(row.label || row.title) && (
                      <strong className="text-zinc-900 dark:text-zinc-100 sm:w-52 shrink-0">
                        {row.label || row.title}:
                      </strong>
                    )}
                    <span>{row.value || row.desc || row.description}</span>
                  </div>
                ))}
              </div>
            ) : (
              rawData.description || rawData.text || rawData.desc || (
                <pre className="text-[11px] overflow-x-auto whitespace-pre-wrap font-mono">
                  {JSON.stringify(rawData, null, 2)}
                </pre>
              )
            )}
          </div>
        )}
      </div>
    </div>
  );
};
