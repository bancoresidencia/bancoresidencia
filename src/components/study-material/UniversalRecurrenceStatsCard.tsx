'use client';

import React, { useState, useMemo, useEffect } from 'react';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell
} from 'recharts';
import {
  BarChart3,
  ShieldCheck,
  Building2,
  Target,
  AlertTriangle,
  ListChecks,
  ChevronRight
} from 'lucide-react';
import { useTheme } from '@/context/ThemeContext';
import {
  FocusExamAnalytics,
  RecurrenceSliceItem,
  BancaPatternDetail,
  SubSubfocoPointItem
} from '@/types/analytics';
import { renderFormattedMedicalText } from '@/utils/textSanitizer';

interface UniversalRecurrenceStatsCardProps {
  analytics?: FocusExamAnalytics | null;
  slices?: RecurrenceSliceItem[];
  totalQuestions?: number;
  focusTitle?: string;
  /** Banca selecionada externamente ao montar o componente (ex: filtro do quiz) */
  initialBanca?: string;
  /** Chamado ao clicar num subfoco com o nome do subfoco e banca ativa */
  onSelectSubfocus?: (subfocoName: string, banca: string) => void;
}

export function UniversalRecurrenceStatsCard({
  analytics,
  slices: customSlices,
  totalQuestions: customTotal,
  focusTitle,
  initialBanca,
  onSelectSubfocus
}: UniversalRecurrenceStatsCardProps) {
  const { mode, accentConfig } = useTheme();
  const isDark = mode === 'dark';

  // 1. Estado de Filtro de Banca & Fixação
  const [selectedBanca, setSelectedBanca] = useState<string>(initialBanca || 'Todas');
  const [selectedIndex, setSelectedIndex] = useState<number>(0);
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [expandedSubfoco, setExpandedSubfoco] = useState<string | null>(null);
  const [isPieAnimationDone, setIsPieAnimationDone] = useState<boolean>(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setIsPieAnimationDone(true);
    }, 1200);
    return () => clearTimeout(timer);
  }, [selectedBanca]);

  // 2. Bancas disponíveis para filtro — ordenadas (Todas -> populares -> maior N)
  const availableBancas = useMemo(() => {
    const popularOrder = new Map<string, number>([
      ['ENARE / ENAMED', 1],
      ['ENARE', 2],
      ['USP-SP', 3],
      ['UNICAMP', 4],
      ['SUS-SP', 5],
      ['PSU-MG', 6],
      ['AMP', 7],
      ['SES-PE', 8],
      ['IAMSPE', 9],
      ['SCMSP', 10],
      ['UFRJ', 11]
    ]);
    const entries: Array<{ key: string; total: number }> = [];
    if (analytics?.bancaBreakdown) {
      Object.entries(analytics.bancaBreakdown).forEach(([bancaKey, val]) => {
        const totalN = (val as { totalQuestions?: number })?.totalQuestions ?? 0;
        if (totalN >= 1) {
          entries.push({ key: bancaKey, total: totalN });
        }
      });
    }
    entries.sort((a, b) => {
      const popA = popularOrder.get(a.key.toUpperCase()) ?? 999;
      const popB = popularOrder.get(b.key.toUpperCase()) ?? 999;
      if (popA !== popB) return popA - popB;
      if (b.total !== a.total) return b.total - a.total;
      return a.key.localeCompare(b.key, 'pt-BR');
    });
    return ['Todas', ...entries.map((e) => e.key)];
  }, [analytics]);

  // 3. Fatias e totais reativos à banca selecionada
  const { currentSlices, currentTotal, isSmallSample } = useMemo(() => {
    const baseSlices = analytics?.donutSlices || customSlices || [];
    const baseTotal =
      analytics?.totalQuestions ||
      customTotal ||
      baseSlices.reduce((acc, s) => acc + s.questionCount, 0);

    if (selectedBanca === 'Todas') {
      return { currentSlices: baseSlices, currentTotal: baseTotal, isSmallSample: false };
    }

    // Busca exata ou por correspondência aproximada em bancaBreakdown
    const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
    const targetNorm = norm(selectedBanca);

    let bancaData = analytics?.bancaBreakdown?.[selectedBanca];
    if (!bancaData && analytics?.bancaBreakdown) {
      for (const [key, val] of Object.entries(analytics.bancaBreakdown)) {
        const keyNorm = norm(key);
        if (keyNorm.includes(targetNorm) || targetNorm.includes(keyNorm)) {
          bancaData = val;
          break;
        }
      }
    }

    // Caso 1: Dados reais da banca existem no breakdown
    if (bancaData && bancaData.topSubfocos && bancaData.topSubfocos.length > 0) {
      const totalN: number = bancaData.totalQuestions ?? 0;

      // Regra N_min=6: oculta o Donut complexo para amostras pequenas
      if (totalN > 0 && totalN < 6) {
        // Retorna slice vazio para o componente renderizar o card de "Amostra em Consolidação"
        return { currentSlices: [], currentTotal: totalN, isSmallSample: true };
      }

      const subfocoMap = new Map<
        string,
        { questionCount: number; percentageInBanca: number; subSubfocos?: SubSubfocoPointItem[] }
      >();
      bancaData.topSubfocos.forEach(
        (sub: {
          subfoco: string;
          questionCount: number;
          percentageInBanca: number;
          subSubfocos?: SubSubfocoPointItem[];
        }) => {
          subfocoMap.set(norm(sub.subfoco), sub);
        }
      );

      const updatedSlices: RecurrenceSliceItem[] = baseSlices.map((slice) => {
        const match = subfocoMap.get(norm(slice.name));
        if (match) {
          return {
            ...slice,
            percentage: match.percentageInBanca,
            questionCount: match.questionCount,
            subSubfocos: match.subSubfocos ?? slice.subSubfocos
          };
        }
        return { ...slice, percentage: 0, questionCount: 0, subSubfocos: [] };
      });

      return {
        currentSlices: updatedSlices,
        currentTotal: totalN || updatedSlices.reduce((a, s) => a + s.questionCount, 0),
        isSmallSample: false
      };
    }

    // Caso 2: Banca sem dados reais → oculta (N=0, não exibir)
    // PROIBIDO gerar pesos sintéticos (bancaSampleWeights removido conforme plano mestre)
    return { currentSlices: [], currentTotal: 0, isSmallSample: false };
  }, [analytics, customSlices, customTotal, selectedBanca]);

  // Reset do índice ao trocar de banca
  useEffect(() => {
    setSelectedIndex(0);
    setHoveredIndex(null);
    setExpandedSubfoco(null);
  }, [selectedBanca]);

  const activeIndex = hoveredIndex !== null ? hoveredIndex : selectedIndex;
  const activeSlice = currentSlices[activeIndex] || currentSlices[0];

  const title = focusTitle || analytics?.focus || 'Recorrência Temática em Provas';

  const handleSelectSlice = (index: number) => {
    setSelectedIndex(index);
    if (onSelectSubfocus && currentSlices[index]) {
      onSelectSubfocus(currentSlices[index].name, selectedBanca);
    }
  };

  // 4. Padrão de Cobrança da Banca Selecionada (Camada 2 Reativa)
  // Switch-case genérico removido: retorna aviso canônico se padrão não estiver homologado
  const currentBancaPattern: BancaPatternDetail = useMemo(() => {
    if (!activeSlice) {
      return { howItCharges: '' };
    }

    const patterns = activeSlice.bancaPatterns;
    if (patterns) {
      // 1. Chave exata
      if (patterns[selectedBanca]) {
        const p = patterns[selectedBanca];
        return typeof p === 'string' ? { howItCharges: p } : p;
      }

      // 2. Se 'Todas', busca 'Todas' ou 'Geral'
      if (selectedBanca === 'Todas' && (patterns['Todas'] || patterns['Geral'])) {
        const p = patterns['Todas'] || patterns['Geral'];
        return typeof p === 'string' ? { howItCharges: p } : p;
      }

      // 3. Correspondência aproximada de chave
      const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
      const targetNorm = norm(selectedBanca);
      for (const [k, val] of Object.entries(patterns)) {
        const kNorm = norm(k);
        if (kNorm.includes(targetNorm) || targetNorm.includes(kNorm)) {
          return typeof val === 'string' ? { howItCharges: val } : val;
        }
      }
    }

    // 4. Padrão não homologado — sem template genérico (switch-case fake removido)
    // Exibe aviso pedagógico canônico em vez de texto fabricado
    return {
      howItCharges:
        selectedBanca === 'Todas'
          ? `Padrão geral de cobrança em homologação curricular para **${activeSlice.name}**; exibindo conduta padrão-ouro geral.`
          : `Padrão específico da banca **${selectedBanca}** em homologação curricular para **${activeSlice.name}**; exibindo conduta padrão-ouro geral.`
    };
  }, [activeSlice, selectedBanca]);

  if (!currentSlices || (currentSlices.length === 0 && !isSmallSample)) {
    return null;
  }

  // Card de amostra em consolidação (1 <= N < 6)
  if (isSmallSample && selectedBanca !== 'Todas') {
    return (
      <div
        className={`my-8 rounded-2xl border transition-all overflow-hidden ${
          isDark
            ? 'bg-[#121215] border-zinc-800 shadow-md'
            : 'bg-white border-zinc-200/90 shadow-xs'
        }`}
      >
        <div className="px-5 py-4 border-b border-zinc-100 dark:border-zinc-800 flex flex-col md:flex-row md:items-center justify-between gap-3 bg-zinc-50/60 dark:bg-zinc-900/50">
          <div className="flex items-center gap-2.5">
            <div
              className="w-8 h-8 rounded-xl flex items-center justify-center text-white shadow-xs shrink-0"
              style={{ backgroundColor: accentConfig.primaryHex }}
            >
              <BarChart3 className="w-4 h-4" />
            </div>
            <h3 className="font-heading font-black text-sm sm:text-base text-zinc-900 dark:text-zinc-100">
              Mapa de Recorrência: {title}
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 shrink-0 max-w-full">
            <button
              type="button"
              onClick={() => setSelectedBanca('Todas')}
              className="px-2.5 py-1 rounded-lg text-xs font-bold bg-zinc-200/80 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-300/80 dark:hover:bg-zinc-700 transition-colors cursor-pointer"
            >
              ← Voltar para Todas
            </button>
            {availableBancas.slice(0, 7).map((banca) => {
              const isCurrent = selectedBanca === banca;
              return (
                <button
                  key={banca}
                  type="button"
                  onClick={() => setSelectedBanca(isCurrent && banca !== 'Todas' ? 'Todas' : banca)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all shrink-0 cursor-pointer ${
                    isCurrent
                      ? 'text-white shadow-xs'
                      : 'bg-zinc-200/70 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-300/80 dark:hover:bg-zinc-700'
                  }`}
                  style={{ backgroundColor: isCurrent ? accentConfig.primaryHex : undefined }}
                >
                  {banca}
                </button>
              );
            })}
          </div>
        </div>
        <div className="p-5 sm:p-6">
          <div className="rounded-2xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/50 dark:bg-amber-950/20 p-4 text-sm text-zinc-700 dark:text-zinc-300">
            <p className="font-semibold text-amber-700 dark:text-amber-400 mb-1 flex items-center gap-1.5">
              <BarChart3 className="w-4 h-4 shrink-0" />
              <span>Amostra em consolidação</span>
            </p>
            <p>
              Temos{' '}
              <strong className="text-zinc-900 dark:text-zinc-100">{currentTotal} questão{currentTotal !== 1 ? 's' : ''} oficial{currentTotal !== 1 ? 'is' : ''}</strong>{' '}
              da banca <strong className="text-zinc-900 dark:text-zinc-100">{selectedBanca}</strong> catalogadas neste foco clínico.
              O volume mínimo para gerar o gráfico de distribuição é de 6 questões.
            </p>
            {onSelectSubfocus && (
              <button
                type="button"
                onClick={() => onSelectSubfocus('', selectedBanca)}
                className="mt-3 px-4 py-2 rounded-xl text-xs font-bold text-white shadow-xs transition-opacity hover:opacity-90 cursor-pointer"
                style={{ backgroundColor: accentConfig.primaryHex }}
              >
                Praticar estas {currentTotal} questões da banca {selectedBanca}
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`my-8 rounded-2xl border transition-all overflow-hidden ${
        isDark
          ? 'bg-[#121215] border-zinc-800 shadow-md'
          : 'bg-white border-zinc-200/90 shadow-xs'
      }`}
    >
      {/* Topo do Card com Seletor Reativo de Bancas SEMPRE Visível */}
      <div className="px-5 py-4 border-b border-zinc-100 dark:border-zinc-800 flex flex-col md:flex-row md:items-center justify-between gap-3 bg-zinc-50/60 dark:bg-zinc-900/50">
        <div>
          <div className="flex items-center gap-2.5">
            <div
              className="w-8 h-8 rounded-xl flex items-center justify-center text-white shadow-xs shrink-0"
              style={{ backgroundColor: accentConfig.primaryHex }}
            >
              <BarChart3 className="w-4 h-4" />
            </div>
            <h3 className="font-heading font-black text-sm sm:text-base text-zinc-900 dark:text-zinc-100">
              Mapa de Recorrência: {title}
            </h3>
            {analytics?.status === 'certified' && (
              <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/60 text-[10px] font-bold">
                <ShieldCheck className="w-3 h-3" />
                Acervo Auditado
              </span>
            )}
          </div>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
            {selectedBanca === 'Todas' ? (
              <>
                Base de{' '}
                <strong className="text-zinc-800 dark:text-zinc-200 font-bold">
                  {currentTotal.toLocaleString('pt-BR')}
                </strong>{' '}
                questões catalogadas na plataforma.
              </>
            ) : (
              <>
                Recorte exclusivo de{' '}
                <strong className="text-zinc-800 dark:text-zinc-200 font-bold">{currentTotal}</strong>{' '}
                questões oficiais da banca{' '}
                <strong className="text-zinc-900 dark:text-zinc-100 font-bold">{selectedBanca}</strong>.
              </>
            )}
          </p>
        </div>

        {/* Seletor de Bancas/Instituições Reativo na Barra Superior */}
        <div className="flex flex-wrap items-center gap-1.5 shrink-0 max-w-full">
          <span className="text-[11px] font-semibold text-zinc-400 mr-0.5 flex items-center gap-1 shrink-0">
            <Building2 className="w-3.5 h-3.5" />
            Instituição:
          </span>
          {availableBancas.slice(0, 7).map((banca) => {
            const isCurrent = selectedBanca === banca;
            return (
              <button
                key={banca}
                type="button"
                onClick={() => setSelectedBanca(isCurrent && banca !== 'Todas' ? 'Todas' : banca)}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all shrink-0 cursor-pointer ${
                  isCurrent
                    ? 'text-white shadow-xs scale-102'
                    : 'bg-zinc-200/70 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-300/80 dark:hover:bg-zinc-700'
                }`}
                style={{
                  backgroundColor: isCurrent ? accentConfig.primaryHex : undefined
                }}
              >
                {banca}
              </button>
            );
          })}
          {availableBancas.length > 7 && (
            <select
              aria-label="Selecionar outra instituição"
              value={availableBancas.slice(0, 7).includes(selectedBanca) ? '' : selectedBanca}
              onChange={(e) => {
                if (e.target.value) setSelectedBanca(e.target.value);
              }}
              className="px-2.5 py-1 rounded-lg text-base sm:text-xs font-semibold bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-700 cursor-pointer"
            >
              <option value="">Outras ({availableBancas.length - 7})</option>
              {availableBancas.slice(7).map((banca) => (
                <option key={banca} value={banca}>
                  {banca}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* Grid Principal: Donut à Esquerda (5 colunas) + Barras de Progresso à Direita (7 colunas) */}
      <div className="p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        {/* Coluna Donut Recharts */}
        <div className="lg:col-span-5 flex flex-col items-center justify-center relative">
          <div
            className={`w-[220px] h-[220px] sm:w-[240px] sm:h-[240px] relative ${
              !isPieAnimationDone ? 'pointer-events-none' : ''
            }`}
          >
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={currentSlices}
                  cx="50%"
                  cy="50%"
                  innerRadius={65}
                  outerRadius={92}
                  paddingAngle={3}
                  dataKey="percentage"
                  isAnimationActive={!isPieAnimationDone}
                  animationBegin={0}
                  animationDuration={900}
                  animationEasing="ease-out"
                  onAnimationEnd={() => setIsPieAnimationDone(true)}
                  onMouseEnter={(_, index) => {
                    if (!isPieAnimationDone) return;
                    setHoveredIndex(index);
                  }}
                  onMouseLeave={() => {
                    if (!isPieAnimationDone) return;
                    setHoveredIndex(null);
                  }}
                  onClick={(_, index) => {
                    if (!isPieAnimationDone) return;
                    handleSelectSlice(index);
                  }}
                  cursor="pointer"
                  stroke={isDark ? '#121215' : '#ffffff'}
                  strokeWidth={2}
                >
                  {currentSlices.map((entry, index) => {
                    const isSelected = activeIndex === index;
                    const opacity = isSelected ? 1 : 0.28;
                    return (
                      <Cell
                        key={`cell-${index}`}
                        fill={entry.color}
                        className="transition-all duration-300"
                        opacity={opacity}
                      />
                    );
                  })}
                </Pie>
              </PieChart>
            </ResponsiveContainer>

            {/* Centro Reativo com Percentual em Destaque */}
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center px-4">
              <span
                className="text-2xl sm:text-3xl font-heading font-black tracking-tight leading-none"
                style={{ color: activeSlice?.color }}
              >
                {activeSlice?.percentage || 0}%
              </span>
              <span className="text-[10px] font-semibold text-zinc-500 dark:text-zinc-400 mt-1">
                recorrência em provas
              </span>
            </div>
          </div>
          <span className="text-[11px] text-zinc-400 italic mt-1 text-center">
            Passe o mouse ou toque nos setores do gráfico para detalhar
          </span>
        </div>

        {/* Coluna Lista com Barras de Progresso Horizontais */}
        <div className="lg:col-span-7 space-y-2.5 max-h-none lg:max-h-[340px] lg:overflow-y-auto pr-1">
          {currentSlices.map((item, index) => {
            const isSelected = activeIndex === index;
            const isHovered = hoveredIndex === index;
            const isHighlighted = isSelected || isHovered;
            const subSubList = item.subSubfocos ?? [];
            const hasSubSub = subSubList.length > 0;
            const isExpanded = expandedSubfoco === item.name;

            return (
              <div
                key={item.name}
                onClick={() => {
                  setSelectedIndex(index);
                  if (hasSubSub) {
                    setExpandedSubfoco((prev) => (prev === item.name ? null : item.name));
                  }
                }}
                onMouseEnter={() => setHoveredIndex(index)}
                onMouseLeave={() => setHoveredIndex(null)}
                role="button"
                tabIndex={0}
                aria-expanded={hasSubSub ? isExpanded : undefined}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedIndex(index);
                    if (hasSubSub) {
                      setExpandedSubfoco((prev) => (prev === item.name ? null : item.name));
                    }
                  }
                }}
                className={`p-2.5 rounded-xl transition-all cursor-pointer border ${
                  isHighlighted
                    ? 'bg-zinc-100/90 dark:bg-zinc-800/80 border-zinc-300 dark:border-zinc-700 shadow-xs scale-101'
                    : 'bg-zinc-50/50 dark:bg-zinc-900/30 border-zinc-100 dark:border-zinc-800/60 hover:bg-zinc-100/60 dark:hover:bg-zinc-800/50'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1.5 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: item.color }}
                    />
                    <span className="font-bold text-zinc-800 dark:text-zinc-200 truncate">
                      {item.name}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${
                        item.priority === 'Crítica'
                          ? 'bg-rose-500/15 text-rose-700 dark:text-rose-400'
                          : item.priority === 'Alta'
                          ? 'bg-amber-500/15 text-amber-700 dark:text-amber-400'
                          : 'bg-[var(--accent-subtle)] text-[var(--primary-color)]'
                      }`}
                    >
                      {item.priority}
                    </span>
                    <span className="font-mono font-bold text-xs text-zinc-700 dark:text-zinc-300 tabular-nums">
                      {item.questionCount} questões
                    </span>
                    {hasSubSub && (
                      <ChevronRight
                        className={`w-4 h-4 text-zinc-400 dark:text-zinc-500 transition-transform duration-200 shrink-0 ${
                          isExpanded ? 'rotate-90 text-[var(--primary-color)]' : ''
                        }`}
                        strokeWidth={1.75}
                      />
                    )}
                  </div>
                </div>

                {/* Barra de Progresso Nativa com Animação Fluida */}
                <div className="w-full h-1.5 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-500 ease-out"
                    style={{
                      width: `${item.percentage}%`,
                      backgroundColor: item.color
                    }}
                  />
                </div>

                {/* Acordeão expansível de Sub-subfocos (Nível 5) */}
                {hasSubSub && isExpanded && (
                  <div
                    className="mt-2.5 pt-2.5 border-t border-zinc-200/70 dark:border-zinc-700/60 space-y-1.5"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
                      <span>Sub-subfocos ({subSubList.length})</span>
                      {onSelectSubfocus && (
                        <button
                          type="button"
                          onClick={() => onSelectSubfocus(item.name, selectedBanca)}
                          className="text-[var(--primary-color)] hover:underline font-semibold cursor-pointer"
                        >
                          Praticar subfoco
                        </button>
                      )}
                    </div>
                    <div className="space-y-1">
                      {subSubList.map((pt) => (
                        <div
                          key={pt.name}
                          className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-white/80 dark:bg-zinc-900/70 border border-zinc-200/60 dark:border-zinc-800 text-xs"
                        >
                          <span className="text-zinc-700 dark:text-zinc-300 truncate">
                            {pt.name}
                          </span>
                          <span className="font-mono font-semibold text-zinc-600 dark:text-zinc-400 tabular-nums shrink-0">
                            {pt.questionCount}q ({pt.percentage.toFixed(1)}%)
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Box Inferior Reativo: Card com Explicação Canônica (Imagem 3) e Nuance por Banca */}
      {activeSlice && (
        <div className="px-5 pb-5 sm:px-6 sm:pb-6">
          <div
            className="p-4 sm:p-5 rounded-2xl border transition-all duration-200 shadow-2xs"
            style={{
              backgroundColor: activeSlice.color + '0C',
              borderColor: activeSlice.color + '33'
            }}
          >
            {/* Topo do Box: Badge Circular + Título do Tópico */}
            <div className="flex items-start gap-3.5">
              <div
                className="w-6 h-6 rounded-full flex items-center justify-center text-white text-xs font-bold shrink-0 mt-0.5 shadow-2xs"
                style={{ backgroundColor: activeSlice.color }}
              >
                {activeSlice.id || activeIndex + 1}
              </div>

              <div className="space-y-1.5 flex-1 min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="font-heading font-bold text-sm sm:text-base text-zinc-900 dark:text-zinc-100">
                    {activeSlice.name}
                  </h4>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        activeSlice.priority === 'Crítica'
                          ? 'bg-rose-500/15 text-rose-700 dark:text-rose-400'
                          : activeSlice.priority === 'Alta'
                          ? 'bg-amber-500/15 text-amber-700 dark:text-amber-400'
                          : 'bg-[var(--accent-subtle)] text-[var(--primary-color)]'
                      }`}
                    >
                      Prioridade {activeSlice.priority}
                    </span>
                    <span className="font-mono text-xs font-bold text-zinc-600 dark:text-zinc-400">
                      {activeSlice.percentage}% ({activeSlice.questionCount}q)
                    </span>
                  </div>
                </div>

                {/* Camada 1: O Que Você Deve Saber (Explicação Clínica Canônica) */}
                <div className="text-xs sm:text-[13px] text-zinc-700 dark:text-zinc-300 leading-relaxed font-sans">
                  {renderFormattedMedicalText(activeSlice.focusExplanation || activeSlice.takeaway, {
                    boldColorClass: 'font-bold text-zinc-900 dark:text-zinc-100'
                  })}
                </div>

                {/* Pontos Mais Cobrados (Nível 5 — Sub-subfocos) */}
                {activeSlice.subSubfocos && activeSlice.subSubfocos.length > 0 && (
                  <div className="pt-2.5 space-y-1.5">
                    <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
                      <ListChecks className="w-3.5 h-3.5" strokeWidth={1.75} />
                      <span>Pontos mais cobrados neste subfoco</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {activeSlice.subSubfocos.slice(0, 6).map((pt) => (
                        <div
                          key={pt.name}
                          className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-white/70 dark:bg-zinc-900/60 border border-zinc-200/70 dark:border-zinc-800/80 text-xs"
                        >
                          <span className="text-zinc-700 dark:text-zinc-300 truncate">
                            {pt.name}
                          </span>
                          <span className="font-mono font-semibold text-zinc-600 dark:text-zinc-400 tabular-nums shrink-0">
                            {pt.questionCount}q ({pt.percentage.toFixed(0)}%)
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Camada 2: Como a Banca Cobra Este Tópico (Reativo à Seleção da Barra Superior) */}
            <div className="mt-3.5 pt-3.5 border-t border-zinc-200/70 dark:border-zinc-800/80">
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <div className="flex items-center gap-1.5">
                  <Target className="w-4 h-4 text-[var(--primary-color)] shrink-0" strokeWidth={1.75} />
                  <span className="font-heading font-bold text-xs sm:text-sm text-zinc-900 dark:text-zinc-100">
                    Como a banca {selectedBanca === 'Todas' ? 'geralmente' : selectedBanca} cobra este tópico:
                  </span>
                </div>
                {selectedBanca !== 'Todas' && (
                  <span
                    className="px-2 py-0.5 rounded-md text-[10px] font-bold text-white shadow-2xs"
                    style={{ backgroundColor: accentConfig.primaryHex }}
                  >
                    {selectedBanca}
                  </span>
                )}
              </div>

              {/* Texto de Cobrança da Banca */}
              <div className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed sm:pl-5 font-sans">
                {renderFormattedMedicalText(currentBancaPattern.howItCharges, {
                  boldColorClass: 'font-bold text-zinc-900 dark:text-zinc-100'
                })}
              </div>

              {/* Alerta de Pegadinha da Banca (fluxo inline para zero esmagamento no mobile) */}
              {currentBancaPattern.trapAlert && (
                <div className="mt-2.5 sm:ml-5 p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-950 dark:text-amber-200 text-xs leading-relaxed shadow-2xs">
                  <strong className="inline-flex items-center gap-1 font-bold text-amber-600 dark:text-amber-400 mr-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
                    Armadilha clássica desta banca:
                  </strong>
                  <span>
                    {renderFormattedMedicalText(currentBancaPattern.trapAlert, {
                      boldColorClass: 'font-bold text-amber-900 dark:text-amber-100'
                    })}
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
