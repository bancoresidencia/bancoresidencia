'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Play,
  Pause,
  Check,
  X,
  Search,
  BookOpen,
  ChevronDown
} from 'lucide-react';
import { useStudyTimer } from '@/context/StudyTimerContext';
import {
  searchTaxonomy,
  TaxonomyItem,
  CORE_SPECIALTIES
} from '@/services/taxonomySearchService';
import { StudyTimerSaveModal } from '@/components/StudyTimerSaveModal';

export const HeaderStudyTimer: React.FC = () => {
  const {
    status,
    formattedTime,
    selectedTaxonomy,
    setSelectedTaxonomy,
    startTimer,
    pauseTimer,
    resumeTimer,
    cancelTimer,
    openSaveModal,
    sessionQuestionsCount
  } = useStudyTimer();

  // Estado do dropdown de busca de taxonomia
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<TaxonomyItem[]>([]);
  const [isLoadingTaxonomy, setIsLoadingTaxonomy] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Fecha dropdown ao clicar fora
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Carrega sugestões de busca
  const loadSuggestions = useCallback(async (q: string) => {
    setIsLoadingTaxonomy(true);
    try {
      const results = await searchTaxonomy(q, 15);
      setSearchResults(results);
    } finally {
      setIsLoadingTaxonomy(false);
    }
  }, []);

  // Foco no input ao abrir dropdown
  useEffect(() => {
    if (isDropdownOpen) {
      setTimeout(() => inputRef.current?.focus(), 50);
      loadSuggestions('');
    }
  }, [isDropdownOpen, loadSuggestions]);

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setSearchQuery(val);
    loadSuggestions(val);
  };

  const handleSelectTaxonomyItem = (item: TaxonomyItem) => {
    setSelectedTaxonomy({
      especialidade: item.especialidade,
      tema: item.tema,
      foco: item.foco,
      subfoco: item.subfoco,
      rawLabel: item.breadcrumb
    });
    setIsDropdownOpen(false);
    setSearchQuery('');
  };

  const currentTopicDisplay =
    selectedTaxonomy.subfoco ||
    selectedTaxonomy.foco ||
    selectedTaxonomy.tema ||
    selectedTaxonomy.especialidade ||
    '';

  return (
    <>
      <div ref={containerRef} className="relative flex items-center shrink-0 min-w-0 max-w-full">
        {/* ── ESTADO 1: INATIVO (SELEÇÃO + BOTÃO INICIAR) ── */}
        {status === 'idle' && (
          <div className="flex items-center gap-1 sm:gap-1.5 bg-zinc-100/80 dark:bg-zinc-900/90 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-0.5 sm:px-1.5 sm:h-9 shadow-2xs touch-manipulation">
            {/* Seletor com Busca por Digitação */}
            <button
              type="button"
              onClick={() => setIsDropdownOpen(!isDropdownOpen)}
              className="px-1.5 sm:px-2 h-7 text-xs font-semibold rounded-xl text-zinc-700 dark:text-zinc-300 hover:bg-white dark:hover:bg-zinc-800 transition-colors flex items-center gap-1 sm:gap-1.5 max-w-[84px] sm:max-w-[200px] truncate cursor-pointer touch-manipulation"
              title={currentTopicDisplay ? `Matéria selecionada: ${selectedTaxonomy.rawLabel || currentTopicDisplay}` : 'Escolha o assunto'}
            >
              <BookOpen className="w-3.5 h-3.5 text-[var(--primary-color)] shrink-0" />
              <span className={`truncate ${currentTopicDisplay ? 'inline' : 'hidden sm:inline'}`}>
                {currentTopicDisplay || 'Assunto'}
              </span>
              <ChevronDown className="w-3 h-3 text-zinc-400 shrink-0" />
            </button>

            {/* Display Estático Discreto "00:00:00" na Fonte Inter */}
            <span className="hidden md:inline-block font-[var(--font-inter)] text-[11px] font-medium tabular-nums tracking-tight text-zinc-400 dark:text-zinc-500 px-1">
              00:00:00
            </span>

            {/* Botão Iniciar (Apenas ícone Play em um círculo) */}
            <button
              type="button"
              onClick={() => startTimer()}
              className="w-7 h-7 rounded-full bg-emerald-700 hover:bg-emerald-600 text-white flex items-center justify-center transition-all shadow-xs cursor-pointer active:scale-95 touch-manipulation shrink-0"
              title="Iniciar contagem de estudo"
              aria-label="Iniciar contagem de estudo"
            >
              <Play className="w-3.5 h-3.5 fill-current translate-x-[0.5px]" />
            </button>
          </div>
        )}

        {/* ── ESTADO 2: EM EXECUÇÃO (RODANDO AO VIVO) ── */}
        {status === 'running' && (
          <div className="flex items-center gap-0.5 sm:gap-2 bg-emerald-500/10 border border-emerald-500/30 rounded-2xl p-0.5 sm:p-1 pr-0.5 sm:pr-1.5 shadow-2xs animate-in fade-in duration-150 max-w-full min-w-0">
            {/* Ponto Pulsante & Display hh:mm:ss */}
            <div className="flex items-center gap-1 sm:gap-1.5 px-1 sm:px-2 py-1 shrink-0">
              <span className="relative hidden sm:flex h-2 w-2 shrink-0">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
              </span>
              <span className="font-[var(--font-inter)] text-[10px] sm:text-sm font-black tabular-nums tracking-tight text-emerald-700 dark:text-emerald-300">
                {formattedTime}
              </span>
            </div>

            {/* Contador de Questões da Sessão (Resolução ao vivo) */}
            {sessionQuestionsCount > 0 && (
              <span
                className="hidden md:inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 tabular-nums shrink-0"
                title={`${sessionQuestionsCount} questão(ões) respondida(s) nesta sessão`}
              >
                {sessionQuestionsCount}q
              </span>
            )}

            {/* Tema Ativo (Abreviado com Tooltip) */}
            <span
              className="hidden sm:inline-block max-w-[110px] lg:max-w-[160px] truncate text-[11px] font-bold text-zinc-700 dark:text-zinc-200 bg-white/70 dark:bg-zinc-800/80 px-2 py-0.5 rounded-lg border border-zinc-200/60 dark:border-zinc-700/60"
              title={selectedTaxonomy.rawLabel || currentTopicDisplay || 'Estudo em andamento'}
            >
              {currentTopicDisplay || 'Estudo'}
            </span>

            {/* Botão Pausar */}
            <button
              type="button"
              onClick={pauseTimer}
              className="min-h-[30px] min-w-[30px] sm:min-h-[32px] sm:min-w-[32px] px-1.5 sm:px-2.5 py-1 rounded-xl bg-[var(--primary-color)] hover:bg-[var(--primary-hover)] text-[var(--primary-contrast)] text-xs font-bold flex items-center justify-center gap-1 transition-all cursor-pointer shadow-xs active:scale-95 touch-manipulation shrink-0"
              title="Pausar cronômetro"
              aria-label="Pausar cronômetro"
            >
              <Pause className="w-3.5 h-3.5 fill-current" />
              <span className="hidden sm:inline">Pausar</span>
            </button>
          </div>
        )}

        {/* ── ESTADO 3: PAUSADO (TRÍADE: CONTINUAR, SALVAR, CANCELAR) ── */}
        {status === 'paused' && (
          <div className="flex items-center gap-1 sm:gap-1.5 bg-amber-500/10 border border-amber-500/30 rounded-2xl p-1 shadow-2xs animate-in fade-in duration-150 max-w-full min-w-0">
            {/* Display Congelado com Ícone Pause */}
            <div className="flex items-center gap-1 px-1.5 sm:px-2 py-1 shrink-0">
              <Pause className="w-3 h-3 text-amber-600 dark:text-amber-400 shrink-0" aria-hidden="true" />
              <span className="font-[var(--font-inter)] text-[11px] sm:text-sm font-black tabular-nums tracking-tight text-amber-700 dark:text-amber-300">
                {formattedTime}
              </span>
            </div>

            {/* Tríade de Botões: Continuar, Salvar, Cancelar */}
            <div className="flex items-center gap-1 shrink-0">
              {/* Continuar */}
              <button
                type="button"
                onClick={resumeTimer}
                className="min-h-[32px] min-w-[32px] p-1.5 rounded-xl bg-[var(--primary-color)] hover:bg-[var(--primary-hover)] text-[var(--primary-contrast)] text-xs font-bold flex items-center justify-center transition-all cursor-pointer shadow-xs touch-manipulation"
                title="Continuar estudo de onde parou"
                aria-label="Continuar cronômetro"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
              </button>

              {/* Salvar (Abre modal de fechamento) */}
              <button
                type="button"
                onClick={openSaveModal}
                className="min-h-[32px] min-w-[32px] px-1.5 sm:px-2 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center justify-center gap-1 transition-all cursor-pointer shadow-xs touch-manipulation"
                title="Salvar atividade na Agenda"
                aria-label="Salvar sessão"
              >
                <Check className="w-3.5 h-3.5 stroke-[3]" />
                <span className="hidden sm:inline">Salvar</span>
              </button>

              {/* Cancelar (Descarta e zera) */}
              <button
                type="button"
                onClick={cancelTimer}
                className="min-h-[32px] min-w-[32px] p-1.5 rounded-xl bg-zinc-200 dark:bg-zinc-800 hover:bg-rose-500/20 hover:text-rose-600 text-zinc-600 dark:text-zinc-400 text-xs font-bold flex items-center justify-center transition-all cursor-pointer touch-manipulation"
                title="Descartar cronometragem e voltar a zero"
                aria-label="Descartar cronometragem"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* ── DROPDOWN POPUP: CAIXA DE SELEÇÃO E BUSCA DE TAXONOMIA (RESPONSIVO SEM OVERFLOW NO MOBILE) ── */}
        {isDropdownOpen && (
          <>
            <div
              className="fixed inset-0 z-40 bg-black/35 backdrop-blur-2xs sm:hidden"
              onClick={() => setIsDropdownOpen(false)}
            />
            <div className="fixed inset-x-3 top-[calc(4.25rem+env(safe-area-inset-top,0px))] sm:absolute sm:inset-x-auto sm:left-0 sm:top-full sm:mt-2 w-auto sm:w-96 max-h-[78dvh] flex flex-col bg-white dark:bg-[#121215] border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-2xl p-3 z-50 animate-in fade-in zoom-in-95 duration-150">
              {/* Input de Busca com Digitação (text-base no mobile previne auto-zoom no iOS Safari) */}
              <div className="relative mb-2.5 flex items-center gap-2">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
                  <input
                    ref={inputRef}
                    type="text"
                    value={searchQuery}
                    onChange={handleSearchChange}
                    placeholder="Matéria, tema, foco ou subfoco..."
                    className="w-full text-base sm:text-xs pl-9 pr-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 focus:outline-hidden focus:border-[var(--primary-color)] text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setIsDropdownOpen(false)}
                  className="sm:hidden p-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400 cursor-pointer"
                  aria-label="Fechar seletor de matéria"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Especialidades Principais (Atalhos de 1 Clique) */}
              {!searchQuery && (
                <div className="mb-3 space-y-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 dark:text-zinc-500 block px-1">
                    Grandes Áreas
                  </span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {CORE_SPECIALTIES.map((esp) => (
                      <button
                        key={esp.name}
                        type="button"
                        onClick={() =>
                          handleSelectTaxonomyItem({
                            id: esp.name,
                            especialidade: esp.name,
                            label: esp.name,
                            breadcrumb: esp.name,
                            level: 'especialidade'
                          })
                        }
                        className="px-2 py-1.5 rounded-lg text-left text-xs font-bold transition-colors bg-zinc-50 dark:bg-zinc-900 hover:bg-[var(--accent-subtle)] text-zinc-700 dark:text-zinc-200 flex items-center gap-2 cursor-pointer border border-zinc-200/70 dark:border-zinc-800/60 truncate"
                      >
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: esp.color }}
                        />
                        <span className="truncate">{esp.name}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Resultados Pesquisados */}
              <div className="space-y-1 max-h-56 overflow-y-auto">
                <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 dark:text-zinc-500 block px-1">
                  {searchQuery ? 'Resultados Encontrados' : 'Sugestões de Temas'}
                </span>

                {isLoadingTaxonomy ? (
                  <div className="p-4 text-center text-xs text-zinc-400">
                    Pesquisando na taxonomia clínica...
                  </div>
                ) : searchResults.length === 0 ? (
                  <div className="p-4 text-center text-xs text-zinc-400">
                    Nenhum tema encontrado para &quot;{searchQuery}&quot;.
                  </div>
                ) : (
                  searchResults.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelectTaxonomyItem(item)}
                      className="w-full text-left p-2 rounded-xl hover:bg-[var(--accent-subtle)] transition-colors cursor-pointer group"
                    >
                      <div className="text-xs font-bold text-zinc-900 dark:text-zinc-100 group-hover:text-[var(--primary-color)] truncate">
                        {item.label}
                      </div>
                      <div className="text-[10px] text-zinc-400 dark:text-zinc-500 truncate mt-0.5">
                        {item.breadcrumb}
                      </div>
                    </button>
                  ))
                )}
              </div>
            </div>
          </>
        )}
      </div>

      {/* Modal de Finalização / Fechamento da Sessão */}
      <StudyTimerSaveModal />
    </>
  );
};
