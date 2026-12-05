'use client';

import React, { useState, useMemo } from 'react';
import { X, Search, Play } from 'lucide-react';
import { FlashcardItem } from '@/types/flashcards';
import { useTheme } from '@/context/ThemeContext';

interface DeckEditDrawerProps {
  isOpen: boolean;
  title: string;
  cards: FlashcardItem[];
  onClose: () => void;
  onStartStudy?: (cards: FlashcardItem[], title: string) => void;
}

export const DeckEditDrawer: React.FC<DeckEditDrawerProps> = ({
  isOpen,
  title,
  cards,
  onClose,
  onStartStudy
}) => {
  const { accentConfig } = useTheme();
  const [query, setQuery] = useState('');

  const filteredCards = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return cards;
    return cards.filter(
      (c) =>
        (c.front || '').toLowerCase().includes(q) ||
        (c.theme || '').toLowerCase().includes(q)
    );
  }, [cards, query]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-[#121215] border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-2xl w-full max-w-lg max-h-[80vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h3 className="font-heading font-black text-base text-zinc-900 dark:text-zinc-100 truncate">
              Editar Baralho: {title}
            </h3>
            <p className="text-xs text-zinc-500">
              {cards.length} {cards.length === 1 ? 'cartão alocado' : 'cartões alocados'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-4 pt-3">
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
        </div>

        <div className="p-4 overflow-y-auto space-y-2 flex-1">
          {filteredCards.slice(0, 50).map((card) => (
            <div
              key={card.id}
              className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-900/60 border border-zinc-200/70 dark:border-zinc-800/70 text-xs flex items-center justify-between gap-3"
            >
              <span className="truncate font-medium text-zinc-800 dark:text-zinc-200">
                {card.front || card.id}
              </span>
              <span className="text-[10px] font-sans tabular-nums text-zinc-400 shrink-0">
                {card.theme || 'Geral'}
              </span>
            </div>
          ))}
          {filteredCards.length === 0 && (
            <p className="text-xs text-center text-zinc-400 py-6">
              Nenhum cartão encontrado.
            </p>
          )}
          {filteredCards.length > 50 && (
            <p className="text-[11px] text-center text-zinc-400 pt-1">
              Mostrando os primeiros 50 de {filteredCards.length} cartões.
            </p>
          )}
        </div>

        <div className="px-5 py-3 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2">
          {onStartStudy && cards.length > 0 ? (
            <button
              type="button"
              onClick={() => {
                onStartStudy(cards, `${title} (${cards.length} cards)`);
                onClose();
              }}
              className="px-3.5 py-1.5 rounded-xl text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer hover:opacity-95"
              style={{ backgroundColor: accentConfig.primaryHex }}
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Estudar Baralho</span>
            </button>
          ) : (
            <span />
          )}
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
