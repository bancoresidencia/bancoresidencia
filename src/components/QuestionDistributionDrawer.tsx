'use client';

import React, { useMemo } from 'react';
import { PieChart, Scale, X, Minus, Plus, Play, Loader2, RotateCcw } from 'lucide-react';
import { useOverlayDismiss } from '@/hooks/useOverlayDismiss';

export interface DistributionItem {
  id: string;
  name: string;
  category: string;
  availableCount?: number | null;
}

interface QuestionDistributionDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  items: DistributionItem[];
  quotas: Record<string, number>;
  totalCount: number;
  hasCustomQuotas: boolean;
  primaryHex: string;
  bgRgba: string;
  borderRgba: string;
  isCreateListMode: boolean;
  isStarting: boolean;
  maxAvailableTotal: number | null;
  onChangeItemQuota: (itemName: string, nextValue: number) => void;
  onSelectTotalPreset: (nextTotal: number) => void;
  onBalanceEqually: () => void;
  onResetCustom: () => void;
  onStartWithDistribution: () => Promise<void> | void;
}

const SEGMENT_PALETTE = [
  '#2563eb',
  '#0d9488',
  '#d97706',
  '#7c3aed',
  '#e11d48',
  '#059669',
  '#ea580c',
  '#4f46e5'
];

const QUICK_TOTALS = [20, 50, 100];
const MAX_QUESTIONS = 200;

export const QuestionDistributionDrawer: React.FC<QuestionDistributionDrawerProps> = ({
  isOpen,
  onClose,
  items,
  quotas,
  totalCount,
  hasCustomQuotas,
  primaryHex,
  bgRgba,
  borderRgba,
  isCreateListMode,
  isStarting,
  maxAvailableTotal,
  onChangeItemQuota,
  onSelectTotalPreset,
  onBalanceEqually,
  onResetCustom,
  onStartWithDistribution
}) => {
  useOverlayDismiss({ isOpen, onClose });

  const sumAllocated = useMemo(() => {
    return items.reduce((acc, item) => acc + (quotas[item.name] ?? 0), 0);
  }, [items, quotas]);

  const effectiveTotal = sumAllocated > 0 ? sumAllocated : totalCount;

  if (!isOpen) return null;

  const startCount =
    maxAvailableTotal === null ? effectiveTotal : Math.min(effectiveTotal, maxAvailableTotal);

  return (
    <>
      <div
        className="fixed inset-0 z-45 bg-black/45 backdrop-blur-2xs"
        onClick={onClose}
        aria-hidden="true"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label="Distribuição de Questões"
        className="fixed inset-x-3 bottom-[calc(4.25rem+env(safe-area-inset-bottom,0px))] md:inset-x-auto md:bottom-16 md:right-6 md:w-[500px] max-h-[80dvh] z-50 bg-[var(--bg-card,#ffffff)] dark:bg-[#121215] border border-[var(--card-border,#e4e4e7)] dark:border-zinc-800 rounded-2xl shadow-2xl p-4 sm:p-5 flex flex-col text-zinc-900 dark:text-zinc-100 animate-in slide-in-from-bottom-3 duration-200"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-zinc-200 dark:border-zinc-800">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0 border"
              style={{
                backgroundColor: bgRgba,
                borderColor: borderRgba,
                color: primaryHex
              }}
            >
              <PieChart className="w-4 h-4" />
            </div>
            <h3 className="text-sm font-bold text-zinc-900 dark:text-white tracking-tight truncate">
              Distribuição de Questões
            </h3>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-lg transition-colors cursor-pointer shrink-0"
            aria-label="Fechar distribuição"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Quantidade Total Sincronizada + Ações Rápidas */}
        <div className="py-3 border-b border-zinc-200/80 dark:border-zinc-800/80 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-bold uppercase tracking-[0.06em] text-zinc-500 dark:text-zinc-400 mr-0.5">
                Total
              </span>
              {QUICK_TOTALS.map((preset) => {
                const isActive = totalCount === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => onSelectTotalPreset(preset)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold tabular-nums transition-all cursor-pointer ${
                      isActive
                        ? 'text-white shadow-2xs'
                        : 'bg-zinc-100 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white border border-zinc-200 dark:border-zinc-800'
                    }`}
                    style={isActive ? { backgroundColor: primaryHex } : undefined}
                  >
                    {preset}
                  </button>
                );
              })}

              <input
                type="number"
                min={1}
                max={MAX_QUESTIONS}
                value={totalCount}
                onChange={(e) => {
                  const parsed = parseInt(e.target.value, 10);
                  if (!Number.isNaN(parsed)) {
                    onSelectTotalPreset(Math.max(1, Math.min(MAX_QUESTIONS, parsed)));
                  }
                }}
                aria-label="Quantidade total de questões"
                className="w-16 text-center font-bold text-base sm:text-xs tabular-nums bg-zinc-50 dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-lg py-1 text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]/30 focus:border-[var(--primary-color)]"
              />
            </div>

            <div className="flex items-center gap-1.5">
              {items.length > 1 && (
                <button
                  type="button"
                  onClick={onBalanceEqually}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1.5 rounded-lg border transition-colors cursor-pointer"
                  style={{
                    backgroundColor: bgRgba,
                    borderColor: borderRgba,
                    color: primaryHex
                  }}
                  title="Dividir igualmente o total entre todos os itens"
                >
                  <Scale className="w-3 h-3" />
                  <span>Equilibrar</span>
                </button>
              )}

              {hasCustomQuotas && (
                <button
                  type="button"
                  onClick={onResetCustom}
                  className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-1.5 rounded-lg text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                  title="Voltar para distribuição automática"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Padrão</span>
                </button>
              )}
            </div>
          </div>

          {/* Barra Segmentada de Proporção (Stacked Bar) */}
          <div className="h-2.5 w-full rounded-full bg-zinc-100 dark:bg-zinc-900 overflow-hidden flex border border-zinc-200/80 dark:border-zinc-800">
            {items.map((item, idx) => {
              const count = quotas[item.name] ?? 0;
              if (count <= 0 || effectiveTotal <= 0) return null;
              const widthPct = (count / effectiveTotal) * 100;
              const color = SEGMENT_PALETTE[idx % SEGMENT_PALETTE.length];
              return (
                <div
                  key={item.id}
                  style={{ width: `${widthPct}%`, backgroundColor: color }}
                  className="h-full transition-all duration-200 first:rounded-l-full last:rounded-r-full"
                  title={`${item.name}: ${count} questões (${Math.round(widthPct)}%)`}
                />
              );
            })}
          </div>
        </div>

        {/* Lista de Itens Distribuíveis */}
        <div className="overflow-y-auto flex-1 min-h-0 space-y-2 py-3 pr-1 custom-scrollbar">
          {items.map((item, idx) => {
            const currentCount = quotas[item.name] ?? 0;
            const pct = effectiveTotal > 0 ? Math.round((currentCount / effectiveTotal) * 100) : 0;
            const dotColor = SEGMENT_PALETTE[idx % SEGMENT_PALETTE.length];
            const itemMax = Math.min(
              MAX_QUESTIONS,
              item.availableCount && item.availableCount > 0 ? item.availableCount : MAX_QUESTIONS
            );
            const sliderMax = items.length === 1
              ? itemMax
              : Math.max(Math.min(itemMax, Math.max(totalCount, 50)), currentCount, 10);

            return (
              <div
                key={item.id}
                className="p-3 rounded-xl bg-zinc-50/90 dark:bg-zinc-900/70 border border-zinc-200/80 dark:border-zinc-800 space-y-2 transition-colors"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: dotColor }}
                    />
                    <span className="text-[10px] uppercase font-bold px-1.5 py-0.5 rounded bg-zinc-200/70 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 shrink-0">
                      {item.category}
                    </span>
                    <span className="font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                      {item.name}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0 tabular-nums">
                    {typeof item.availableCount === 'number' && (
                      <span className="text-[10px] text-zinc-400 dark:text-zinc-500 hidden sm:inline">
                        ({item.availableCount.toLocaleString('pt-BR')} disp.)
                      </span>
                    )}
                    <span className="text-xs font-bold text-zinc-900 dark:text-white">
                      {currentCount}
                    </span>
                    <span className="text-[11px] text-zinc-500 dark:text-zinc-400 w-9 text-right">
                      {pct}%
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2.5">
                  <input
                    type="range"
                    min={0}
                    max={sliderMax}
                    value={currentCount}
                    onChange={(e) => onChangeItemQuota(item.name, parseInt(e.target.value, 10) || 0)}
                    aria-label={`Quantidade de questões de ${item.name}`}
                    className="flex-1 h-1.5 bg-zinc-200 dark:bg-zinc-800 rounded-lg appearance-none cursor-pointer"
                    style={{ accentColor: dotColor }}
                  />

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onChangeItemQuota(item.name, Math.max(0, currentCount - 1))}
                      className="w-7 h-7 flex items-center justify-center rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300 transition-colors cursor-pointer"
                      title="Remover 1 questão"
                      aria-label={`Diminuir questões de ${item.name}`}
                    >
                      <Minus className="w-3 h-3" />
                    </button>

                    <input
                      type="number"
                      min={0}
                      max={itemMax}
                      value={currentCount}
                      onChange={(e) => {
                        const parsed = parseInt(e.target.value, 10);
                        onChangeItemQuota(
                          item.name,
                          Number.isNaN(parsed) ? 0 : Math.max(0, Math.min(itemMax, parsed))
                        );
                      }}
                      aria-label={`Número de questões de ${item.name}`}
                      className="w-12 text-center text-base sm:text-xs font-bold tabular-nums bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg py-1 text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]/30 focus:border-[var(--primary-color)]"
                    />

                    <button
                      type="button"
                      onClick={() => onChangeItemQuota(item.name, Math.min(itemMax, currentCount + 1))}
                      className="w-7 h-7 flex items-center justify-center rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300 transition-colors cursor-pointer"
                      title="Adicionar 1 questão"
                      aria-label={`Aumentar questões de ${item.name}`}
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer */}
        <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded-xl text-xs font-semibold text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            Fechar
          </button>

          <button
            type="button"
            disabled={isStarting || sumAllocated === 0 || maxAvailableTotal === 0}
            onClick={onStartWithDistribution}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-white font-bold text-xs transition-all cursor-pointer shadow-md hover:opacity-95 disabled:opacity-50 disabled:cursor-not-allowed ${
              isStarting ? 'cursor-wait' : ''
            }`}
            style={{
              backgroundColor: primaryHex
            }}
          >
            {isStarting ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin text-white" />
                <span>Iniciando...</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5 fill-white" />
                <span className="tabular-nums">
                  {isCreateListMode ? 'Criar e Iniciar' : 'Iniciar'} ({startCount})
                </span>
              </>
            )}
          </button>
        </div>
      </div>
    </>
  );
};
