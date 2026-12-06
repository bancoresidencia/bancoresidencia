'use client';

import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, Layers, ShieldCheck } from 'lucide-react';
import { cn } from '@/components/ui/cn';
import { MaterialInlineText } from './MaterialInlineText';

export interface ClassificationExplorerItem {
  id?: string;
  label: string;
  badge?: string;
  summary: string;
  criteria?: string[];
  conduct?: string;
  trap?: string;
  highlightZone?: 'top' | 'middle' | 'lower' | 'all' | 'diffuse';
}

export interface ClassificationExplorerPayload {
  title?: string;
  subtitle?: string;
  organ?: 'uterus' | 'pelvis' | 'liver' | 'heart' | 'lung' | 'kidney' | 'abdomen' | 'skin' | 'none';
  items?: ClassificationExplorerItem[];
}

const OrganSchematicSvg: React.FC<{
  organ: NonNullable<ClassificationExplorerPayload['organ']>;
  zone?: ClassificationExplorerItem['highlightZone'];
}> = ({ organ, zone = 'all' }) => {
  if (organ === 'none') return null;

  const isTop = zone === 'top' || zone === 'all' || zone === 'diffuse';
  const isMid = zone === 'middle' || zone === 'all' || zone === 'diffuse';
  const isLow = zone === 'lower' || zone === 'all' || zone === 'diffuse';

  const activeFill = 'var(--primary-color)';
  const mutedFill = 'currentColor';

  if (organ === 'uterus' || organ === 'pelvis') {
    return (
      <svg viewBox="0 0 180 160" className="w-full max-w-[170px] h-auto mx-auto text-zinc-300 dark:text-zinc-700" aria-hidden="true">
        {/* Tubas uterinas */}
        <path d="M56 46 C36 38, 22 44, 18 58" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" />
        <path d="M124 46 C144 38, 158 44, 162 58" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" />
        <circle cx="20" cy="64" r="6" fill={mutedFill} opacity="0.5" />
        <circle cx="160" cy="64" r="6" fill={mutedFill} opacity="0.5" />
        {/* Fundo / Corpo Uterino (top) */}
        <path
          d="M52 44 C64 26, 116 26, 128 44 L116 86 L64 86 Z"
          fill={isTop ? activeFill : mutedFill}
          fillOpacity={isTop ? 0.25 : 0.15}
          stroke={isTop ? activeFill : 'currentColor'}
          strokeWidth="2.5"
        />
        {/* Endométrio / Cavidade (middle) */}
        <path
          d="M72 52 L108 52 L98 92 L82 92 Z"
          fill={isMid ? activeFill : mutedFill}
          fillOpacity={isMid ? 0.45 : 0.18}
          stroke={isMid ? activeFill : 'currentColor'}
          strokeWidth="1.8"
        />
        {/* Colo e Canal Vaginal (lower) */}
        <path
          d="M76 92 L104 92 L108 140 L72 140 Z"
          fill={isLow ? activeFill : mutedFill}
          fillOpacity={isLow ? 0.32 : 0.14}
          stroke={isLow ? activeFill : 'currentColor'}
          strokeWidth="2.2"
        />
      </svg>
    );
  }

  if (organ === 'lung') {
    return (
      <svg viewBox="0 0 180 150" className="w-full max-w-[165px] h-auto mx-auto text-zinc-300 dark:text-zinc-700" aria-hidden="true">
        <path d="M90 16 L90 52 M90 52 L66 72 M90 52 L114 72" fill="none" stroke="currentColor" strokeWidth="6" strokeLinecap="round" />
        <path d="M74 44 C48 42, 30 74, 32 114 C33 128, 58 132, 76 124 Z" fill={isTop ? activeFill : mutedFill} fillOpacity={isTop ? 0.28 : 0.15} stroke={isTop ? activeFill : 'currentColor'} strokeWidth="2.2" />
        <path d="M106 44 C132 42, 150 74, 148 114 C147 128, 122 132, 104 124 Z" fill={isLow ? activeFill : mutedFill} fillOpacity={isLow ? 0.28 : 0.15} stroke={isLow ? activeFill : 'currentColor'} strokeWidth="2.2" />
      </svg>
    );
  }

  if (organ === 'heart') {
    return (
      <svg viewBox="0 0 160 150" className="w-full max-w-[155px] h-auto mx-auto text-zinc-300 dark:text-zinc-700" aria-hidden="true">
        <path
          d="M80 132 C42 108, 24 80, 26 54 C28 34, 48 24, 68 34 C74 37, 78 43, 80 48 C82 43, 86 37, 92 34 C112 24, 132 34, 134 54 C136 80, 118 108, 80 132 Z"
          fill={isMid || isTop ? activeFill : mutedFill}
          fillOpacity={isMid || isTop ? 0.28 : 0.16}
          stroke={isMid || isTop ? activeFill : 'currentColor'}
          strokeWidth="2.5"
        />
      </svg>
    );
  }

  // Fallback anatômico em camadas (pele / abdome / fígado / rim)
  return (
    <svg viewBox="0 0 180 140" className="w-full max-w-[165px] h-auto mx-auto text-zinc-300 dark:text-zinc-700" aria-hidden="true">
      <rect x="24" y="20" width="132" height="28" rx="8" fill={isTop ? activeFill : mutedFill} fillOpacity={isTop ? 0.35 : 0.15} stroke={isTop ? activeFill : 'currentColor'} strokeWidth="2" />
      <rect x="24" y="56" width="132" height="28" rx="8" fill={isMid ? activeFill : mutedFill} fillOpacity={isMid ? 0.35 : 0.15} stroke={isMid ? activeFill : 'currentColor'} strokeWidth="2" />
      <rect x="24" y="92" width="132" height="28" rx="8" fill={isLow ? activeFill : mutedFill} fillOpacity={isLow ? 0.35 : 0.15} stroke={isLow ? activeFill : 'currentColor'} strokeWidth="2" />
    </svg>
  );
};

export const MaterialClassificationExplorer: React.FC<{
  data: ClassificationExplorerPayload;
}> = ({ data }) => {
  const items = Array.isArray(data.items) ? data.items : [];
  const [selectedIdx, setSelectedIdx] = useState(0);

  if (items.length === 0) return null;
  const safeIdx = selectedIdx < items.length ? selectedIdx : 0;
  const active = items[safeIdx];
  const organ = data.organ || 'none';

  return (
    <section className="my-5 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-[var(--bg-subtle,#f8fafc)] dark:bg-[#151519] p-4 sm:p-5 space-y-4">
      <div className="flex items-start gap-2.5">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[var(--accent-border)] bg-[var(--accent-subtle)] text-[var(--primary-color)]">
          <Layers className="h-4 w-4" strokeWidth={1.8} />
        </div>
        <div className="min-w-0">
          <p className="ds-overline text-[var(--primary-color)]">Classificação Interativa</p>
          {data.title && (
            <h4 className="text-sm sm:text-base font-semibold text-zinc-900 dark:text-zinc-100 leading-snug">
              {data.title}
            </h4>
          )}
          {data.subtitle && (
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">{data.subtitle}</p>
          )}
        </div>
      </div>

      {/* Botões clicáveis de seleção */}
      <div className="flex flex-wrap gap-1.5" role="tablist" aria-label={data.title || 'Classificação'}>
        {items.map((item, idx) => {
          const isCurrent = idx === safeIdx;
          return (
            <button
              key={item.id || `${item.label}-${idx}`}
              type="button"
              role="tab"
              aria-selected={isCurrent}
              onClick={() => setSelectedIdx(idx)}
              className={cn(
                'px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer',
                isCurrent
                  ? 'bg-[var(--primary-color)] text-white border-[var(--primary-color)] shadow-xs'
                  : 'bg-[var(--bg-card,#ffffff)] dark:bg-[#121215] text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800 hover:border-[var(--primary-color)]/60'
              )}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      {/* Painel de detalhe + SVG anatômico opcional */}
      <div
        className={cn(
          'rounded-xl border border-zinc-200 dark:border-zinc-800 bg-[var(--bg-card,#ffffff)] dark:bg-[#121215] p-4 gap-4',
          organ !== 'none' ? 'grid grid-cols-1 md:grid-cols-[170px_1fr] items-center' : 'space-y-3'
        )}
      >
        {organ !== 'none' && (
          <div className="flex flex-col items-center justify-center rounded-xl bg-zinc-50/80 dark:bg-zinc-900/50 border border-zinc-200/70 dark:border-zinc-800/70 p-3">
            <OrganSchematicSvg organ={organ} zone={active.highlightZone} />
            <span className="mt-2 text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 text-center">
              {active.label}
            </span>
          </div>
        )}

        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h5 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">{active.label}</h5>
            {active.badge && (
              <span className="rounded-full bg-[var(--accent-subtle)] border border-[var(--accent-border)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--primary-color)]">
                {active.badge}
              </span>
            )}
          </div>

          <p className="text-xs sm:text-[13px] text-zinc-700 dark:text-zinc-300 leading-relaxed">
            <MaterialInlineText text={active.summary} />
          </p>

          {Array.isArray(active.criteria) && active.criteria.length > 0 && (
            <ul className="space-y-1 text-xs text-zinc-700 dark:text-zinc-300">
              {active.criteria.map((c, cIdx) => (
                <li key={cIdx} className="flex items-start gap-2">
                  <CheckCircle2 className="h-3.5 w-3.5 text-[var(--primary-color)] mt-0.5 shrink-0" />
                  <span><MaterialInlineText text={c} /></span>
                </li>
              ))}
            </ul>
          )}

          {active.conduct && (
            <div className="rounded-lg bg-emerald-500/10 border border-emerald-500/25 px-3 py-2 text-xs text-emerald-900 dark:text-emerald-200 flex items-start gap-2">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 mt-0.5 shrink-0" />
              <span>
                <strong>Conduta: </strong>
                <MaterialInlineText text={active.conduct} />
              </span>
            </div>
          )}

          {active.trap && (
            <div className="rounded-lg bg-amber-500/10 border border-amber-500/25 px-3 py-2 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2">
              <AlertTriangle className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400 mt-0.5 shrink-0" />
              <span>
                <strong>Armadilha: </strong>
                <MaterialInlineText text={active.trap} />
              </span>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
