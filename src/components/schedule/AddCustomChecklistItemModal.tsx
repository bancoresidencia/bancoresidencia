'use client';

import React, { useState, useMemo } from 'react';
import { Plus, Search, Check, BookMarked, PenLine } from 'lucide-react';
import { CustomChecklistItem } from '@/types/studySchedule';
import { EnrichedFocusWithIncidence } from '@/services/examIncidenceService';
import { SPECIALTY_COLORS } from '@/utils/specialtyColors';
import { extractUniqueSpecialties } from '@/utils/scheduleHelpers';
import { BackArrowButton } from '@/components/ui';
import { useOverlayDismiss } from '@/hooks/useOverlayDismiss';

interface AddCustomChecklistItemModalProps {
  isOpen: boolean;
  enrichedFoci: EnrichedFocusWithIncidence[];
  existingFocusKeys: Set<string>;
  onClose: () => void;
  onAddItems: (items: CustomChecklistItem[]) => Promise<void>;
}

export const AddCustomChecklistItemModal: React.FC<AddCustomChecklistItemModalProps> = ({
  isOpen,
  enrichedFoci,
  existingFocusKeys,
  onClose,
  onAddItems
}) => {
  const [tab, setTab] = useState<'catalog' | 'free'>('catalog');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSpecialty, setSelectedSpecialty] = useState('all');
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(() => new Set());

  const catalogSpecialties = useMemo(
    () => extractUniqueSpecialties(enrichedFoci),
    [enrichedFoci]
  );

  // Campos de item livre
  const [freeTitle, setFreeTitle] = useState('');
  const [freeSpecialty, setFreeSpecialty] = useState(() => catalogSpecialties[0] || 'Geral');
  const [freeTema, setFreeTema] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useOverlayDismiss({ isOpen, onClose });

  const filteredFoci = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enrichedFoci
      .filter((f) => {
        if (selectedSpecialty !== 'all' && f.especialidade !== selectedSpecialty) return false;
        if (q) {
          return (
            f.foco.toLowerCase().includes(q) ||
            f.tema.toLowerCase().includes(q) ||
            f.especialidade.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .slice(0, 80);
  }, [enrichedFoci, selectedSpecialty, searchQuery]);

  if (!isOpen) return null;

  const toggleSelectKey = (focusKey: string) => {
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(focusKey)) next.delete(focusKey);
      else next.add(focusKey);
      return next;
    });
  };

  const handleSubmitCatalog = async () => {
    if (selectedKeys.size === 0 || isSubmitting) return;
    setIsSubmitting(true);
    try {
      const now = new Date().toISOString();
      const mapByKey = new Map(enrichedFoci.map((f) => [f.focusKey, f]));
      const newItems: CustomChecklistItem[] = [];
      selectedKeys.forEach((key) => {
        const node = mapByKey.get(key);
        if (!node) return;
        newItems.push({
          id: `citem_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          kind: 'catalog',
          especialidade: node.especialidade,
          tema: node.tema,
          foco: node.foco,
          focusKey: node.focusKey,
          isCompleted: false,
          createdAt: now
        });
      });
      if (newItems.length > 0) {
        await onAddItems(newItems);
      }
      setSelectedKeys(new Set());
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmitFree = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = freeTitle.trim();
    if (!cleanTitle || isSubmitting) return;
    setIsSubmitting(true);
    try {
      const now = new Date().toISOString();
      await onAddItems([
        {
          id: `citem_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          kind: 'custom',
          especialidade: freeSpecialty,
          tema: freeTema.trim() || 'Personalizado',
          foco: cleanTitle,
          isCompleted: false,
          createdAt: now
        }
      ]);
      setFreeTitle('');
      setFreeTema('');
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl bg-white dark:bg-[#121215] border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-custom-item-title"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabeçalho */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between bg-zinc-50/70 dark:bg-[#18181b]/70 shrink-0">
          <div>
            <h2
              id="add-custom-item-title"
              className="text-sm sm:text-base font-bold text-zinc-900 dark:text-zinc-50"
            >
              Adicionar ao Checklist Personalizado
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Importe focos do catálogo oficial ou crie tarefas livres.
            </p>
          </div>
          <BackArrowButton onClick={onClose} variant="ghost" title="Fechar" ariaLabel="Fechar modal" />
        </div>

        {/* Abas */}
        <div className="px-4 sm:px-5 pt-3 shrink-0">
          <div className="grid grid-cols-2 gap-1 bg-zinc-100 dark:bg-[#18181b] p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setTab('catalog')}
              className={`py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${tab === 'catalog'
                  ? 'bg-white dark:bg-[#121215] text-[var(--primary-color)] shadow-2xs'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                }`}
            >
              <BookMarked className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>Importar do Catálogo</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('free')}
              className={`py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${tab === 'free'
                  ? 'bg-white dark:bg-[#121215] text-[var(--primary-color)] shadow-2xs'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                }`}
            >
              <PenLine className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>Item Livre</span>
            </button>
          </div>
        </div>

        {/* Conteúdo da Aba Catálogo */}
        {tab === 'catalog' ? (
          <div className="flex-1 flex flex-col min-h-0 p-4 sm:p-5 space-y-3">
            <div className="flex flex-col sm:flex-row gap-2 shrink-0">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar assunto, tema ou especialidade..."
                  className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#18181b] text-zinc-900 dark:text-zinc-100 focus:outline-hidden focus:ring-1 focus:ring-[var(--primary-color)]"
                />
              </div>
              <select
                value={selectedSpecialty}
                onChange={(e) => setSelectedSpecialty(e.target.value)}
                className="px-3 py-2 text-xs font-semibold rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#18181b] text-zinc-800 dark:text-zinc-200"
              >
                <option value="all">Todas Áreas</option>
                {catalogSpecialties.map((esp) => (
                  <option key={esp} value={esp}>
                    {esp}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex-1 overflow-y-auto border border-zinc-200 dark:border-zinc-800 rounded-xl divide-y divide-zinc-100 dark:divide-zinc-800/70">
              {filteredFoci.length === 0 ? (
                <div className="py-10 text-center text-xs text-zinc-400">
                  Nenhum assunto encontrado.
                </div>
              ) : (
                filteredFoci.map((node) => {
                  const alreadyAdded = existingFocusKeys.has(node.focusKey);
                  const isSelected = selectedKeys.has(node.focusKey);
                  const color = SPECIALTY_COLORS[node.especialidade] || '#8b5cf6';

                  return (
                    <button
                      key={node.focusKey}
                      type="button"
                      disabled={alreadyAdded}
                      onClick={() => toggleSelectKey(node.focusKey)}
                      className={`w-full px-3 py-2.5 text-left flex items-center justify-between gap-2 transition-colors ${alreadyAdded
                          ? 'opacity-50 cursor-not-allowed bg-zinc-50 dark:bg-zinc-900/40'
                          : isSelected
                            ? 'bg-[var(--accent-subtle)] cursor-pointer'
                            : 'hover:bg-zinc-50 dark:hover:bg-zinc-800/40 cursor-pointer'
                        }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: color }}
                          />
                          <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                            {node.foco}
                          </span>
                        </div>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate pl-3.5">
                          {node.especialidade} › {node.tema}
                        </p>
                      </div>

                      <div className="shrink-0">
                        {alreadyAdded ? (
                          <span className="text-[10px] font-semibold text-zinc-400 px-2 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800">
                            Já adicionado
                          </span>
                        ) : (
                          <span
                            className={`w-5 h-5 rounded-md border flex items-center justify-center transition-colors ${isSelected
                                ? 'bg-[var(--primary-color)] border-[var(--primary-color)] text-[var(--primary-contrast)]'
                                : 'border-zinc-300 dark:border-zinc-700'
                              }`}
                          >
                            {isSelected && <Check className="w-3.5 h-3.5" strokeWidth={2.5} />}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-zinc-200 dark:border-zinc-800 shrink-0">
              <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400 tabular-nums">
                {selectedKeys.size} selecionado(s)
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3.5 py-2 text-xs font-semibold rounded-xl text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={selectedKeys.size === 0 || isSubmitting}
                  onClick={handleSubmitCatalog}
                  className="px-4 py-2 text-xs font-bold rounded-xl bg-[var(--primary-color)] hover:bg-[var(--primary-hover)] text-[var(--primary-contrast)] disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Adicionar Selecionados</span>
                </button>
              </div>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmitFree} className="p-4 sm:p-5 space-y-4">
            <div>
              <label
                htmlFor="custom-item-title"
                className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 block mb-1.5"
              >
                Título do assunto ou tarefa *
              </label>
              <input
                id="custom-item-title"
                type="text"
                required
                value={freeTitle}
                onChange={(e) => setFreeTitle(e.target.value)}
                placeholder="Ex: Simulado ENARE 2024, Revisar ECG, Aula de Nefro..."
                className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#18181b] text-zinc-900 dark:text-zinc-100 focus:outline-hidden focus:ring-1 focus:ring-[var(--primary-color)]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="custom-item-specialty"
                  className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 block mb-1.5"
                >
                  Especialidade (Coluna)
                </label>
                <select
                  id="custom-item-specialty"
                  value={freeSpecialty}
                  onChange={(e) => setFreeSpecialty(e.target.value)}
                  className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#18181b] text-zinc-900 dark:text-zinc-100"
                >
                  {[...catalogSpecialties, 'Geral'].map((esp) => (
                    <option key={esp} value={esp}>
                      {esp}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="custom-item-tema"
                  className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 block mb-1.5"
                >
                  Subgrupo / Tema (opcional)
                </label>
                <input
                  id="custom-item-tema"
                  type="text"
                  value={freeTema}
                  onChange={(e) => setFreeTema(e.target.value)}
                  placeholder="Ex: Reta Final, Simulados..."
                  className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#18181b] text-zinc-900 dark:text-zinc-100 focus:outline-hidden focus:ring-1 focus:ring-[var(--primary-color)]"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-zinc-200 dark:border-zinc-800">
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-2 text-xs font-semibold rounded-xl text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={!freeTitle.trim() || isSubmitting}
                className="px-4 py-2 text-xs font-bold rounded-xl bg-[var(--primary-color)] hover:bg-[var(--primary-hover)] text-[var(--primary-contrast)] disabled:opacity-50 flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Adicionar Item</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

