'use client';

import React, { useState, useEffect } from 'react';
import {
  Layers,
  Check,
  Plus,
  Clock,
  Brain,
  Trophy,
  CheckCircle2,
  Target,
  Zap,
  RotateCcw,
  ShieldCheck,
  Info
} from 'lucide-react';
import { DailyScheduleSlot, AiScheduleAnalysis, AiDecisionBadge } from './scheduleTypes';
import { useOverlayDismiss } from '@/hooks/useOverlayDismiss';
import { BackArrowButton } from '@/components/ui/BackArrowButton';

// Ícone Oficial do Google
const GoogleIcon = ({ className = "w-3.5 h-3.5" }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
    <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
    <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
    <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
    <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
  </svg>
);

interface AiScheduleDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  analysis: AiScheduleAnalysis | null;
  userScheduledTasks: DailyScheduleSlot[];
  onAddTasks: (tasks: DailyScheduleSlot[]) => void;
  onRemoveTask: (taskId: string) => void;
  onExportToGoogle?: (slot: DailyScheduleSlot) => void | Promise<void>;
  exportingSlotId?: string | null;
  exportedSlotIds?: Record<string, boolean>;
}

export const AiScheduleDrawer: React.FC<AiScheduleDrawerProps> = ({
  isOpen,
  onClose,
  analysis,
  userScheduledTasks,
  onAddTasks,
  onRemoveTask,
  onExportToGoogle,
  exportingSlotId,
  exportedSlotIds = {}
}) => {
  useOverlayDismiss({ isOpen, onClose });
  const suggestions = analysis?.suggestions || [];

  // Estado para armazenar quais sugestões estão selecionadas para adição
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [successToast, setSuccessToast] = useState<string | null>(null);

  // Inicializa a seleção com todos os itens não adicionados por padrão
  useEffect(() => {
    if (isOpen && suggestions.length > 0) {
      const initialSelected = suggestions.map(s => s.id);
      setSelectedIds(initialSelected);
      setSuccessToast(null);
    }
  }, [isOpen, suggestions]);

  if (!isOpen) return null;

  const isAllSelected = suggestions.length > 0 && selectedIds.length === suggestions.length;

  const handleToggleSelectAll = () => {
    if (isAllSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(suggestions.map(s => s.id));
    }
  };

  const handleToggleSingle = (id: string) => {
    setSelectedIds(prev =>
      prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]
    );
  };

  const handleAddSelectedToOfficialSchedule = () => {
    const tasksToAdd = suggestions.filter(s => selectedIds.includes(s.id));
    if (tasksToAdd.length === 0) return;

    onAddTasks(tasksToAdd);
    setSuccessToast(`${tasksToAdd.length} atividade(s) adicionada(s) ao cronograma oficial com sucesso!`);
    setTimeout(() => {
      onClose();
    }, 700);
  };

  const handleAddAllToOfficialSchedule = () => {
    if (suggestions.length === 0) return;
    onAddTasks(suggestions);
    setSuccessToast(`Todas as ${suggestions.length} atividades foram adicionadas ao cronograma oficial!`);
    setTimeout(() => {
      onClose();
    }, 700);
  };

  const getCategoryBadge = (category: string) => {
    switch (category) {
      case 'estudo':
        return { label: 'Treino TRI', bg: 'bg-[var(--accent-subtle)] text-[var(--primary-color)] border-[var(--accent-border)]' };
      case 'flashcard':
        return { label: 'Flashcards FSRS', bg: 'bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-500/20' };
      case 'simulado':
        return { label: 'Simulado Blitz', bg: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20' };
      case 'caderno_erros':
      case 'revisao':
        return { label: 'Caderno de Erros', bg: 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20' };
      default:
        return { label: 'Estudo Focado', bg: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20' };
    }
  };

  const renderDecisionBadge = (badge: AiDecisionBadge, idx: number) => {
    let icon = <Info className="w-2.5 h-2.5" />;
    let style = 'bg-[var(--accent-subtle)] text-[var(--primary-color)] border-[var(--accent-border)]';

    switch (badge.type) {
      case 'weakness':
        icon = <Target className="w-2.5 h-2.5 text-rose-500" />;
        style = 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/25';
        break;
      case 'energy_peak':
        icon = <Zap className="w-2.5 h-2.5 text-amber-500" />;
        style = 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25';
        break;
      case 'fsrs_due':
        icon = <Clock className="w-2.5 h-2.5 text-purple-500" />;
        style = 'bg-purple-500/10 text-purple-700 dark:text-purple-300 border-purple-500/25';
        break;
      case 'error_retest':
        icon = <RotateCcw className="w-2.5 h-2.5 text-orange-500" />;
        style = 'bg-orange-500/10 text-orange-700 dark:text-orange-300 border-orange-500/25';
        break;
      case 'exam_weight':
        icon = <Trophy className="w-2.5 h-2.5 text-[var(--primary-color)]" />;
        style = 'bg-[var(--accent-subtle)] text-[var(--primary-color)] border-[var(--accent-border)]';
        break;
      case 'fatigue_relief':
        icon = <ShieldCheck className="w-2.5 h-2.5 text-emerald-500" />;
        style = 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25';
        break;
    }

    return (
      <span
        key={idx}
        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold border ${style}`}
      >
        {icon}
        <span>{badge.label}</span>
      </span>
    );
  };

  return (
    <div
      className="fixed inset-0 z-[65] flex items-center justify-center p-3 sm:p-6 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-2xl max-h-[92dvh] bg-white dark:bg-[#121215] border border-[var(--accent-border)] rounded-2xl sm:rounded-2xl shadow-2xl flex flex-col z-10 animate-in zoom-in-95 duration-200 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* CABEÇALHO DO DRAWER CENTRAL SECUNDÁRIO */}
        <div className="p-4 sm:p-5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between shrink-0 bg-[var(--accent-subtle)] dark:bg-zinc-900/60">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-[var(--primary-color)] to-indigo-600 text-white flex items-center justify-center shadow-xs shrink-0">
              <Layers className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-heading text-base sm:text-lg font-bold text-zinc-900 dark:text-zinc-100">
                  Otimização de Horários Livres (Preceptor IA)
                </h3>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[var(--accent-subtle)] text-[var(--primary-color)] border border-[var(--accent-border)] hidden sm:inline-block">
                  Decisão Metacognitiva
                </span>
              </div>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Cruzamento real de pontos cegos, FSRS, caderno de erros e cronobiologia médica
              </p>
            </div>
          </div>
          <BackArrowButton
            onClick={onClose}
            variant="ghost"
            title="Fechar pré-visualização"
            ariaLabel="Fechar pré-visualização"
          />
        </div>

        {/* FEEDBACK DE SUCESSO (SE HOUVER) */}
        {successToast && (
          <div className="m-4 mb-0 p-3 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-semibold flex items-center gap-2 animate-in fade-in">
            <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
            <span>{successToast}</span>
          </div>
        )}

        {/* CORPO DO DRAWER: RESUMO & LISTA DE SUGESTÕES */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-4 flex-1 custom-scrollbar">
          {/* Card de Resumo da Análise e Gaps Livres */}
          {analysis && (
            <div className="p-4 rounded-2xl bg-gradient-to-br from-[var(--primary-color)] via-indigo-50/30 to-purple-50/40 dark:from-[var(--primary-color)] dark:via-zinc-900/40 dark:to-purple-950/20 border border-[var(--accent-border)] space-y-2.5">
              <div className="flex items-center gap-2">
                <Brain className="w-4 h-4 text-[var(--primary-color)] shrink-0" />
                <span className="text-xs font-bold uppercase tracking-wider text-[var(--primary-color)]">
                  Diagnóstico Estratégico do Preceptor Virtual
                </span>
              </div>
              <p className="text-xs sm:text-sm text-zinc-700 dark:text-zinc-200 font-medium leading-relaxed">
                {analysis.summary}
              </p>
              {analysis.freeGaps && analysis.freeGaps.length > 0 && (
                <div className="flex items-center gap-2 flex-wrap pt-2 border-t border-zinc-200/60 dark:border-zinc-800 text-xs">
                  <span className="font-bold text-zinc-500 dark:text-zinc-400 text-[11px] uppercase tracking-wider">
                    Gaps Livres Identificados:
                  </span>
                  {analysis.freeGaps.map((g, gi) => (
                    <span
                      key={gi}
                      className="px-2 py-0.5 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-mono font-bold text-xs border border-emerald-500/20"
                    >
                      {g.startTime} às {g.endTime} ({g.durationMinutes}m)
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* BARRA DE SELEÇÃO E OPÇÕES DO CRONOGRAMA OFICIAL */}
          <div className="p-3 rounded-2xl bg-[var(--accent-subtle)] dark:bg-[#121722] border border-[var(--accent-border)] flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2.5">
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={isAllSelected}
                  onChange={handleToggleSelectAll}
                  className="w-4 h-4 rounded text-[var(--primary-color)] focus:ring-[var(--primary-color)]/30 border-zinc-300 dark:border-zinc-700 cursor-pointer"
                />
                <span className="text-xs font-bold text-zinc-800 dark:text-zinc-200">
                  {selectedIds.length === suggestions.length
                    ? 'Todas selecionadas'
                    : `${selectedIds.length} de ${suggestions.length} selecionadas`}
                </span>
              </label>
            </div>

            <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
              Escolha quais atividades deseja integrar ao seu cronograma oficial
            </span>
          </div>

          {/* LISTA DE ATIVIDADES SUGERIDAS PELA IA COM EXPLICAÇÃO COMPLETA DA DECISÃO */}
          <div className="space-y-3.5">
            {suggestions.map((sug) => {
              const isSelected = selectedIds.includes(sug.id);
              const isAlreadyAdded = userScheduledTasks.some(
                t => t.id === sug.id || (t.startTime === sug.startTime && t.title === sug.title)
              );
              const catBadge = getCategoryBadge(sug.category);
              const decision = sug.aiDecision;

              return (
                <div
                  key={sug.id}
                  className={`p-4 rounded-2xl border transition-all space-y-3 ${
                    isSelected
                      ? 'bg-[var(--accent-subtle)] dark:bg-[#131926] border-[var(--accent-border)] shadow-xs ring-1 ring-[var(--primary-color)]/30'
                      : 'bg-white dark:bg-[#141822] border-zinc-200 dark:border-zinc-800 opacity-85'
                  }`}
                >
                  {/* CABEÇALHO DO CARD: CHECKBOX, HORÁRIO, BADGES E BOTÕES DE AÇÃO */}
                  <div className="flex items-start justify-between gap-3 flex-wrap sm:flex-nowrap">
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <div className="pt-0.5">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => handleToggleSingle(sug.id)}
                          className="w-4 h-4 rounded text-[var(--primary-color)] focus:ring-[var(--primary-color)]/30 border-zinc-300 dark:border-zinc-700 cursor-pointer"
                          title={isSelected ? 'Desmarcar do cronograma oficial' : 'Marcar para o cronograma oficial'}
                        />
                      </div>

                      <div className="space-y-1 min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono text-xs font-bold text-[var(--primary-color)] bg-[var(--accent-subtle)] px-2 py-0.5 rounded-md border border-[var(--accent-border)]">
                            {sug.startTime} - {sug.endTime}
                          </span>
                          <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${catBadge.bg}`}>
                            {catBadge.label}
                          </span>
                          {isAlreadyAdded && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25">
                              <Check className="w-2.5 h-2.5" />
                              Já no Cronograma
                            </span>
                          )}
                        </div>

                        <h5 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                          {sug.title}
                        </h5>

                        {sug.description && (
                          <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                            {sug.description}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* BOTÕES DE AÇÃO */}
                    <div className="shrink-0 flex items-center gap-2 w-full sm:w-auto justify-end pt-2 sm:pt-0 border-t sm:border-t-0 border-zinc-100 dark:border-zinc-800">
                      {isAlreadyAdded ? (
                        <button
                          type="button"
                          onClick={() => onRemoveTask(sug.id)}
                          className="px-2.5 py-1.5 rounded-xl border border-rose-500/30 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-xs font-bold transition-colors cursor-pointer"
                          title="Remover esta tarefa do cronograma oficial"
                        >
                          Remover
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onAddTasks([sug])}
                          className="px-3 py-1.5 rounded-xl bg-[var(--primary-color)] hover:bg-[var(--primary-hover)] text-white text-xs font-bold cursor-pointer transition-colors flex items-center gap-1 shadow-2xs"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Adicionar</span>
                        </button>
                      )}

                      {onExportToGoogle && (
                        <button
                          type="button"
                          onClick={() => onExportToGoogle(sug)}
                          disabled={exportingSlotId === sug.id || Boolean(exportedSlotIds[sug.id])}
                          className="px-2.5 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:border-[var(--accent-border)] text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-50"
                          title="Salvar direto no seu Google Agenda"
                        >
                          <GoogleIcon className="w-3.5 h-3.5" />
                          <span>{exportedSlotIds[sug.id] ? 'Salvo' : '+ Google'}</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* BADGES DOS GATILHOS DA DECISÃO */}
                  {decision?.decisionBadges && decision.decisionBadges.length > 0 && (
                    <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                      {decision.decisionBadges.map((badge, bIdx) => renderDecisionBadge(badge, bIdx))}
                    </div>
                  )}

                  {/* PAINEL EXPLICATIVO: POR QUE A IA TOMOU ESSA DECISÃO */}
                  <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-900/60 border border-zinc-200/80 dark:border-zinc-800 space-y-2">
                    <div className="flex items-center gap-1.5 text-[11px] font-bold text-zinc-800 dark:text-zinc-200">
                      <Brain className="w-3.5 h-3.5 text-[var(--primary-color)]" />
                      <span>Por que a IA tomou essa decisão?</span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] text-zinc-600 dark:text-zinc-300">
                      {decision?.whyThisTopic && (
                        <div className="space-y-0.5">
                          <span className="font-bold text-zinc-500 dark:text-zinc-400 text-[10px] uppercase tracking-wider block">
                            🎯 Por que este tema:
                          </span>
                          <p className="leading-relaxed">
                            {decision.whyThisTopic}
                          </p>
                        </div>
                      )}

                      {decision?.whyThisTime && (
                        <div className="space-y-0.5">
                          <span className="font-bold text-zinc-500 dark:text-zinc-400 text-[10px] uppercase tracking-wider block">
                            ⚡ Por que este horário:
                          </span>
                          <p className="leading-relaxed">
                            {decision.whyThisTime}
                          </p>
                        </div>
                      )}
                    </div>

                    {decision?.pedagogicalObjective && (
                      <div className="pt-1.5 border-t border-zinc-200/60 dark:border-zinc-800/80 text-[10px] text-[var(--primary-color)] flex items-center gap-1.5">
                        <Layers className="w-3 h-3 text-[var(--primary-color)] shrink-0" />
                        <span><strong>Objetivo Imediato:</strong> {decision.pedagogicalObjective}</span>
                      </div>
                    )}

                    {!decision && sug.rationale && (
                      <p className="text-[11px] text-[var(--primary-color)] italic pt-0.5">
                        💡 {sug.rationale}
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* RODAPÉ DO DRAWER CENTRAL COM AÇÕES OFICIAIS (empilhado limpo no mobile) */}
        <div className="p-4 sm:p-5 pb-[max(1rem,env(safe-area-inset-bottom,0px))] border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50/80 dark:bg-zinc-900/60 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-2.5 sm:gap-3 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="w-full sm:w-auto px-4 py-2.5 rounded-2xl border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs font-semibold cursor-pointer touch-manipulation transition-colors text-center"
          >
            Fechar
          </button>

          <div className="flex flex-col xs:flex-row items-stretch xs:items-center gap-2 w-full sm:w-auto">
            <button
              type="button"
              onClick={handleAddSelectedToOfficialSchedule}
              disabled={selectedIds.length === 0}
              className="flex-1 sm:flex-initial justify-center px-4 py-2.5 rounded-2xl bg-[var(--primary-color)] hover:bg-[var(--primary-hover)] disabled:opacity-50 text-white text-xs font-bold cursor-pointer touch-manipulation transition-all flex items-center gap-2 shadow-xs"
            >
              <Check className="w-4 h-4 shrink-0" />
              <span>Adicionar Selecionadas ({selectedIds.length})</span>
            </button>

            <button
              type="button"
              onClick={handleAddAllToOfficialSchedule}
              className="justify-center px-3.5 py-2.5 rounded-2xl border border-[var(--accent-border)] bg-[var(--accent-subtle)] text-[var(--primary-color)] hover:bg-[var(--accent-subtle)] text-xs font-bold cursor-pointer touch-manipulation transition-colors flex items-center"
            >
              Adicionar Todas
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
