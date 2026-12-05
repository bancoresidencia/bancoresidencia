'use client';

import React, { useState, useMemo, useEffect } from 'react';
import {
  Layers,
  Plus,
  Play,
  FolderPlus,
  Table,
  Trash2,
  FileSpreadsheet,
  SlidersHorizontal,
  CheckCircle2,
  X,
  GripVertical,
  ChevronRight,
  ChevronDown,
  Search,
  Filter,
  CheckSquare,
  Square,
  Pencil
} from 'lucide-react';
import {
  FlashcardItem,
  CustomFlashcardDeck,
  DynamicFilterCriterion
} from '@/types/flashcards';
import { useTheme } from '@/context/ThemeContext';
import { useAuth } from '@/context/AuthContext';
import { flashcardsService } from '@/services/flashcardsService';
import {
  buildOriginalDeckTree,
  flattenOriginalDeckTree,
  matchesDynamicFilterCriteria,
  computeMovedDeckUpdates
} from '@/utils/ankiDeckTree';
import { CreateDeckModal } from './CreateDeckModal';
import { OriginalCardsBrowser } from './OriginalCardsBrowser';
import { CsvFlashcardImportModal } from './CsvFlashcardImportModal';
import { AnimatedNumber } from './AnimatedNumber';
import { DeckEditDrawer } from './DeckEditDrawer';
import { OriginalCardsFilterBar } from './OriginalCardsFilterBar';

interface OriginalCardsSectionProps {
  onStartStudy: (
    cards: FlashcardItem[],
    title: string,
    overridePriorityOnly?: boolean,
    allCardsMode?: boolean
  ) => void;
  onOpenCustomStudy?: (cards: FlashcardItem[], title: string) => void;
  onOpenAddCardForDeck: (deckId: string) => void;
  onCardsChange?: () => void;
  openBrowserNonce?: number;
}

export const OriginalCardsSection: React.FC<OriginalCardsSectionProps> = ({
  onStartStudy,
  onOpenCustomStudy,
  onOpenAddCardForDeck,
  onCardsChange,
  openBrowserNonce = 0
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [onlyWithPending, setOnlyWithPending] = useState(false);
  const [selectedPaths, setSelectedPaths] = useState<Set<string>>(new Set());
  const [editingDeckNode, setEditingDeckNode] = useState<{ title: string; cards: FlashcardItem[] } | null>(null);

  const { accentConfig } = useTheme();
  const { user } = useAuth();

  const [isCreateDeckOpen, setIsCreateDeckOpen] = useState(false);
  const [createSubDeckParentPath, setCreateSubDeckParentPath] = useState<string | null>(null);
  const [expandedDeckPaths, setExpandedDeckPaths] = useState<Record<string, boolean>>({});
  const [isCsvModalOpen, setIsCsvModalOpen] = useState(false);
  const [viewMode, setViewMode] = useState<'decks' | 'browser'>('decks');
  const [draggingPath, setDraggingPath] = useState<string | null>(null);
  const [dragOverTarget, setDragOverTarget] = useState<string | null>(null);

  useEffect(() => {
    if (openBrowserNonce > 0) {
      setViewMode('browser');
    }
  }, [openBrowserNonce]);
  const [saveFilterModal, setSaveFilterModal] = useState<{
    name: string;
    isDynamic: boolean;
  } | null>(null);
  const [sectionToast, setSectionToast] = useState<string | null>(null);

  // Estado dos Filtros Dinâmicos
  const [activeFilters, setActiveFilters] = useState<DynamicFilterCriterion[]>([]);

  // Carrega decks e cartões do usuário
  const [decks, setDecks] = useState<CustomFlashcardDeck[]>(() => {
    return flashcardsService.getCustomDecks(user?.id);
  });

  const [userCards, setUserCards] = useState<FlashcardItem[]>(() => {
    return flashcardsService.getUserCreatedFlashcardsWithProgress(user?.id);
  });

  useEffect(() => {
    setDecks(flashcardsService.getCustomDecks(user?.id));
    setUserCards(flashcardsService.getUserCreatedFlashcardsWithProgress(user?.id));
    if (user?.id) {
      flashcardsService.syncRemoteDecks(user.id).then((syncedDecks) => {
        setDecks(syncedDecks);
      });
      flashcardsService.syncRemoteUserCreatedCards(user.id).then(() => {
        setUserCards(flashcardsService.getUserCreatedFlashcardsWithProgress(user.id));
      });
      flashcardsService.syncRemoteProgress(user.id).then(() => {
        setUserCards(flashcardsService.getUserCreatedFlashcardsWithProgress(user.id));
      });
    }
  }, [user?.id]);

  const refreshData = () => {
    setDecks(flashcardsService.getCustomDecks(user?.id));
    setUserCards(flashcardsService.getUserCreatedFlashcardsWithProgress(user?.id));
    onCardsChange?.();
  };

  // Extrai tags únicas disponíveis nos cartões
  const availableTags = useMemo(() => {
    const tagSet = new Set<string>();
    userCards.forEach((c) => {
      c.tags?.forEach((t) => tagSet.add(t));
    });
    return Array.from(tagSet);
  }, [userCards]);

  // Aplica os filtros dinâmicos aos cartões do usuário
  const filteredCards = useMemo(() => {
    if (activeFilters.length === 0) return userCards;
    const now = new Date();
    return userCards.filter((card) =>
      matchesDynamicFilterCriteria(card, activeFilters, decks, now)
    );
  }, [userCards, activeFilters, decks]);

  const deckTree = useMemo(() => {
    return buildOriginalDeckTree(decks, filteredCards);
  }, [decks, filteredCards]);

  const visibleDeckNodes = useMemo(() => {
    return flattenOriginalDeckTree(deckTree, expandedDeckPaths, false);
  }, [deckTree, expandedDeckPaths]);

  const toggleDeckExpand = (fullPath: string) => {
    setExpandedDeckPaths((prev) => ({
      ...prev,
      [fullPath]: prev[fullPath] !== undefined ? !prev[fullPath] : true
    }));
  };

  const handleMoveDeck = (sourcePath: string, targetParentPath: string | null) => {
    const updatedDecks = computeMovedDeckUpdates(decks, sourcePath, targetParentPath);
    if (updatedDecks.length === 0) return;

    flashcardsService.saveCustomDecksBatch(updatedDecks, user?.id);
    if (targetParentPath) {
      setExpandedDeckPaths((prev) => ({ ...prev, [targetParentPath]: true }));
    }
    refreshData();
    setSectionToast(
      targetParentPath
        ? `Baralho movido para dentro de ${targetParentPath.replace(/::/g, ' › ')}.`
        : 'Baralho movido para a raiz principal.'
    );
    setTimeout(() => setSectionToast(null), 3000);
  };

  // Manipulação de filtros
  const handleAddFilter = (criterion: DynamicFilterCriterion) => {
    setActiveFilters((prev) => [...prev, criterion]);
  };

  const handleRemoveFilter = (id: string) => {
    setActiveFilters((prev) => prev.filter((f) => f.id !== id));
  };

  const handleClearFilters = () => {
    setActiveFilters([]);
  };

  // Salvar a seleção atual como novo baralho personalizado (Smart Deck Dinâmico por padrão)
  const handleSaveAsCustomDeck = () => {
    if (filteredCards.length === 0) {
      setSectionToast('Não há cartões que correspondam aos filtros selecionados.');
      setTimeout(() => setSectionToast(null), 3500);
      return;
    }

    const defaultName = `Filtro: ${activeFilters.map((f) => f.label.split(':')[0]).join(', ')}`;
    setSaveFilterModal({ name: defaultName, isDynamic: true });
  };

  const handleConfirmSaveFilterDeck = (e: React.FormEvent) => {
    e.preventDefault();
    if (!saveFilterModal || !saveFilterModal.name.trim()) return;

    const newDeck: CustomFlashcardDeck = {
      id: `deck-pers-${Date.now()}`,
      name: saveFilterModal.name.trim(),
      description: `Filtros: ${activeFilters.map((f) => f.label).join(' | ')}`,
      specialties: [],
      dynamicFilters: saveFilterModal.isDynamic ? activeFilters : undefined,
      cardIds: saveFilterModal.isDynamic ? undefined : filteredCards.map((c) => c.id),
      deckType: saveFilterModal.isDynamic ? 'smart' : 'original',
      createdAt: new Date().toISOString()
    };

    flashcardsService.savePersonalizedDeck(newDeck, user?.id);
    setSaveFilterModal(null);
    onCardsChange?.();
    setSectionToast(
      `${saveFilterModal.isDynamic ? 'Smart Deck' : 'Baralho'} "${newDeck.name}" salvo em Baralhos Personalizados!`
    );
    setTimeout(() => setSectionToast(null), 4000);
  };

  const handleDeleteDeck = (deckId: string, deckName: string) => {
    if (deckId === 'deck-padrao') {
      alert('O Baralho Padrão não pode ser excluído.');
      return;
    }
    if (
      confirm(
        `Deseja excluir o baralho "${deckName}"? Os cartões serão movidos para o Baralho Padrão.`
      )
    ) {
      flashcardsService.migrateUserCardsDeck(deckId, 'deck-padrao', user?.id);
      flashcardsService.deleteCustomDeck(deckId, user?.id);
      refreshData();
    }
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

  if (viewMode === 'browser') {
    return (
      <OriginalCardsBrowser
        cards={filteredCards}
        decks={decks}
        onBackToDecks={() => {
          refreshData();
          setViewMode('decks');
        }}
        onRefreshCards={refreshData}
      />
    );
  }

  return (
    <div className="space-y-4">

      {/* Tabela de Baralhos */}
      <div className="space-y-4">
        {/* Zona para mover sub-baralho de volta para a raiz principal durante o arraste */}
        {draggingPath && (
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragOverTarget('__ROOT__');
            }}
            onDragLeave={() => {
              if (dragOverTarget === '__ROOT__') setDragOverTarget(null);
            }}
            onDrop={(e) => {
              e.preventDefault();
              const source = e.dataTransfer.getData('text/plain') || draggingPath;
              setDraggingPath(null);
              setDragOverTarget(null);
              if (source) handleMoveDeck(source, null);
            }}
            className={`px-4 py-2.5 text-center text-xs font-bold border-b transition-colors ${dragOverTarget === '__ROOT__'
                ? 'bg-[var(--accent-subtle)] border-[var(--accent-border)] text-[var(--primary-color)]'
                : 'bg-zinc-50 dark:bg-zinc-900/70 border-zinc-200 dark:border-zinc-800 text-zinc-500 dark:text-zinc-400'
              }`}
          >
            Soltar aqui para mover para a raiz principal
          </div>
        )}

        {(() => {
          const q = searchQuery.trim().toLowerCase();
          const filteredNodes = visibleDeckNodes.filter(({ node }) => {
            if (q && !node.fullPath.toLowerCase().includes(q)) return false;
            if (onlyWithPending && node.counts.novo + node.counts.aprender + node.counts.revisar === 0) return false;
            return true;
          });
          const activeNodes =
            selectedPaths.size > 0
              ? visibleDeckNodes.filter(({ node }) => selectedPaths.has(node.fullPath))
              : filteredNodes;
          const globalCounts = activeNodes.reduce(
            (acc, { node }) => ({
              novo: acc.novo + node.counts.novo,
              aprender: acc.aprender + node.counts.aprender,
              revisar: acc.revisar + node.counts.revisar
            }),
            { novo: 0, aprender: 0, revisar: 0 }
          );
          const globalTotal = globalCounts.novo + globalCounts.aprender + globalCounts.revisar;
          const activeCards = Array.from(
            new Map(activeNodes.flatMap(({ node }) => node.aggregatedCards).map((c) => [c.id, c])).values()
          );

          return (
            <div className="space-y-4 mb-4">
              {/* Barra de Resumo + Play Global */}
              <div className="bg-white dark:bg-[#121215] border border-zinc-200/80 dark:border-zinc-800/80 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setIsCsvModalOpen(true)}
                    className="px-3 py-1.5 rounded-xl text-xs font-bold text-zinc-700 dark:text-zinc-300 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors cursor-pointer inline-flex items-center gap-1.5 shadow-2xs"
                    title="Importar flashcards em lote"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-500" />
                    <span>Importar Flashcards</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setViewMode('browser')}
                    className="px-3 py-1.5 rounded-xl text-xs font-bold text-zinc-700 dark:text-zinc-300 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors cursor-pointer inline-flex items-center gap-1.5 shadow-2xs"
                    title="Abrir gerenciador e painel de cartões feitos por você"
                  >
                    <Table className="w-3.5 h-3.5" />
                    <span>Painel ({userCards.length})</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsCreateDeckOpen(true)}
                    className="px-3 py-1.5 rounded-xl text-xs font-bold text-zinc-700 dark:text-zinc-300 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors cursor-pointer inline-flex items-center gap-1.5 shadow-2xs"
                  >
                    <FolderPlus className="w-3.5 h-3.5 text-[var(--primary-color)]" />
                    <span>Novo Baralho</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onOpenAddCardForDeck('deck-padrao')}
                    className="px-3 py-1.5 rounded-xl text-xs font-bold text-white transition-all cursor-pointer shadow-xs inline-flex items-center gap-1.5 hover:opacity-95 active:scale-98"
                    style={{ backgroundColor: accentConfig.primaryHex }}
                  >
                    <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                    <span>Novo Cartão</span>
                  </button>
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
                          selectedPaths.size > 0
                            ? `Baralhos Selecionados (${activeCards.length} cards)`
                            : `Cartões Originais (${activeCards.length} cards)`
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
                    placeholder="Buscar baralho autoral..."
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
                <button
                  type="button"
                  onClick={() => handleAddFilter({ id: 'status-new', type: 'status', value: 'new', label: 'Apenas Novos' })}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 transition-colors cursor-pointer"
                  title="Adicionar filtro rápido"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Adicionar Filtro</span>
                </button>
              </div>
            </div>
          );
        })()}

        {/* Cabeçalho */}
        <div className="bg-white dark:bg-[#121215] border border-zinc-200 dark:border-zinc-800/80 rounded-2xl shadow-xs overflow-visible">
        <div className="grid grid-cols-12 items-center px-3.5 sm:px-4 py-2.5 bg-zinc-50/90 dark:bg-zinc-900/80 border-b border-zinc-200 dark:border-zinc-800 text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 select-none">
          <div className="col-span-6 sm:col-span-9 truncate">Baralho Autoral</div>
          <div className="col-span-2 sm:col-span-1 text-right text-[var(--primary-color)]">Novo</div>
          <div className="col-span-2 sm:col-span-1 text-right text-rose-600 dark:text-rose-400">
            <span className="sm:hidden">Apr.</span>
            <span className="hidden sm:inline">Aprender</span>
          </div>
          <div className="col-span-2 sm:col-span-1 text-right text-emerald-600 dark:text-emerald-400">
            <span className="sm:hidden">Rev.</span>
            <span className="hidden sm:inline">Revisar</span>
          </div>
        </div>

        {/* Linhas Hierárquicas dos Baralhos (Suporte Pai::Filho estilo Anki) */}
        <div className="divide-y divide-zinc-100 dark:divide-zinc-800/60">
          {visibleDeckNodes
            .filter(({ node }) => {
              const q = searchQuery.trim().toLowerCase();
              if (q && !node.fullPath.toLowerCase().includes(q)) return false;
              if (onlyWithPending && node.counts.novo + node.counts.aprender + node.counts.revisar === 0) return false;
              return true;
            })
            .map(({ node, hasChildren, isExpanded }) => {
            const deck = node.deck;
            const deckCards = node.aggregatedCards;
            const counts = node.counts;
            const isDefault = deck?.id === 'deck-padrao';

            const isDraggingThis = draggingPath === node.fullPath;
            const isDropTarget = dragOverTarget === node.fullPath && !isDefault;

            return (
              <div
                key={node.fullPath}
                draggable={!isDefault}
                onDragStart={(e) => {
                  if (isDefault) return;
                  e.dataTransfer.effectAllowed = 'move';
                  e.dataTransfer.setData('text/plain', node.fullPath);
                  setDraggingPath(node.fullPath);
                }}
                onDragEnd={() => {
                  setDraggingPath(null);
                  setDragOverTarget(null);
                }}
                onDragOver={(e) => {
                  if (isDefault || !draggingPath || draggingPath === node.fullPath) return;
                  if (node.fullPath.startsWith(`${draggingPath}::`)) return;
                  e.preventDefault();
                  setDragOverTarget(node.fullPath);
                }}
                onDragLeave={() => {
                  if (dragOverTarget === node.fullPath) setDragOverTarget(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  const source = e.dataTransfer.getData('text/plain') || draggingPath;
                  setDraggingPath(null);
                  setDragOverTarget(null);
                  if (!isDefault && source && source !== node.fullPath) {
                    handleMoveDeck(source, node.fullPath);
                  }
                }}
                className={`relative grid grid-cols-12 items-center px-4 py-2 transition-colors select-none group ${isDropTarget
                    ? 'bg-[var(--accent-subtle)] ring-2 ring-inset ring-[var(--primary-color)]/30'
                    : 'hover:bg-zinc-50/80 dark:hover:bg-zinc-900/50'
                  } ${isDraggingThis ? 'opacity-50' : ''}`}
              >
                {/* Nome do Baralho com indentação hierárquica Pai::Filho (estilo básico Cartões do HR) */}
                <div
                  className="col-span-6 sm:col-span-9 flex items-center gap-2 min-w-0 pr-2"
                  style={{ paddingLeft: `${node.depth * 20}px` }}
                >
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedPaths((prev) => {
                        const next = new Set(prev);
                        if (next.has(node.fullPath)) next.delete(node.fullPath);
                        else next.add(node.fullPath);
                        return next;
                      });
                    }}
                    className="text-zinc-400 hover:text-[var(--primary-color)] transition-colors shrink-0 cursor-pointer"
                    title="Selecionar baralho"
                  >
                    {selectedPaths.has(node.fullPath) ? (
                      <CheckSquare className="w-4 h-4 text-[var(--primary-color)]" />
                    ) : (
                      <Square className="w-4 h-4" />
                    )}
                  </button>

                  {!isDefault ? (
                    <span
                      className="hidden sm:inline-flex text-zinc-300 dark:text-zinc-700 group-hover:text-zinc-500 dark:group-hover:text-zinc-400 cursor-grab active:cursor-grabbing shrink-0"
                      title="Arrastar para mover baralho"
                    >
                      <GripVertical className="w-3.5 h-3.5" />
                    </span>
                  ) : (
                    <span className="hidden sm:inline-flex w-3.5 shrink-0" />
                  )}

                  {hasChildren ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleDeckExpand(node.fullPath);
                      }}
                      className="p-1 rounded text-zinc-400 hover:text-zinc-700 dark:text-zinc-500 dark:hover:text-zinc-200 transition-colors cursor-pointer shrink-0"
                      title={isExpanded ? 'Recolher sub-baralhos' : 'Expandir sub-baralhos'}
                      aria-label={isExpanded ? 'Recolher sub-baralhos' : 'Expandir sub-baralhos'}
                    >
                      {isExpanded ? (
                        <ChevronDown className="w-4 h-4 text-zinc-500 dark:text-zinc-400" />
                      ) : (
                        <ChevronRight className="w-4 h-4 text-zinc-400 dark:text-zinc-500" />
                      )}
                    </button>
                  ) : (
                    <span className="w-5 text-center text-zinc-300 dark:text-zinc-700 font-mono text-[10px] shrink-0">
                      •
                    </span>
                  )}

                  <span
                    onClick={() => {
                      if (deckCards.length > 0) {
                        onStartStudy(deckCards, `${node.fullPath} (${deckCards.length} cards)`);
                      } else if (deck) {
                        onOpenAddCardForDeck(deck.id);
                      } else {
                        setCreateSubDeckParentPath(node.fullPath);
                        setIsCreateDeckOpen(true);
                      }
                    }}
                    className={`truncate cursor-pointer hover:underline touch-manipulation ${node.depth === 0
                        ? 'font-heading font-black text-xs sm:text-[13px] uppercase tracking-wide text-zinc-900 dark:text-zinc-100'
                        : node.depth === 1
                          ? 'font-heading font-bold text-xs uppercase tracking-tight text-zinc-800 dark:text-zinc-200'
                          : 'text-xs text-zinc-700 dark:text-zinc-300'
                      }`}
                    title={
                      deckCards.length > 0
                        ? `Clique para estudar ${deckCards.length} cards de ${node.label}`
                        : deck
                          ? `Clique para adicionar cartão em ${node.label}`
                          : node.label
                    }
                  >
                    {node.label}
                  </span>
                </div>

                {/* Colunas Anki (agregadas quando há sub-baralhos) */}
                <div className="col-span-2 sm:col-span-1 text-right text-xs">
                  {renderCountNumber(counts.novo, 'novo')}
                </div>
                <div className="col-span-2 sm:col-span-1 text-right text-xs">
                  {renderCountNumber(counts.aprender, 'aprender')}
                </div>
                <div className="col-span-2 sm:col-span-1 text-right text-xs">
                  {renderCountNumber(counts.revisar, 'revisar')}
                </div>

                {/* Ações Desktop flutuantes fora do card na margem direita (ponte contínua com pl-2) e Mobile */}
                <div className="col-span-12 sm:col-span-auto flex items-center justify-end sm:justify-center gap-1 pt-2.5 mt-2 sm:pt-0 sm:mt-0 border-t border-zinc-100 dark:border-zinc-800/60 sm:border-0 sm:absolute sm:left-full sm:pl-2 sm:top-1/2 sm:-translate-y-1/2 sm:z-20 sm:opacity-0 sm:pointer-events-none sm:group-hover:opacity-100 sm:group-hover:pointer-events-auto sm:focus-within:opacity-100 sm:focus-within:pointer-events-auto transition-opacity duration-150">
                  <div className="flex items-center gap-1 sm:bg-white/95 sm:dark:bg-[#121215]/95 sm:backdrop-blur-xs sm:px-1.5 sm:py-0.5 sm:rounded-lg sm:shadow-xs sm:border sm:border-zinc-200/80 sm:dark:border-zinc-800">
                  {deckCards.length > 0 ? (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          onStartStudy(
                            deckCards,
                            `${node.fullPath} (${deckCards.length} cards)`
                          )
                        }
                        className="sm:hidden inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[34px] rounded-lg text-[11px] font-bold bg-emerald-600 text-white transition-colors cursor-pointer touch-manipulation"
                        title="Estudar este baralho"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>Estudar</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingDeckNode({ title: node.fullPath, cards: deckCards })}
                        className="p-1 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-700 transition-colors cursor-pointer touch-manipulation"
                        title="Editar baralho / cartões"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      {onOpenCustomStudy && (
                        <button
                          type="button"
                          onClick={() =>
                            onOpenCustomStudy(
                              deckCards,
                              `Estudo Personalizado: ${node.fullPath}`
                            )
                          }
                          className="inline-flex items-center gap-1 px-2 py-1.5 sm:p-1 min-h-[34px] sm:min-h-0 rounded-lg text-[11px] font-bold text-zinc-400 hover:text-white hover:bg-[var(--primary-hover)] transition-colors cursor-pointer touch-manipulation"
                          title="Estudo Personalizado (Sem alterar FSRS)"
                        >
                          <SlidersHorizontal className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </>
                  ) : deck ? (
                    <button
                      type="button"
                      onClick={() => onOpenAddCardForDeck(deck.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 sm:p-1 min-h-[34px] sm:min-h-0 rounded-lg text-[11px] font-semibold bg-zinc-100 dark:bg-zinc-800/80 sm:bg-transparent text-zinc-600 dark:text-zinc-300 sm:text-zinc-400 hover:text-[var(--primary-color)] transition-colors cursor-pointer touch-manipulation"
                      title="Adicionar cartão neste baralho"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span className="sm:hidden">Adicionar</span>
                    </button>
                  ) : null}

                  {!isDefault && (
                    <button
                      type="button"
                      onClick={() => {
                        setCreateSubDeckParentPath(node.fullPath);
                        setIsCreateDeckOpen(true);
                      }}
                      className="inline-flex items-center justify-center p-2 sm:p-1 min-w-[34px] min-h-[34px] sm:min-w-0 sm:min-h-0 rounded-lg text-zinc-400 hover:text-[var(--primary-color)] transition-colors cursor-pointer touch-manipulation"
                      title={`Criar sub-baralho dentro de ${node.label}`}
                    >
                      <FolderPlus className="w-3.5 h-3.5" />
                    </button>
                  )}

                  {deck && !isDefault && (
                    <button
                      type="button"
                      onClick={() => handleDeleteDeck(deck.id, deck.name)}
                      className="inline-flex items-center justify-center p-2 sm:p-1 min-w-[34px] min-h-[34px] sm:min-w-0 sm:min-h-0 rounded-lg text-zinc-400 hover:text-rose-500 transition-colors cursor-pointer touch-manipulation"
                      title="Excluir baralho"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
        </div>
      </div>

      {/* Drawer Central de Edição do Baralho */}
      <DeckEditDrawer
        isOpen={Boolean(editingDeckNode)}
        title={editingDeckNode?.title ?? ''}
        cards={editingDeckNode?.cards ?? []}
        onClose={() => setEditingDeckNode(null)}
        onStartStudy={onStartStudy}
      />

      {/* Modal para criar novo baralho / sub-baralho */}
      <CreateDeckModal
        isOpen={isCreateDeckOpen}
        initialParentPath={createSubDeckParentPath}
        existingDecks={decks}
        onClose={() => {
          setIsCreateDeckOpen(false);
          setCreateSubDeckParentPath(null);
        }}
        onDeckCreated={refreshData}
      />

      {/* Modal para importar flashcards */}
      <CsvFlashcardImportModal
        isOpen={isCsvModalOpen}
        onClose={() => setIsCsvModalOpen(false)}
        onImportSuccess={(count) => {
          refreshData();
          setSectionToast(`${count} flashcards importados em Cartões Originais!`);
          setTimeout(() => setSectionToast(null), 4000);
        }}
      />

      {/* Modal para salvar filtros atuais como Smart Deck / Baralho Personalizado */}
      {saveFilterModal && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setSaveFilterModal(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white dark:bg-[#121215] border border-zinc-200 dark:border-zinc-800 p-5 sm:p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-2 border-b border-zinc-100 dark:border-zinc-800">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-[var(--primary-color)]" />
                <h3 className="font-heading font-black text-sm sm:text-base text-zinc-900 dark:text-zinc-100">
                  Salvar Filtro como Baralho
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSaveFilterModal(null)}
                className="p-1 text-zinc-400 hover:text-zinc-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmSaveFilterDeck} className="space-y-3.5 text-xs">
              <div>
                <label className="font-bold text-zinc-700 dark:text-zinc-300 block mb-1">
                  Nome do Baralho *
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={saveFilterModal.name}
                  onChange={(e) =>
                    setSaveFilterModal((prev) =>
                      prev ? { ...prev, name: e.target.value } : null
                    )
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-zinc-400"
                />
              </div>

              <label className="flex items-start gap-2.5 p-3 rounded-xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={saveFilterModal.isDynamic}
                  onChange={(e) =>
                    setSaveFilterModal((prev) =>
                      prev ? { ...prev, isDynamic: e.target.checked } : null
                    )
                  }
                  className="mt-0.5 rounded text-[var(--primary-color)]"
                />
                <div className="min-w-0">
                  <span className="font-bold text-zinc-900 dark:text-zinc-100 block">
                    Baralho Dinâmico (Smart Deck)
                  </span>
                  <span className="text-[11px] text-zinc-500 block">
                    Novos cartões criados futuramente que atendam aos {activeFilters.length} filtro(s) entrarão automaticamente.
                  </span>
                </div>
              </label>

              <div className="flex justify-end gap-2 pt-2 border-t border-zinc-100 dark:border-zinc-800">
                <button
                  type="button"
                  onClick={() => setSaveFilterModal(null)}
                  className="px-3.5 py-2 rounded-xl font-bold text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl font-bold text-white shadow-xs cursor-pointer"
                  style={{ backgroundColor: accentConfig.primaryHex }}
                >
                  Criar Smart Deck
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {sectionToast && (
        <div className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] md:bottom-6 right-4 sm:right-6 z-50 flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-zinc-950 text-white dark:bg-zinc-100 dark:text-zinc-950 shadow-2xl text-xs font-bold animate-in fade-in slide-in-from-bottom-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 dark:text-emerald-600 shrink-0" />
          <span>{sectionToast}</span>
        </div>
      )}
    </div>
  );
};
