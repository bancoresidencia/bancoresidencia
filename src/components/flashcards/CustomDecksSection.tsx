'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  Layers,
  Plus,
  Play,
  Trash2,
  Edit2,
  Star,
  SlidersHorizontal,
  Search,
  X,
  Filter,
  CheckSquare,
  Square
} from 'lucide-react';
import { FlashcardItem, CustomFlashcardDeck } from '@/types/flashcards';
import { useTheme } from '@/context/ThemeContext';
import { useAuth } from '@/context/AuthContext';
import { flashcardsService, isUserCreatedFlashcardId } from '@/services/flashcardsService';
import { calculateAnkiDeckCounts } from '@/utils/ankiScheduler';
import { CreateCustomDeckModal } from './CreateCustomDeckModal';
import { AnimatedNumber } from './AnimatedNumber';


interface CustomDecksSectionProps {
  allFlashcards: FlashcardItem[];
  onStartStudy: (
    cards: FlashcardItem[],
    title: string,
    overridePriorityOnly?: boolean,
    allCardsMode?: boolean
  ) => void;
  onOpenCustomStudy?: (cards: FlashcardItem[], title: string) => void;
  onDeckCountChange?: (count: number) => void;
  onCardsChange?: () => void;
}

export const CustomDecksSection: React.FC<CustomDecksSectionProps> = ({
  allFlashcards,
  onStartStudy,
  onOpenCustomStudy,
  onDeckCountChange,
  onCardsChange
}) => {
  const { accentConfig } = useTheme();
  const { user } = useAuth();

  const [isModalOpen, setIsModalOpen] = useState(false);

  const [deckToEdit, setDeckToEdit] = useState<CustomFlashcardDeck | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [onlyWithPending, setOnlyWithPending] = useState(false);
  const [selectedDeckIds, setSelectedDeckIds] = useState<Set<string>>(new Set());

  // Baralhos personalizados do estudante
  const [decks, setDecks] = useState<CustomFlashcardDeck[]>(() => {
    return flashcardsService.getPersonalizedDecks(user?.id);
  });

  useEffect(() => {
    const localDecks = flashcardsService.getPersonalizedDecks(user?.id);
    setDecks(localDecks);
    if (user?.id) {
      flashcardsService.syncRemotePersonalizedDecks(user.id).then((synced) => {
        setDecks(synced);
        if (onDeckCountChange) {
          onDeckCountChange(synced.length);
        }
      });
    }
  }, [user?.id, onDeckCountChange]);

  const refreshDecks = () => {
    const updated = flashcardsService.getPersonalizedDecks(user?.id);
    setDecks(updated);
    if (onDeckCountChange) {
      onDeckCountChange(updated.length);
    }
    onCardsChange?.();
  };

  const handleDeleteDeck = (deckId: string, deckName: string) => {
    if (confirm(`Deseja excluir o baralho personalizado "${deckName}"?`)) {
      flashcardsService.deletePersonalizedDeck(deckId, user?.id);
      refreshDecks();
    }
  };

  const handleEditDeck = (deck: CustomFlashcardDeck) => {
    setDeckToEdit(deck);
    setIsModalOpen(true);
  };

  const handleOpenCreateModal = () => {
    setDeckToEdit(null);
    setIsModalOpen(true);
  };

  // Calcula contagens Anki para um baralho personalizado
  const getDeckStats = (deck: CustomFlashcardDeck) => {
    const userCustomDecks = flashcardsService.getCustomDecks(user?.id);
    const cards = flashcardsService.resolvePersonalizedDeckCards(
      deck,
      allFlashcards,
      userCustomDecks
    );
    const counts = calculateAnkiDeckCounts(cards);

    const brCount = cards.filter((c) => !isUserCreatedFlashcardId(c.id)).length;
    const userCount = cards.filter((c) => isUserCreatedFlashcardId(c.id)).length;

    return {
      cards,
      novo: counts.novo,
      aprender: counts.aprender,
      revisar: counts.revisar,
      total: counts.total,
      brCount,
      userCount
    };
  };

  // Renderizador de números estilo Anki
  const renderCountNumber = (val: number, type: 'novo' | 'aprender' | 'revisar') => {
    if (val === 0) {
      return (
        <span className="font-mono text-zinc-400 dark:text-zinc-600 font-normal">
          0
        </span>
      );
    }
    if (type === 'novo') {
      return (
        <span className="font-mono font-bold text-[var(--primary-color)]">
          {val}
        </span>
      );
    }
    if (type === 'aprender') {
      return (
        <span className="font-mono font-bold text-rose-600 dark:text-rose-400">
          {val}
        </span>
      );
    }
    return (
      <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
        {val}
      </span>
    );
  };

  return (
    <div className="space-y-4">
      {/* Lista / Tabela de Baralhos ou Empty State */}
      {decks.length === 0 ? (
        <div className="bg-white dark:bg-[#121215] border border-zinc-200 dark:border-zinc-800/80 rounded-2xl p-8 sm:p-12 text-center shadow-xs space-y-4">
          <div
            className="w-14 h-14 rounded-2xl flex items-center justify-center text-white mx-auto shadow-md"
            style={{ backgroundColor: accentConfig.primaryHex }}
          >
            <Layers className="w-7 h-7" />
          </div>

          <div className="max-w-md mx-auto space-y-1.5">
            <h3 className="font-heading font-black text-base sm:text-lg text-zinc-900 dark:text-zinc-100">
              Crie seu Primeiro Baralho Personalizado
            </h3>
            <p className="text-xs text-zinc-500 leading-relaxed">
              Você pode selecionar especialidades inteiras do Hippocampus, aplicar o filtro de cartões essenciais e misturar com suas anotações autorais para um estudo focado.
            </p>
          </div>

          <div className="pt-2">
            <button
              type="button"
              onClick={handleOpenCreateModal}
              className="px-5 py-2.5 rounded-xl text-xs font-bold text-white transition-all cursor-pointer shadow-xs inline-flex items-center gap-2 hover:opacity-95 active:scale-98"
              style={{ backgroundColor: accentConfig.primaryHex }}
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
              <span>Criar Baralho Personalizado Agora</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {(() => {
            const q = searchQuery.trim().toLowerCase();
            const deckEntries = decks.map((deck) => ({ deck, stats: getDeckStats(deck) }));
            const filteredEntries = deckEntries.filter(({ deck, stats }) => {
              if (q && !deck.name.toLowerCase().includes(q)) return false;
              if (onlyWithPending && stats.novo + stats.aprender + stats.revisar === 0) return false;
              return true;
            });
            const activeEntries =
              selectedDeckIds.size > 0
                ? deckEntries.filter(({ deck }) => selectedDeckIds.has(deck.id))
                : filteredEntries;
            const globalCounts = activeEntries.reduce(
              (acc, { stats }) => ({
                novo: acc.novo + stats.novo,
                aprender: acc.aprender + stats.aprender,
                revisar: acc.revisar + stats.revisar
              }),
              { novo: 0, aprender: 0, revisar: 0 }
            );
            const globalTotal = globalCounts.novo + globalCounts.aprender + globalCounts.revisar;
            const activeCards = activeEntries.flatMap(({ stats }) => stats.cards);

            return (
              <>
                {/* Barra de Resumo + Play Global */}
                <div className="bg-white dark:bg-[#121215] border border-zinc-200/80 dark:border-zinc-800/80 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3 flex-wrap">
                    <button
                      type="button"
                      onClick={handleOpenCreateModal}
                      className="px-3.5 py-2 rounded-xl text-xs font-bold text-white transition-all cursor-pointer shadow-xs inline-flex items-center justify-center gap-1.5 hover:opacity-95 active:scale-98"
                      style={{ backgroundColor: accentConfig.primaryHex }}
                    >
                      <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                      <span>Novo Baralho Personalizado</span>
                    </button>
                    {selectedDeckIds.size > 0 && (
                      <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                        {selectedDeckIds.size} {selectedDeckIds.size === 1 ? 'baralho selecionado' : 'baralhos selecionados'}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-col items-start sm:items-end shrink-0 select-none ml-auto">
                    <div className="flex items-center gap-3">
                      <span className="text-2xl sm:text-3xl font-black font-sans tracking-tight tabular-nums text-zinc-900 dark:text-white">
                        <AnimatedNumber value={globalTotal} />
                      </span>
                      <button
                        type="button"
                        disabled={activeCards.length === 0}
                        onClick={() =>
                          onStartStudy(
                            activeCards,
                            selectedDeckIds.size > 0
                              ? `Baralhos Selecionados (${activeCards.length} cards)`
                              : `Baralhos Personalizados (${activeCards.length} cards)`
                          )
                        }
                        className="h-9 px-3 rounded-xl flex items-center justify-center text-white shadow-sm transition-all active:scale-95 disabled:opacity-40 cursor-pointer"
                        style={{ backgroundColor: accentConfig.primaryHex }}
                        title="Estudar baralhos"
                      >
                        <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                      </button>
                    </div>
                    <div className="flex items-center gap-2 sm:gap-2.5 mt-0.5 text-[11px] font-medium tabular-nums">
                      <span className={`text-[var(--primary-color)] font-semibold ${globalCounts.novo === 0 ? 'opacity-45' : ''}`}>
                        • <AnimatedNumber value={globalCounts.novo} /> novos
                      </span>
                      <span className={`text-rose-600 dark:text-rose-400 font-semibold ${globalCounts.aprender === 0 ? 'opacity-45' : ''}`}>
                        • <AnimatedNumber value={globalCounts.aprender} /> aprender
                      </span>
                      <span className={`text-emerald-600 dark:text-emerald-400 font-semibold ${globalCounts.revisar === 0 ? 'opacity-45' : ''}`}>
                        • <AnimatedNumber value={globalCounts.revisar} /> revisar
                      </span>
                    </div>
                  </div>
                </div>

                {/* Barra de Busca e Filtro */}
                <div className="bg-white dark:bg-[#121215] border border-zinc-200/80 dark:border-zinc-800/80 rounded-2xl p-2.5 flex flex-wrap items-center gap-2">
                  <div className="relative flex-1 min-w-[200px]">
                    <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Buscar baralho personalizado..."
                      className="w-full pl-9 pr-8 py-1.5 text-xs bg-zinc-50 dark:bg-zinc-900/60 border border-zinc-200/80 dark:border-zinc-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]/30"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setOnlyWithPending((v) => !v)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                      onlyWithPending
                        ? 'bg-[var(--accent-subtle)] text-[var(--primary-color)] border-[var(--accent-border)]'
                        : 'bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50'
                    }`}
                  >
                    <Filter className="w-3.5 h-3.5" />
                    <span>Só Pendências</span>
                  </button>
                </div>

                <div className="bg-white dark:bg-[#121215] border border-zinc-200/80 dark:border-zinc-800/80 rounded-xl overflow-visible">
          {/* Cabeçalho */}
          <div className="grid grid-cols-12 items-center px-3.5 sm:px-4 py-2.5 bg-zinc-50/70 dark:bg-zinc-900/50 border-b border-zinc-200/80 dark:border-zinc-800 text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 select-none">
            <div className="col-span-6 sm:col-span-9 truncate">Baralho Personalizado</div>
            <div className="col-span-2 sm:col-span-1 text-right">Novo</div>
            <div className="col-span-2 sm:col-span-1 text-right">
              <span className="sm:hidden">Apr.</span>
              <span className="hidden sm:inline">Aprender</span>
            </div>
            <div className="col-span-2 sm:col-span-1 text-right">
              <span className="sm:hidden">Rev.</span>
              <span className="hidden sm:inline">Revisar</span>
            </div>
          </div>

          {/* Linhas dos Baralhos */}
          <div className="divide-y divide-zinc-100 dark:divide-zinc-800/60">
            {filteredEntries.map(({ deck, stats }) => {
              const isSelected = selectedDeckIds.has(deck.id);

              return (
                <div
                  key={deck.id}
                  className={`relative grid grid-cols-12 items-center px-3.5 sm:px-4 py-3 sm:py-3.5 transition-colors select-none group ${
                    isSelected
                      ? 'bg-[var(--accent-subtle)]'
                      : 'hover:bg-zinc-50/80 dark:hover:bg-zinc-900/50'
                  }`}
                >
                  {/* Nome e Composição do Baralho (clicável para estudar ou editar) */}
                  <div
                    onClick={() => {
                      if (stats.cards.length > 0) {
                        onStartStudy(stats.cards, `${deck.name} (${stats.cards.length} cards)`);
                      } else {
                        handleEditDeck(deck);
                      }
                    }}
                    className="col-span-6 sm:col-span-9 flex items-center gap-2.5 sm:gap-3 min-w-0 pr-2 cursor-pointer touch-manipulation"
                  >
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedDeckIds((prev) => {
                          const next = new Set(prev);
                          if (next.has(deck.id)) next.delete(deck.id);
                          else next.add(deck.id);
                          return next;
                        });
                      }}
                      className="text-zinc-400 hover:text-[var(--primary-color)] transition-colors shrink-0 cursor-pointer"
                      title="Selecionar baralho"
                    >
                      {isSelected ? (
                        <CheckSquare className="w-4 h-4 text-[var(--primary-color)]" />
                      ) : (
                        <Square className="w-4 h-4" />
                      )}
                    </button>
                    <div className="w-9 h-9 rounded-xl bg-amber-500/10 text-amber-500 flex items-center justify-center shrink-0">
                      <Layers className="w-4 h-4" />
                    </div>

                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-heading font-black text-xs sm:text-[13px] text-zinc-900 dark:text-zinc-100 truncate">
                          {deck.name}
                        </span>

                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${deck.deckType === 'smart' ||
                              (deck.dynamicFilters && deck.dynamicFilters.length > 0)
                              ? 'bg-[var(--accent-subtle)] text-[var(--primary-color)] border-[var(--accent-border)]'
                              : 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20'
                            }`}
                        >
                          {deck.deckType === 'smart' ||
                            (deck.dynamicFilters && deck.dynamicFilters.length > 0)
                            ? 'Smart'
                            : 'Misto'}
                        </span>

                        {deck.priorityOnly && (
                          <span className="px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 inline-flex items-center gap-1">
                            <Star className="w-2.5 h-2.5 fill-current" />
                            <span>Essenciais</span>
                          </span>
                        )}
                      </div>

                      {/* Subtítulo com detalhes e badges de matérias */}
                      <div className="flex items-center gap-1.5 text-[10px] text-zinc-400 dark:text-zinc-500 flex-wrap">
                        {deck.selectedNodeKeys && deck.selectedNodeKeys.length > 0 ? (
                          <span>
                            {deck.selectedNodeKeys.length} {deck.selectedNodeKeys.length === 1 ? 'tópico do BR' : 'tópicos do BR'}
                            {deck.specialties && deck.specialties.length > 0 ? ` (${deck.specialties.join(', ')})` : ''}
                          </span>
                        ) : deck.specialties && deck.specialties.length > 0 ? (
                          <span>
                            {deck.specialties.join(', ')}
                          </span>
                        ) : null}

                        <span>•</span>
                        <span className="font-mono text-zinc-500 dark:text-zinc-400">
                          {stats.brCount} BR + {stats.userCount} autorais ({stats.total} total)
                        </span>

                        {deck.description && (
                          <>
                            <span>•</span>
                            <span className="truncate max-w-[200px] text-zinc-400">
                              {deck.description}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Colunas Anki */}
                  <div className="col-span-2 sm:col-span-1 text-right text-xs">
                    {renderCountNumber(stats.novo, 'novo')}
                  </div>
                  <div className="col-span-2 sm:col-span-1 text-right text-xs">
                    {renderCountNumber(stats.aprender, 'aprender')}
                  </div>
                  <div className="col-span-2 sm:col-span-1 text-right text-xs">
                    {renderCountNumber(stats.revisar, 'revisar')}
                  </div>

                  {/* Ações Desktop flutuantes fora do card na margem direita (ponte contínua com pl-2) e Barra Compacta Mobile */}
                  <div className="col-span-12 sm:col-span-auto flex items-center justify-end sm:justify-center gap-1.5 sm:gap-1 pt-2.5 mt-2 sm:pt-0 sm:mt-0 border-t border-zinc-100 dark:border-zinc-800/60 sm:border-0 sm:absolute sm:left-full sm:pl-2 sm:top-1/2 sm:-translate-y-1/2 sm:z-20 sm:opacity-0 sm:pointer-events-none sm:group-hover:opacity-100 sm:group-hover:pointer-events-auto sm:focus-within:opacity-100 sm:focus-within:pointer-events-auto transition-opacity duration-150">
                    <div className="flex items-center gap-1.5 sm:gap-1 sm:bg-white/95 sm:dark:bg-[#121215]/95 sm:backdrop-blur-xs sm:px-1.5 sm:py-0.5 sm:rounded-lg sm:shadow-xs sm:border sm:border-zinc-200/80 sm:dark:border-zinc-800">
                    {stats.cards.length > 0 ? (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            onStartStudy(
                              stats.cards,
                              `${deck.name} (${stats.cards.length} cards)`
                            )
                          }
                          className="sm:hidden inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[34px] rounded-lg text-[11px] font-bold bg-emerald-600 text-white transition-colors cursor-pointer touch-manipulation"
                          title="Estudar este baralho personalizado"
                        >
                          <Play className="w-3.5 h-3.5 fill-current" />
                          <span>Estudar</span>
                        </button>
                        {onOpenCustomStudy && (
                          <button
                            type="button"
                            onClick={() =>
                              onOpenCustomStudy(
                                stats.cards,
                                `Estudo Personalizado: ${deck.name}`
                              )
                            }
                            className="inline-flex items-center gap-1 px-2 py-1.5 sm:p-1.5 min-h-[34px] sm:min-h-0 rounded-lg text-[11px] font-bold text-zinc-400 hover:text-white hover:bg-[var(--primary-hover)] transition-colors cursor-pointer touch-manipulation"
                            title="Estudo Personalizado (Sem alterar FSRS)"
                          >
                            <SlidersHorizontal className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </>
                    ) : (
                      <span className="text-[10px] text-zinc-400 font-mono px-1">0 cards</span>
                    )}

                    <button
                      type="button"
                      onClick={() => handleEditDeck(deck)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 sm:p-1.5 min-h-[34px] sm:min-h-0 rounded-lg text-[11px] font-semibold bg-zinc-100 dark:bg-zinc-800/80 sm:bg-transparent text-zinc-600 dark:text-zinc-300 sm:text-zinc-400 hover:text-[var(--primary-color)] hover:bg-zinc-200/70 dark:hover:bg-zinc-800 transition-colors cursor-pointer touch-manipulation"
                      title="Editar composição do baralho"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                      <span className="sm:hidden">Editar</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDeleteDeck(deck.id, deck.name)}
                      className="inline-flex items-center justify-center p-2 sm:p-1.5 min-w-[34px] min-h-[34px] sm:min-w-0 sm:min-h-0 rounded-lg text-zinc-400 hover:text-rose-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer touch-manipulation"
                      title="Excluir baralho personalizado"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
              </>
            );
          })()}
        </div>
      )}

      {/* Modal de Criação / Edição */}
      <CreateCustomDeckModal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setDeckToEdit(null);
        }}
        onDeckSaved={refreshDecks}
        allFlashcards={allFlashcards}
        deckToEdit={deckToEdit}
      />
    </div>
  );
};
