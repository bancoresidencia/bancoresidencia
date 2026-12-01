'use client';

import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Search,
  X,
  Stethoscope,
  Building2,
  FileCheck2,
  Folder,
  ArrowRight,
  HelpCircle,
  Clock,
  Layers,
  ChevronRight
} from 'lucide-react';
import { useTheme } from '@/context/ThemeContext';
import { ActiveTab, QuestionList, Question } from '@/types';
import { searchQuestionsDirect } from '@/services/questionService';

interface SearchSpecialtyNode {
  especialidade: string;
  temas: { tema: string }[];
}

interface GlobalSearchBarProps {
  onNavigate: (tab: ActiveTab) => void;
  onSearchQuestions: (searchTerm: string) => void;
  onSelectSpecialty: (specialty: string, tema?: string) => void;
  onSelectInstitution: (institution: string) => void;
  onSelectList?: (listId: string) => void;
  onSelectQuestion?: (questionId: string) => void;
  lists?: QuestionList[];
  placeholder?: string;
}

export const GlobalSearchBar: React.FC<GlobalSearchBarProps> = ({
  onNavigate,
  onSearchQuestions,
  onSelectSpecialty,
  onSelectInstitution,
  onSelectList,
  onSelectQuestion,
  lists = [],
  placeholder = 'Buscar questões, temas, bancas...'
}) => {
  const { accentConfig, mode } = useTheme();
  const [query, setQuery] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [matchingQuestions, setMatchingQuestions] = useState<Question[]>([]);
  const [catalogData, setCatalogData] = useState<{
    hierarchy: SearchSpecialtyNode[];
    institutions: string[];
  }>({ hierarchy: [], institutions: [] });
  const catalogLoadedRef = useRef(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Carregamento sob demanda do catálogo de busca somente quando o aluno abre a barra
  useEffect(() => {
    if (!isOpen || catalogLoadedRef.current) return;
    catalogLoadedRef.current = true;
    let cancelled = false;
    void import('@/data/mockQuestions').then((mod) => {
      if (!cancelled) {
        setCatalogData({
          hierarchy: mod.clinicalHierarchy,
          institutions: mod.instituicoesSiglas
        });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  // Busca assíncrona de questões reais no Supabase com debounce
  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed || trimmed.length < 2) {
      setMatchingQuestions([]);
      return;
    }
    let isCancelled = false;
    const timer = setTimeout(async () => {
      try {
        const res = await searchQuestionsDirect(trimmed, 5);
        if (!isCancelled) {
          setMatchingQuestions(res);
        }
      } catch {
        // ignore
      }
    }, 250);
    return () => {
      isCancelled = true;
      clearTimeout(timer);
    };
  }, [query]);

  // Tecla de atalho Ctrl+K / Cmd+K para focar na pesquisa
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        inputRef.current?.focus();
        setIsOpen(true);
      } else if (e.key === 'Escape') {
        setIsOpen(false);
        inputRef.current?.blur();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Fechar ao clicar fora
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Normalização para busca sem acentos
  const normalize = (text: string) =>
    text
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');

  // Resultados calculados
  const searchResults = useMemo(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      return {
        questions: [],
        specialties: [],
        institutions: [],
        simulados: [],
        lists: [],
        total: 0
      };
    }

    const qNorm = normalize(trimmed);

    // 1. Questões correspondentes (até 4) carregadas do Supabase
    // 2. Especialidades e Temas correspondentes (até 4)
    const matchingSpecialties: { specialty: string; tema?: string; type: 'esp' | 'tema' }[] = [];
    for (const esp of catalogData.hierarchy) {
      if (normalize(esp.especialidade).includes(qNorm)) {
        if (!matchingSpecialties.some((m) => m.specialty === esp.especialidade && !m.tema)) {
          matchingSpecialties.push({ specialty: esp.especialidade, type: 'esp' });
        }
      }
      for (const t of esp.temas) {
        if (normalize(t.tema).includes(qNorm)) {
          if (!matchingSpecialties.some((m) => m.specialty === esp.especialidade && m.tema === t.tema)) {
            matchingSpecialties.push({ specialty: esp.especialidade, tema: t.tema, type: 'tema' });
          }
        }
      }
      if (matchingSpecialties.length >= 4) break;
    }

    // 3. Bancas e Instituições correspondentes (até 4)
    const matchingInstitutions = catalogData.institutions
      .filter((inst) => normalize(inst).includes(qNorm))
      .slice(0, 4);

    // 4. Simulados Oficiais
    const officialExams = [
      { id: 'ex-1', title: 'Simulado Nacional ENARE 2024 / 2025', banca: 'FGV Concursos' },
      { id: 'ex-2', title: 'Simulado Específico USP-SP 2024', banca: 'FUVEST Residência' },
      { id: 'ex-3', title: 'Simulado Express: Cirurgia e Clínica Médica', banca: 'Bancas Mistas' },
      { id: 'ex-4', title: 'Simulado SUS-SP / UNIFESP', banca: 'Fundação VUNESP' }
    ];
    const matchingSimulados = officialExams.filter(
      (ex) => normalize(ex.title).includes(qNorm) || normalize(ex.banca).includes(qNorm)
    );

    // 5. Cadernos e Listas do Aluno
    const matchingLists = lists
      .filter((l) => normalize(l.title).includes(qNorm))
      .slice(0, 3);

    const total =
      matchingQuestions.length +
      matchingSpecialties.length +
      matchingInstitutions.length +
      matchingSimulados.length +
      matchingLists.length;

    return {
      questions: matchingQuestions.slice(0, 4),
      specialties: matchingSpecialties.slice(0, 4),
      institutions: matchingInstitutions,
      simulados: matchingSimulados,
      lists: matchingLists,
      total
    };
  }, [query, lists, matchingQuestions, catalogData]);

  const handleExecuteGeneralSearch = (customQuery?: string) => {
    const finalQuery = customQuery !== undefined ? customQuery : query;
    if (!finalQuery.trim()) return;
    onSearchQuestions(finalQuery.trim());
    onNavigate('banco');
    setIsOpen(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleExecuteGeneralSearch();
    }
  };

  // Sugestões populares para quando o campo estiver vazio
  const quickSuggestions = [
    { label: 'ENARE', type: 'inst', action: () => { onSelectInstitution('ENARE'); onNavigate('banco'); setIsOpen(false); } },
    { label: 'USP-SP', type: 'inst', action: () => { onSelectInstitution('USP-SP'); onNavigate('banco'); setIsOpen(false); } },
    { label: 'Ginecologia', type: 'esp', action: () => { onSelectSpecialty('Ginecologia e Obstetrícia'); onNavigate('banco'); setIsOpen(false); } },
    { label: 'Pré-eclâmpsia', type: 'search', action: () => handleExecuteGeneralSearch('Pré-eclâmpsia') },
    { label: 'Clínica Médica', type: 'esp', action: () => { onSelectSpecialty('Clínica Médica'); onNavigate('banco'); setIsOpen(false); } },
    { label: 'Simulados Oficiais', type: 'nav', action: () => { onNavigate('simulados'); setIsOpen(false); } },
    { label: 'Flashcards', type: 'nav', action: () => { onNavigate('flashcards'); setIsOpen(false); } },
    { label: 'Resumos Clínicos', type: 'nav', action: () => { onNavigate('resumos'); setIsOpen(false); } }
  ];

  return (
    <div ref={containerRef} className="relative flex items-center shrink-0 sm:shrink sm:flex-1 min-w-0 max-w-2xl mx-0 sm:mx-4">
      {/* Backdrop mobile quando a busca está expandida */}
      {isOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/45 backdrop-blur-2xs sm:hidden"
          onClick={() => {
            setIsOpen(false);
            inputRef.current?.blur();
          }}
        />
      )}

      {/* Gatilho compacto no mobile (< 640px) para evitar colapso/overflow na topbar */}
      {!isOpen && (
        <button
          type="button"
          onClick={() => {
            setIsOpen(true);
            setTimeout(() => inputRef.current?.focus(), 20);
          }}
          aria-label="Abrir pesquisa global"
          title="Buscar questões, temas ou bancas"
          className="sm:hidden h-9 w-9 rounded-xl flex items-center justify-center bg-zinc-100/90 dark:bg-zinc-900/90 border border-zinc-200/90 dark:border-zinc-800 text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white transition-colors cursor-pointer shrink-0 touch-manipulation"
        >
          <Search className="w-4 h-4" />
        </button>
      )}

      {/* Barra de Pesquisa (expande para largura total no topo em telas mobile ao focar) */}
      <div
        className={`items-center gap-2 sm:gap-2.5 px-2.5 sm:px-4 py-2 rounded-2xl border transition-all duration-200 touch-manipulation ${
          isOpen
            ? 'flex fixed inset-x-2.5 top-[calc(0.5rem+env(safe-area-inset-top,0px))] z-50 sm:static sm:inset-auto sm:z-auto sm:w-full bg-white dark:bg-[var(--bg-card)] ring-2 shadow-xl sm:shadow-lg'
            : 'hidden sm:flex sm:w-full bg-zinc-100/90 dark:bg-zinc-900/90 hover:bg-zinc-100 dark:hover:bg-zinc-900 border-zinc-200/90 dark:border-zinc-800'
        }`}
        style={{
          borderColor: isOpen ? accentConfig.primaryHex : undefined,
          boxShadow: isOpen ? `0 4px 20px -2px ${accentConfig.bgRgba}` : undefined
        }}
      >
        <Search
          className={`w-4 h-4 shrink-0 transition-colors ${
            isOpen ? 'text-[var(--primary-color)]' : 'text-zinc-400 dark:text-zinc-500'
          }`}
          style={{ color: isOpen ? accentConfig.primaryHex : undefined }}
        />

        <input
          ref={inputRef}
          id="global-platform-search"
          name="search"
          aria-label="Buscar questões, temas ou bancas"
          type="text"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            if (!isOpen) setIsOpen(true);
          }}
          onFocus={() => setIsOpen(true)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          className="w-full min-w-0 bg-transparent text-base sm:text-sm font-medium text-zinc-900 dark:text-white placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none truncate"
        />

        {query ? (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              inputRef.current?.focus();
            }}
            className="p-1 rounded-lg text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 hover:bg-zinc-200/60 dark:hover:bg-zinc-800 cursor-pointer transition-colors shrink-0"
            title="Limpar pesquisa"
          >
            <X className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
          </button>
        ) : null}

        {isOpen && (
          <button
            type="button"
            onClick={() => {
              setIsOpen(false);
              inputRef.current?.blur();
            }}
            className="sm:hidden text-xs font-bold px-2 py-1 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 shrink-0 cursor-pointer"
          >
            Fechar
          </button>
        )}
      </div>

      {/* Dropdown Flutuante de Resultados e Sugestões (Largura integral no mobile, ancorado no desktop) */}
      {isOpen && (
        <div className="fixed inset-x-2.5 top-[calc(3.6rem+env(safe-area-inset-top,0px))] sm:absolute sm:inset-x-0 sm:top-full sm:mt-2 z-50 bg-white dark:bg-[var(--bg-card)] border border-zinc-200 dark:border-zinc-800/90 rounded-2xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150 max-h-[75dvh] sm:max-h-[80vh] flex flex-col">
          {/* Header do dropdown */}
          <div className="px-4 py-2.5 bg-zinc-50/80 dark:bg-zinc-900/60 border-b border-zinc-100 dark:border-zinc-800/70 flex items-center justify-between text-[11px] font-bold text-zinc-500 dark:text-zinc-400">
            <span className="flex items-center gap-1.5">
              <Search className="w-3.5 h-3.5 text-[var(--primary-color)]" />
              {query.trim() ? `Resultados para "${query}"` : 'Pesquisa Global Médica'}
            </span>
            <span className="text-[10px] text-zinc-400">Pressione Enter para buscar no banco</span>
          </div>

          <div className="overflow-y-auto p-2 sm:p-3 space-y-4 flex-1">
            {/* ESTADO VAZIO: SUGESTÕES RÁPIDAS */}
            {!query.trim() && (
              <div className="space-y-3 py-1">
                <div>
                  <div className="flex items-center gap-1.5 text-xs font-bold text-zinc-700 dark:text-zinc-300 px-2 mb-2">
                    <Clock className="w-3.5 h-3.5 text-zinc-400" />
                    <span>Sugestões de busca frequente</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5 px-2">
                    {quickSuggestions.map((item, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={item.action}
                        className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-zinc-100 dark:bg-zinc-800/80 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-700/80 hover:text-zinc-900 dark:hover:text-white transition-all cursor-pointer flex items-center gap-1.5"
                      >
                        {item.type === 'inst' && <Building2 className="w-3 h-3 text-[var(--primary-color)]" />}
                        {item.type === 'esp' && <Stethoscope className="w-3 h-3 text-emerald-500" />}
                        {item.type === 'nav' && <FileCheck2 className="w-3 h-3 text-purple-500" />}
                        {item.type === 'search' && <Search className="w-3 h-3 text-amber-500" />}
                        <span>{item.label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div
                  className="p-3 rounded-xl border text-xs flex items-start gap-2.5"
                  style={{
                    backgroundColor: accentConfig.bgRgba,
                    borderColor: accentConfig.borderRgba,
                    color: mode === 'light' ? accentConfig.primaryHex : undefined
                  }}
                >
                  <HelpCircle className="w-4 h-4 shrink-0 mt-0.5" style={{ color: accentConfig.primaryHex }} />
                  <p className="leading-relaxed text-zinc-700 dark:text-zinc-300">
                    Você pode pesquisar por <strong>enunciados de questões</strong>, <strong>doenças</strong> (ex: Pré-eclâmpsia, Apendicite), <strong>instituições</strong> (ex: ENARE, USP, UNICAMP) ou <strong>especialidades</strong>.
                  </p>
                </div>
              </div>
            )}

            {/* COM RESULTADOS */}
            {query.trim() && (
              <>
                {/* 1. SEÇÃO QUESTÕES */}
                {searchResults.questions.length > 0 && (
                  <div>
                    <div className="flex items-center justify-between px-2 mb-1.5 text-xs font-bold text-zinc-600 dark:text-zinc-400">
                      <span className="flex items-center gap-1.5">
                        <Layers className="w-3.5 h-3.5" style={{ color: accentConfig.primaryHex }} />
                        Questões no Acervo ({searchResults.questions.length})
                      </span>
                    </div>
                    <div className="space-y-1">
                      {searchResults.questions.map((q) => (
                        <button
                          key={q.id}
                          type="button"
                          onClick={() => {
                            if (onSelectQuestion) {
                              onSelectQuestion(q.id);
                            } else {
                              handleExecuteGeneralSearch(q.code || q.statement.slice(0, 30));
                            }
                            setIsOpen(false);
                          }}
                          className="w-full text-left p-2.5 rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800/80 transition-all cursor-pointer group flex items-start justify-between gap-3 border border-transparent hover:border-zinc-200 dark:hover:border-zinc-700"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 mb-1">
                              <span
                                className="text-[10px] font-extrabold px-2 py-0.5 rounded-md font-mono"
                                style={{
                                  backgroundColor: accentConfig.bgRgba,
                                  color: accentConfig.primaryHex
                                }}
                              >
                                {q.code}
                              </span>
                              <span className="text-[11px] font-bold text-zinc-600 dark:text-zinc-400">
                                {q.institution} {q.year}
                              </span>
                              {q.especialidade && (
                                <span className="text-[10px] font-medium px-2 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400">
                                  {q.especialidade}
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-zinc-700 dark:text-zinc-300 line-clamp-2 leading-relaxed">
                              {q.statement}
                            </p>
                          </div>
                          <ChevronRight className="w-4 h-4 text-zinc-400 group-hover:text-[var(--primary-color)] group-hover:translate-x-0.5 transition-all shrink-0 mt-2" />
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* 2. SEÇÃO ESPECIALIDADES & TEMAS */}
                {searchResults.specialties.length > 0 && (
                  <div>
                    <div className="flex items-center gap-1.5 px-2 mb-1.5 text-xs font-bold text-zinc-600 dark:text-zinc-400">
                      <Stethoscope className="w-3.5 h-3.5 text-emerald-500" />
                      Especialidades & Temas ({searchResults.specialties.length})
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {searchResults.specialties.map((item, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => {
                            onSelectSpecialty(item.specialty, item.tema);
                            onNavigate('banco');
                            setIsOpen(false);
                          }}
                          className="text-left p-2 rounded-xl bg-zinc-50 dark:bg-zinc-900/60 hover:bg-zinc-100 dark:hover:bg-zinc-800/80 transition-all cursor-pointer flex items-center justify-between border border-zinc-100 dark:border-zinc-800/60"
                        >
                          <div className="min-w-0 pr-2">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 block">
                              {item.specialty}
                            </span>
                            {item.tema && (
                              <span className="text-xs font-bold text-zinc-800 dark:text-zinc-200 truncate block">
                                {item.tema}
                              </span>
                            )}
                          </div>
                          <ChevronRight className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* 3. SEÇÃO INSTITUIÇÕES & BANCAS */}
                {searchResults.institutions.length > 0 && (
                  <div>
                    <div className="flex items-center gap-1.5 px-2 mb-1.5 text-xs font-bold text-zinc-600 dark:text-zinc-400">
                      <Building2 className="w-3.5 h-3.5 text-[var(--primary-color)]" />
                      Bancas e Instituições ({searchResults.institutions.length})
                    </div>
                    <div className="flex flex-wrap gap-1.5 px-1">
                      {searchResults.institutions.map((inst, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => {
                            onSelectInstitution(inst);
                            onNavigate('banco');
                            setIsOpen(false);
                          }}
                          className="px-3 py-1.5 rounded-xl text-xs font-bold bg-[var(--accent-subtle)] text-[var(--primary-color)] hover:opacity-90 transition-all cursor-pointer flex items-center gap-1.5 border border-[var(--accent-border)]"
                        >
                          <Building2 className="w-3 h-3 text-[var(--primary-color)]" />
                          <span>{inst}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* 4. SEÇÃO SIMULADOS OFICIAIS */}
                {searchResults.simulados.length > 0 && (
                  <div>
                    <div className="flex items-center gap-1.5 px-2 mb-1.5 text-xs font-bold text-zinc-600 dark:text-zinc-400">
                      <FileCheck2 className="w-3.5 h-3.5 text-purple-500" />
                      Simulados Oficiais
                    </div>
                    <div className="space-y-1">
                      {searchResults.simulados.map((exam) => (
                        <button
                          key={exam.id}
                          type="button"
                          onClick={() => {
                            onNavigate('simulados');
                            setIsOpen(false);
                          }}
                          className="w-full text-left p-2.5 rounded-xl bg-purple-50/50 dark:bg-purple-950/20 hover:bg-purple-100/60 dark:hover:bg-purple-900/40 transition-all cursor-pointer flex items-center justify-between border border-purple-200/50 dark:border-purple-800/40"
                        >
                          <div>
                            <span className="text-xs font-bold text-purple-900 dark:text-purple-300 block">
                              {exam.title}
                            </span>
                            <span className="text-[11px] text-purple-700 dark:text-purple-400">
                              Banca: {exam.banca}
                            </span>
                          </div>
                          <span className="text-[11px] font-bold text-purple-600 dark:text-purple-400 flex items-center gap-1">
                            Acessar <ArrowRight className="w-3 h-3" />
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* 5. SEÇÃO CADERNOS */}
                {searchResults.lists.length > 0 && (
                  <div>
                    <div className="flex items-center gap-1.5 px-2 mb-1.5 text-xs font-bold text-zinc-600 dark:text-zinc-400">
                      <Folder className="w-3.5 h-3.5 text-amber-500" />
                      Minhas Listas & Pastas
                    </div>
                    <div className="space-y-1">
                      {searchResults.lists.map((l) => (
                        <button
                          key={l.id}
                          type="button"
                          onClick={() => {
                            if (onSelectList) onSelectList(l.id);
                            onNavigate('banco');
                            setIsOpen(false);
                          }}
                          className="w-full text-left p-2 rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-all cursor-pointer flex items-center justify-between text-xs font-bold text-zinc-800 dark:text-zinc-200"
                        >
                          <span className="truncate">{l.title}</span>
                          <span className="text-[11px] font-normal text-zinc-400 shrink-0 tabular-nums">
                            {l.totalQuestions} questões
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* SE NÃO ENCONTROU NADA ESPECÍFICO */}
                {searchResults.total === 0 && (
                  <div className="text-center py-6 px-4 space-y-2">
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      Nenhum resultado direto para <strong className="text-zinc-800 dark:text-white">&quot;{query}&quot;</strong>.
                    </p>
                    <button
                      type="button"
                      onClick={() => handleExecuteGeneralSearch()}
                      className="px-4 py-2 rounded-xl text-xs font-bold text-[var(--primary-contrast)] transition-all cursor-pointer"
                      style={{ backgroundColor: accentConfig.primaryHex }}
                    >
                      Filtrar questões com este termo no Banco
                    </button>
                  </div>
                )}
              </>
            )}
          </div>

          {/* RODAPÉ DO DROPDOWN COM AÇÃO PRINCIPAL */}
          {query.trim() && (
            <div className="p-2 sm:p-3 bg-zinc-50 dark:bg-zinc-900/90 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-between">
              <span className="text-[11px] text-zinc-500 dark:text-zinc-400 hidden sm:inline">
                Dica: aperte <strong>Enter</strong> para pesquisar no acervo
              </span>
              <button
                type="button"
                onClick={() => handleExecuteGeneralSearch()}
                className="w-full sm:w-auto px-4 py-2 rounded-xl text-xs font-bold text-[var(--primary-contrast)] transition-all flex items-center justify-center gap-2 cursor-pointer shadow-sm ml-auto"
                style={{ backgroundColor: accentConfig.primaryHex }}
              >
                <span>Ver resultados no Banco de Questões</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
