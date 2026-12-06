'use client';

import React from 'react';
import {
  Copy,
  Play,
  Shuffle,
  Star,
  AlertOctagon
} from 'lucide-react';
import { useTheme } from '@/context/ThemeContext';
import { PageHeader } from '@/components/ui';

interface AnkiCompactHeaderProps {
  totalCards: number;
  newCardsCount: number;
  learningCardsCount: number;
  dueTodayCount: number;
  essentialCardsCount: number;
  filterEssentialOnly: boolean;
  onToggleFilterEssentialOnly: () => void;
  errorCardsCount?: number;
  filterErrorsOnly?: boolean;
  onToggleFilterErrorsOnly?: () => void;
  isShuffleEnabled: boolean;
  onToggleShuffle: () => void;
  onOpenAddCard?: () => void;
  lastSessionTitle?: string | null;
  onContinueLastSession?: () => void;
  showEssentialFilter?: boolean;
}

export const AnkiCompactHeader: React.FC<AnkiCompactHeaderProps> = ({
  totalCards,
  newCardsCount,
  learningCardsCount,
  dueTodayCount,
  essentialCardsCount,
  filterEssentialOnly,
  onToggleFilterEssentialOnly,
  errorCardsCount = 0,
  filterErrorsOnly = false,
  onToggleFilterErrorsOnly,
  isShuffleEnabled,
  onToggleShuffle,
  onOpenAddCard: _onOpenAddCard,
  lastSessionTitle,
  onContinueLastSession,
  showEssentialFilter = true
}) => {
  const { accentConfig } = useTheme();

  return (
    <div className="space-y-4">
      <PageHeader
        title="Flashcards"
        icon={<Copy className="w-5 h-5" />}
        actions={
          <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap justify-end">
            {/* Botão Toggle Erros (Ao lado esquerdo de Essenciais) */}
            {onToggleFilterErrorsOnly && (
              <button
                type="button"
                onClick={onToggleFilterErrorsOnly}
                title={
                  filterErrorsOnly
                    ? 'Filtro ativado: mostrando apenas cards vinculados aos seus erros'
                    : 'Clique para filtrar flashcards vinculados aos seus erros'
                }
                className={`h-8 px-2.5 rounded-xl text-xs font-bold transition-all border flex items-center gap-1 cursor-pointer shadow-2xs active:scale-[0.98] shrink-0 ${
                  filterErrorsOnly
                    ? 'bg-rose-500/20 border-rose-500/50 text-rose-700 dark:text-rose-300 ring-2 ring-rose-500/20'
                    : 'bg-zinc-50 dark:bg-zinc-900/60 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:border-zinc-300 dark:hover:border-zinc-700'
                }`}
              >
                <AlertOctagon
                  className={`w-3.5 h-3.5 ${
                    filterErrorsOnly ? 'fill-rose-500 text-rose-500' : 'text-zinc-400'
                  }`}
                />
                <span className="hidden md:inline">Erros</span>
                <span className="font-mono text-[10px] px-1 py-0.2 rounded bg-rose-500/20 text-rose-900 dark:text-rose-200">
                  {errorCardsCount}
                </span>
              </button>
            )}

            {/* Botão Toggle Só Essenciais (apenas Cartões Oficiais) */}
            {showEssentialFilter && (
              <button
                type="button"
                onClick={onToggleFilterEssentialOnly}
                title={
                  filterEssentialOnly
                    ? 'Filtro ativado: mostrando apenas cards essenciais de alta incidência'
                    : 'Clique para filtrar apenas os cards essenciais de prova'
                }
                className={`h-8 px-2.5 rounded-xl text-xs font-bold transition-all border flex items-center gap-1 cursor-pointer shadow-2xs active:scale-[0.98] shrink-0 ${
                  filterEssentialOnly
                    ? 'bg-amber-500/20 border-amber-500/50 text-amber-700 dark:text-amber-300 ring-2 ring-amber-500/20'
                    : 'bg-zinc-50 dark:bg-zinc-900/60 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:border-zinc-300 dark:hover:border-zinc-700'
                }`}
              >
                <Star
                  className={`w-3.5 h-3.5 ${
                    filterEssentialOnly ? 'fill-amber-500 text-amber-500' : 'text-zinc-400'
                  }`}
                />
                <span className="hidden md:inline">Essenciais</span>
                <span className="font-sans tabular-nums text-[10px] px-1 py-0.2 rounded bg-amber-500/20 text-amber-900 dark:text-amber-200">
                  {essentialCardsCount}
                </span>
              </button>
            )}

            {/* Botão Toggle Embaralhar */}
            <button
              type="button"
              onClick={onToggleShuffle}
              title={
                isShuffleEnabled
                  ? 'Embaralhar flashcards ativado (Clique para ordem fixa)'
                  : 'Ordem fixa (Clique para embaralhar)'
              }
              className={`h-8 px-2.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1 cursor-pointer border shadow-2xs active:scale-[0.98] shrink-0 ${
                isShuffleEnabled
                  ? 'bg-[var(--primary-color)] text-[var(--primary-contrast,#ffffff)] border-[var(--primary-color)]'
                  : 'bg-zinc-50 dark:bg-zinc-900/60 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800'
              }`}
            >
              <Shuffle className="w-3.5 h-3.5" />
              <span className="hidden lg:inline">{isShuffleEnabled ? 'Embaralhar: ON' : 'Embaralhar: OFF'}</span>
            </button>
          </div>
        }
      />

      {/* Linha de Continuação (apenas quando houver última sessão) */}
      {onContinueLastSession && lastSessionTitle && (
        <div className="bg-white dark:bg-[#121215] border border-zinc-200 dark:border-zinc-800/80 px-4 py-2.5 sm:px-5 sm:py-3 rounded-2xl shadow-xs flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0 text-xs text-zinc-600 dark:text-zinc-400">
            <span className="font-semibold text-zinc-500 shrink-0">Última sessão:</span>
            <span className="font-bold text-zinc-900 dark:text-zinc-100 truncate">
              {lastSessionTitle}
            </span>
          </div>
          <button
            type="button"
            onClick={onContinueLastSession}
            className="h-8 px-3 rounded-xl text-xs font-bold text-white shadow-2xs hover:opacity-95 active:scale-[0.98] transition-all inline-flex items-center gap-1.5 cursor-pointer shrink-0"
            style={{ backgroundColor: accentConfig.primaryHex }}
          >
            <Play className="w-3 h-3 fill-current" />
            <span>Continuar</span>
          </button>
        </div>
      )}
    </div>
  );
};

