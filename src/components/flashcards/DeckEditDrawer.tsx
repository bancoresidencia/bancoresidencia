'use client';

import React, { useState, useMemo } from 'react';
import { X, Search, Play, Pencil, Check, Plus, Trash2, RotateCcw } from 'lucide-react';
import { FlashcardItem } from '@/types/flashcards';
import { useTheme } from '@/context/ThemeContext';
import { flashcardsService } from '@/services/flashcardsService';

type StatusFilter = 'all' | 'new' | 'learning' | 'review';

interface DeckEditDrawerProps {
  isOpen: boolean;
  title: string;
  cards: FlashcardItem[];
  onClose: () => void;
  onStartStudy?: (cards: FlashcardItem[], title: string) => void;
  onSaveCard?: (cardId: string, front: string, back: string) => void;
  onDeleteCard?: (cardId: string) => void;
  onRenameDeck?: (newTitle: string) => void;
  onAddCard?: () => void;
}

export const DeckEditDrawer: React.FC<DeckEditDrawerProps> = ({
  isOpen,
  title,
  cards,
  onClose,
  onStartStudy,
  onSaveCard,
  onDeleteCard,
  onRenameDeck,
  onAddCard
}) => {
  const { accentConfig } = useTheme();
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [editingCardId, setEditingCardId] = useState<string | null>(null);
  const [draftFront, setDraftFront] = useState('');
  const [draftBack, setDraftBack] = useState('');
  const [localEdits, setLocalEdits] = useState<Record<string, { front: string; back: string }>>({});
  const [deletedIds, setDeletedIds] = useState<Set<string>>(new Set());
  const [isRenaming, setIsRenaming] = useState(false);
  const [draftTitle, setDraftTitle] = useState(title);
  const [resetFeedback, setResetFeedback] = useState<string | null>(null);

  const visibleCards = useMemo(() => {
    const q = query.trim().toLowerCase();
    return cards.filter((c) => {
      if (deletedIds.has(c.id)) return false;
      if (statusFilter !== 'all') {
        const state = c.progress?.state ?? 'new';
        if (statusFilter === 'new' && state !== 'new') return false;
        if (statusFilter === 'learning' && state !== 'learning' && state !== 'relearning') return false;
        if (statusFilter === 'review' && state !== 'review') return false;
      }
      if (q) {
        const front = (localEdits[c.id]?.front ?? c.front ?? '').toLowerCase();
        const tema = (c.theme || '').toLowerCase();
        if (!front.includes(q) && !tema.includes(q)) return false;
      }
      return true;
    });
  }, [cards, deletedIds, statusFilter, query, localEdits]);

  if (!isOpen) return null;

  const handleResetCard = (cardId: string) => {
    try {
      localStorage.removeItem(`bancoresidencia_flashcard_progress_${cardId}`);
    } catch { /* ignore */ }
    setResetFeedback('Progresso do cartão zerado.');
    setTimeout(() => setResetFeedback(null), 2000);
  };

  const handleResetDeck = () => {
    visibleCards.forEach((c) => {
      try {
        localStorage.removeItem(`bancoresidencia_flashcard_progress_${c.id}`);
      } catch { /* ignore */ }
    });
    setResetFeedback(`Progresso de ${visibleCards.length} cartões zerado.`);
    setTimeout(() => setResetFeedback(null), 2500);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-[#121215] border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-2xl w-full max-w-lg max-h-[82vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabeçalho */}
        <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            {isRenaming ? (
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={draftTitle}
                  onChange={(e) => setDraftTitle(e.target.value)}
                  className="px-2.5 py-1 text-sm font-bold bg-zinc-50 dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-lg w-full focus:outline-none"
                  autoFocus
                />
                <button
                  type="button"
                  onClick={() => {
                    if (draftTitle.trim()) onRenameDeck?.(draftTitle.trim());
                    setIsRenaming(false);
                  }}
                  className="p-1.5 rounded-lg text-white cursor-pointer"
                  style={{ backgroundColor: accentConfig.primaryHex }}
                >
                  <Check className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-1.5 min-w-0">
                <h3 className="font-heading font-black text-base text-zinc-900 dark:text-zinc-100 truncate">
                  {title}
                </h3>
                {onRenameDeck && (
                  <button
                    type="button"
                    onClick={() => {
                      setDraftTitle(title);
                      setIsRenaming(true);
                    }}
                    className="p-1 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer shrink-0"
                    title="Renomear baralho"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            )}
            <p className="text-xs text-zinc-500 mt-0.5">
              {visibleCards.length} de {cards.length - deletedIds.size} cartões
              {resetFeedback && (
                <span className="ml-2 text-emerald-600 dark:text-emerald-400 font-semibold">
                  • {resetFeedback}
                </span>
              )}
            </p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {onAddCard && (
              <button
                type="button"
                onClick={onAddCard}
                className="px-2.5 py-1.5 rounded-xl text-xs font-bold text-white inline-flex items-center gap-1 cursor-pointer hover:opacity-95"
                style={{ backgroundColor: accentConfig.primaryHex }}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Novo Cartão</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Busca e Filtro por Status */}
        <div className="px-4 pt-3 space-y-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar cartão neste baralho..."
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-zinc-50 dark:bg-zinc-900/60 border border-zinc-200 dark:border-zinc-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]/30"
            />
          </div>
          <div className="flex items-center gap-1 text-[11px]">
            {(
              [
                { id: 'all', label: 'Todos' },
                { id: 'new', label: 'Novos' },
                { id: 'learning', label: 'Aprender' },
                { id: 'review', label: 'Revisar' }
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-2.5 py-1 rounded-lg font-semibold transition-colors cursor-pointer ${
                  statusFilter === tab.id
                    ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                    : 'text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Lista de Cartões */}
        <div className="p-4 overflow-y-auto space-y-2 flex-1">
          {visibleCards.slice(0, 50).map((card) => {
            const currentFront = localEdits[card.id]?.front ?? card.front ?? '';
            const currentBack = localEdits[card.id]?.back ?? card.back ?? '';
            const isEditing = editingCardId === card.id;

            return (
              <div
                key={card.id}
                className="group p-3 rounded-xl bg-zinc-50 dark:bg-zinc-900/60 border border-zinc-200/70 dark:border-zinc-800/70 text-xs space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate font-medium text-zinc-800 dark:text-zinc-200">
                    {currentFront || card.id}
                  </span>
                  <div className="flex items-center gap-1 shrink-0 opacity-60 group-hover:opacity-100 transition-opacity">
                    <button
                      type="button"
                      onClick={() => {
                        if (isEditing) {
                          setEditingCardId(null);
                        } else {
                          setEditingCardId(card.id);
                          setDraftFront(currentFront);
                          setDraftBack(currentBack);
                        }
                      }}
                      className="p-1 rounded-lg text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 cursor-pointer"
                      title="Editar cartão"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleResetCard(card.id)}
                      className="p-1 rounded-lg text-zinc-400 hover:text-amber-600 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 cursor-pointer"
                      title="Zerar progresso FSRS deste cartão"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDeletedIds((prev) => new Set(prev).add(card.id));
                        onDeleteCard?.(card.id);
                      }}
                      className="p-1 rounded-lg text-zinc-400 hover:text-rose-500 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 cursor-pointer"
                      title="Excluir cartão"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {isEditing && (
                  <div className="pt-2 border-t border-zinc-200/70 dark:border-zinc-800/70 space-y-2">
                    <input
                      type="text"
                      value={draftFront}
                      onChange={(e) => setDraftFront(e.target.value)}
                      placeholder="Frente do cartão"
                      className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]/30"
                    />
                    <textarea
                      rows={2}
                      value={draftBack}
                      onChange={(e) => setDraftBack(e.target.value)}
                      placeholder="Verso / resposta"
                      className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]/30"
                    />
                    <div className="flex justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => setEditingCardId(null)}
                        className="px-2.5 py-1 rounded-lg text-[11px] font-semibold text-zinc-500 hover:bg-zinc-200/60 dark:hover:bg-zinc-800 cursor-pointer"
                      >
                        Cancelar
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setLocalEdits((prev) => ({
                            ...prev,
                            [card.id]: { front: draftFront, back: draftBack }
                          }));
                          onSaveCard?.(card.id, draftFront, draftBack);
                          setEditingCardId(null);
                        }}
                        className="px-2.5 py-1 rounded-lg text-[11px] font-bold text-white inline-flex items-center gap-1 cursor-pointer"
                        style={{ backgroundColor: accentConfig.primaryHex }}
                      >
                        <Check className="w-3 h-3" />
                        <span>Salvar</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
          {visibleCards.length === 0 && (
            <p className="text-xs text-center text-zinc-400 py-6">
              Nenhum cartão encontrado.
            </p>
          )}
          {visibleCards.length > 50 && (
            <p className="text-[11px] text-center text-zinc-400 pt-1">
              Mostrando os primeiros 50 de {visibleCards.length} cartões.
            </p>
          )}
        </div>

        {/* Rodapé */}
        <div className="px-5 py-3 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {onStartStudy && visibleCards.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  onStartStudy(visibleCards, `${title} (${visibleCards.length} cards)`);
                  onClose();
                }}
                className="px-3.5 py-1.5 rounded-xl text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer hover:opacity-95"
                style={{ backgroundColor: accentConfig.primaryHex }}
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Estudar Baralho</span>
              </button>
            )}
            {visibleCards.length > 0 && (
              <button
                type="button"
                onClick={handleResetDeck}
                className="px-3 py-1.5 rounded-xl text-xs font-semibold text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 inline-flex items-center gap-1.5 cursor-pointer"
                title="Zerar progresso FSRS de todos os cartões filtrados"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Zerar Progresso</span>
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-xl text-xs font-semibold text-zinc-600 dark:text-zinc-300 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 cursor-pointer"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
};
