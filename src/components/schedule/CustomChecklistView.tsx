'use client';

import React, { useState, useMemo } from 'react';
import dynamic from 'next/dynamic';
import {
  Plus,
  Trash2,
  CheckCircle2,
  Circle,
  CalendarPlus,
  BookOpen,
  FileQuestion,
  Search,
  FolderPlus,
  Flame
} from 'lucide-react';
import {
  CustomChecklistItem,
  UserCustomChecklist,
  UserFocusProgress
} from '@/types/studySchedule';
import { EnrichedFocusWithIncidence } from '@/services/examIncidenceService';
import { getSpecialtyColor } from '@/utils/specialtyColors';
import { FocusAccuracyMetric } from '@/utils/focusPerformanceCalculator';
import { ConfirmDialog, Tooltip } from '@/components/ui';

const AddCustomChecklistItemModal = dynamic(
  () => import('./AddCustomChecklistItemModal').then((m) => m.AddCustomChecklistItemModal),
  { ssr: false }
);

interface CustomChecklistViewProps {
  checklists: UserCustomChecklist[];
  activeChecklistId: string | null;
  onSelectChecklist: (id: string) => void;
  onCreateChecklist: (title: string) => Promise<void>;
  onDeleteChecklist: (id: string) => Promise<void>;
  onUpdateChecklistItems: (checklistId: string, items: CustomChecklistItem[]) => Promise<void>;
  enrichedFoci: EnrichedFocusWithIncidence[];
  focusProgressMap: Record<string, UserFocusProgress>;
  performanceMap: Record<string, FocusAccuracyMetric>;
  onToggleCatalogStudied: (node: EnrichedFocusWithIncidence, isStudied: boolean) => Promise<void>;
  onOpenQuickSchedule: (node: EnrichedFocusWithIncidence) => void;
  onNavigateToResumo: (especialidade: string, foco: string) => void;
  onNavigateToQuestoes: (especialidade: string, foco: string) => void;
}

export const CustomChecklistView: React.FC<CustomChecklistViewProps> = ({
  checklists,
  activeChecklistId,
  onSelectChecklist,
  onCreateChecklist,
  onDeleteChecklist,
  onUpdateChecklistItems,
  enrichedFoci,
  focusProgressMap,
  performanceMap,
  onToggleCatalogStudied,
  onOpenQuickSchedule,
  onNavigateToResumo,
  onNavigateToQuestoes
}) => {
  const [newListTitle, setNewListTitle] = useState('');
  const [isCreatingList, setIsCreatingList] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'done'>('all');
  const [isAddItemOpen, setIsAddItemOpen] = useState(false);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);

  const activeChecklist = useMemo(
    () => checklists.find((c) => c.id === activeChecklistId) || checklists[0] || null,
    [checklists, activeChecklistId]
  );

  const fociByKey = useMemo(() => {
    const map = new Map<string, EnrichedFocusWithIncidence>();
    enrichedFoci.forEach((f) => map.set(f.focusKey, f));
    return map;
  }, [enrichedFoci]);

  const existingFocusKeys = useMemo(() => {
    const set = new Set<string>();
    (activeChecklist?.items || []).forEach((it) => {
      if (it.focusKey) set.add(it.focusKey);
    });
    return set;
  }, [activeChecklist]);

  const isItemCompleted = (item: CustomChecklistItem): boolean => {
    if (item.kind === 'catalog' && item.focusKey) {
      return Boolean(focusProgressMap[item.focusKey]?.isStudied);
    }
    return item.isCompleted;
  };

  // Agrupamento por especialidade (cada especialidade em uma coluna)
  const columns = useMemo(() => {
    if (!activeChecklist) return [];
    const q = searchQuery.trim().toLowerCase();
    const grouped = new Map<string, CustomChecklistItem[]>();

    for (const item of activeChecklist.items) {
      const done = isItemCompleted(item);
      if (statusFilter === 'pending' && done) continue;
      if (statusFilter === 'done' && !done) continue;
      if (q) {
        const match =
          item.foco.toLowerCase().includes(q) ||
          item.tema.toLowerCase().includes(q) ||
          item.especialidade.toLowerCase().includes(q);
        if (!match) continue;
      }

      const list = grouped.get(item.especialidade) || [];
      list.push(item);
      grouped.set(item.especialidade, list);
    }

    return Array.from(grouped.entries()).map(([especialidade, items]) => {
      const doneCount = items.filter((it) => isItemCompleted(it)).length;
      return {
        especialidade,
        color: getSpecialtyColor(especialidade),
        items,
        doneCount,
        total: items.length
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeChecklist, searchQuery, statusFilter, focusProgressMap]);

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = newListTitle.trim();
    if (!title) return;
    await onCreateChecklist(title);
    setNewListTitle('');
    setIsCreatingList(false);
  };

  const handleToggleItem = async (item: CustomChecklistItem) => {
    if (!activeChecklist) return;
    const nextCompleted = !isItemCompleted(item);

    if (item.kind === 'catalog' && item.focusKey) {
      const node = fociByKey.get(item.focusKey);
      if (node) {
        await onToggleCatalogStudied(node, nextCompleted);
        return;
      }
    }

    const updatedItems = activeChecklist.items.map((it) =>
      it.id === item.id ? { ...it, isCompleted: nextCompleted } : it
    );
    await onUpdateChecklistItems(activeChecklist.id, updatedItems);
  };

  const handleRemoveItem = async (itemId: string) => {
    if (!activeChecklist) return;
    const updatedItems = activeChecklist.items.filter((it) => it.id !== itemId);
    await onUpdateChecklistItems(activeChecklist.id, updatedItems);
  };

  const handleScheduleItem = (item: CustomChecklistItem) => {
    if (item.kind === 'catalog' && item.focusKey) {
      const node = fociByKey.get(item.focusKey);
      if (node) {
        onOpenQuickSchedule(node);
        return;
      }
    }
    onOpenQuickSchedule({
      focusKey: item.focusKey || item.id,
      especialidade: item.especialidade,
      tema: item.tema,
      foco: item.foco,
      specialtyColor: getSpecialtyColor(item.especialidade),
      subfocoCount: 0,
      score: 0,
      incidence: {
        level: 'medium',
        fireCount: 2,
        label: 'Média',
        colorHex: '#f59e0b',
        badgeClass: ''
      }
    });
  };

  return (
    <div className="space-y-3.5">
      {/* Barra de seleção e gerenciamento de Checklists Personalizados */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 bg-white dark:bg-[#121215] p-3 rounded-xl border border-zinc-200 dark:border-zinc-800">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          {checklists.length > 0 && (
            <select
              value={activeChecklist?.id || ''}
              onChange={(e) => onSelectChecklist(e.target.value)}
              className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#18181b] text-zinc-900 dark:text-zinc-100 cursor-pointer"
              aria-label="Selecionar checklist personalizado"
            >
              {checklists.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title} ({c.items.length})
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            onClick={() => setIsCreatingList((prev) => !prev)}
            className="px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center gap-1.5 cursor-pointer"
          >
            <FolderPlus className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span>Novo Checklist</span>
          </button>

          {activeChecklist && (
            <button
              type="button"
              onClick={() => setDeleteTargetId(activeChecklist.id)}
              className="p-1.5 text-zinc-400 hover:text-rose-500 rounded-lg hover:bg-rose-500/10 transition-colors cursor-pointer"
              title="Excluir este checklist"
              aria-label="Excluir checklist"
            >
              <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
            </button>
          )}
        </div>

        {activeChecklist && (
          <button
            type="button"
            onClick={() => setIsAddItemOpen(true)}
            className="px-3 py-1.5 text-xs font-bold rounded-lg bg-[var(--primary-color)] hover:bg-[var(--primary-hover)] text-[var(--primary-contrast)] flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" strokeWidth={2} />
            <span>Adicionar Assunto</span>
          </button>
        )}
      </div>

      {/* Formulário inline de novo checklist */}
      {isCreatingList && (
        <form
          onSubmit={handleCreateSubmit}
          className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 p-3 rounded-xl bg-white dark:bg-[#121215] border border-[var(--accent-border)]"
        >
          <input
            type="text"
            value={newListTitle}
            onChange={(e) => setNewListTitle(e.target.value)}
            placeholder="Nome do checklist (ex: Reta Final USP, Pendências Clínica...)"
            autoFocus
            className="flex-1 px-3 py-1.5 text-xs rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#18181b] text-zinc-900 dark:text-zinc-100 focus:outline-hidden focus:ring-1 focus:ring-[var(--primary-color)]"
          />
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsCreatingList(false)}
              className="px-3 py-1.5 text-xs font-semibold rounded-lg text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={!newListTitle.trim()}
              className="px-3.5 py-1.5 text-xs font-bold rounded-lg bg-[var(--primary-color)] text-[var(--primary-contrast)] disabled:opacity-50 cursor-pointer"
            >
              Criar
            </button>
          </div>
        </form>
      )}

      {/* Estado vazio (sem nenhum checklist personalizado criado) */}
      {!activeChecklist ? (
        <div className="p-8 rounded-2xl border border-dashed border-zinc-300 dark:border-zinc-700 bg-white/70 dark:bg-[#121215]/70 text-center space-y-3">
          <p className="text-sm font-bold text-zinc-800 dark:text-zinc-100">
            Crie seu próprio checklist personalizado
          </p>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-md mx-auto">
            Monte listas sob medida importando focos do catálogo oficial ou adicionando tarefas livres, organizadas em colunas por especialidade.
          </p>
          <button
            type="button"
            onClick={() => setIsCreatingList(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-xl bg-[var(--primary-color)] hover:bg-[var(--primary-hover)] text-[var(--primary-contrast)] cursor-pointer"
          >
            <FolderPlus className="w-4 h-4" strokeWidth={1.75} />
            <span>Criar Primeiro Checklist</span>
          </button>
        </div>
      ) : (
        <>
          {/* Busca + Filtro de Status do Checklist Personalizado */}
          {activeChecklist.items.length > 0 && (
            <div className="flex flex-col sm:flex-row sm:items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filtrar itens do seu checklist..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#121215] text-zinc-900 dark:text-zinc-100 focus:outline-hidden focus:ring-1 focus:ring-[var(--primary-color)]"
                />
              </div>
              <div className="flex items-center gap-1">
                {(['all', 'pending', 'done'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                      statusFilter === st
                        ? 'bg-[var(--primary-color)] text-[var(--primary-contrast)]'
                        : 'bg-white dark:bg-[#121215] border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400'
                    }`}
                  >
                    {st === 'all' && 'Todos'}
                    {st === 'pending' && 'Pendentes'}
                    {st === 'done' && 'Concluídos'}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Colunas por Especialidade */}
          {activeChecklist.items.length === 0 ? (
            <div className="p-8 rounded-2xl border border-dashed border-zinc-300 dark:border-zinc-700 bg-white/70 dark:bg-[#121215]/70 text-center space-y-2.5">
              <p className="text-xs font-semibold text-zinc-700 dark:text-zinc-200">
                Este checklist ainda não possui itens.
              </p>
              <button
                type="button"
                onClick={() => setIsAddItemOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-xl bg-[var(--primary-color)] text-[var(--primary-contrast)] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Adicionar Primeiro Assunto</span>
              </button>
            </div>
          ) : columns.length === 0 ? (
            <div className="py-10 text-center text-xs text-zinc-400">
              Nenhum item encontrado com os filtros atuais.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 items-start">
              {columns.map((col) => (
                <div
                  key={col.especialidade}
                  className="rounded-xl border border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-[#121215] overflow-hidden"
                >
                  <div className="px-3.5 py-3 bg-zinc-50/80 dark:bg-[#18181b]/70 border-b border-zinc-200/70 dark:border-zinc-800 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-1.5 h-5 rounded-full shrink-0"
                        style={{ backgroundColor: col.color }}
                      />
                      <h3 className="text-xs sm:text-sm font-bold text-zinc-900 dark:text-zinc-100 truncate">
                        {col.especialidade}
                      </h3>
                    </div>
                    <span className="text-[11px] font-semibold tabular-nums text-zinc-500 dark:text-zinc-400 shrink-0">
                      {col.doneCount}/{col.total}
                    </span>
                  </div>

                  <div className="divide-y divide-zinc-100 dark:divide-zinc-800/60 p-1.5">
                    {col.items.map((item) => {
                      const done = isItemCompleted(item);
                      const catalogNode = item.focusKey ? fociByKey.get(item.focusKey) : undefined;
                      const metric = catalogNode
                        ? performanceMap[catalogNode.foco.toLowerCase()]
                        : undefined;

                      return (
                        <div
                          key={item.id}
                          className={`px-2.5 py-2.5 rounded-lg flex flex-col gap-1.5 transition-colors ${
                            done
                              ? 'bg-zinc-50/70 dark:bg-zinc-900/40'
                              : 'hover:bg-zinc-50 dark:hover:bg-zinc-800/40'
                          }`}
                        >
                          <div className="flex items-start gap-2.5">
                            <button
                              type="button"
                              onClick={() => handleToggleItem(item)}
                              className="mt-0.5 shrink-0 text-zinc-300 dark:text-zinc-600 hover:text-emerald-500 cursor-pointer"
                              aria-label={done ? 'Desmarcar item' : 'Concluir item'}
                            >
                              {done ? (
                                <CheckCircle2 className="w-4.5 h-4.5 text-emerald-500 fill-emerald-500/15" />
                              ) : (
                                <Circle className="w-4.5 h-4.5" />
                              )}
                            </button>
                            <div className="min-w-0 flex-1">
                              <span
                                className={`text-xs font-semibold leading-snug break-words block ${
                                  done
                                    ? 'text-zinc-400 dark:text-zinc-500 line-through'
                                    : 'text-zinc-800 dark:text-zinc-100'
                                }`}
                              >
                                {item.foco}
                              </span>
                              <span className="text-[11px] text-zinc-400 dark:text-zinc-500 block truncate">
                                {item.tema}
                              </span>
                            </div>
                          </div>

                          <div className="flex items-center justify-between gap-2 pl-7">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              {catalogNode && (
                                <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold tabular-nums px-1.5 py-0.5 rounded-md bg-zinc-100 dark:bg-[#18181b] text-zinc-600 dark:text-zinc-300">
                                  <Flame className="w-3 h-3 text-amber-500" strokeWidth={1.75} />
                                  {catalogNode.incidence.fireCount}
                                </span>
                              )}
                              {metric && (
                                <span
                                  className={`text-[10px] font-semibold tabular-nums px-1.5 py-0.5 rounded-md ${metric.badgeColorClass}`}
                                >
                                  {metric.answered === 0 ? '--' : `${metric.accuracyRate}%`}
                                </span>
                              )}
                              {item.kind === 'custom' && (
                                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-zinc-100 dark:bg-[#18181b] text-zinc-500 dark:text-zinc-400">
                                  Livre
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-0.5 shrink-0">
                              <Tooltip content="Agendar no Calendário" position="top">
                                <button
                                  type="button"
                                  onClick={() => handleScheduleItem(item)}
                                  className="p-1.5 rounded-lg text-[var(--primary-color)] hover:bg-[var(--accent-subtle)] cursor-pointer"
                                  aria-label="Agendar no Calendário"
                                >
                                  <CalendarPlus className="w-3.5 h-3.5" strokeWidth={1.75} />
                                </button>
                              </Tooltip>
                              {catalogNode && (
                                <>
                                  <Tooltip content="Ler Resumo Oficial" position="top">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onNavigateToResumo(catalogNode.especialidade, catalogNode.foco)
                                      }
                                      className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                                      aria-label="Ler Resumo"
                                    >
                                      <BookOpen className="w-3.5 h-3.5" strokeWidth={1.75} />
                                    </button>
                                  </Tooltip>
                                  <Tooltip content="Resolver Questões" position="top">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onNavigateToQuestoes(catalogNode.especialidade, catalogNode.foco)
                                      }
                                      className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                                      aria-label="Resolver Questões"
                                    >
                                      <FileQuestion className="w-3.5 h-3.5" strokeWidth={1.75} />
                                    </button>
                                  </Tooltip>
                                </>
                              )}
                              <Tooltip content="Remover item" position="top">
                                <button
                                  type="button"
                                  onClick={() => handleRemoveItem(item.id)}
                                  className="p-1.5 rounded-lg text-zinc-400 hover:text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                                  aria-label="Remover item"
                                >
                                  <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                                </button>
                              </Tooltip>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {/* Modal de Adição de Itens */}
      <AddCustomChecklistItemModal
        isOpen={isAddItemOpen}
        enrichedFoci={enrichedFoci}
        existingFocusKeys={existingFocusKeys}
        onClose={() => setIsAddItemOpen(false)}
        onAddItems={async (newItems) => {
          if (!activeChecklist) return;
          await onUpdateChecklistItems(activeChecklist.id, [...activeChecklist.items, ...newItems]);
        }}
      />

      {/* Confirmação de Exclusão de Checklist */}
      <ConfirmDialog
        isOpen={Boolean(deleteTargetId)}
        title="Excluir checklist personalizado?"
        description="Todos os itens salvos nesta lista personalizada serão removidos. O progresso oficial dos focos estudados no site não será apagado."
        confirmLabel="Excluir"
        cancelLabel="Cancelar"
        variant="destructive"
        onClose={() => setDeleteTargetId(null)}
        onConfirm={async () => {
          if (deleteTargetId) {
            await onDeleteChecklist(deleteTargetId);
          }
          setDeleteTargetId(null);
        }}
      />
    </div>
  );
};
