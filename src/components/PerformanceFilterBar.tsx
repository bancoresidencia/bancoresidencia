'use client';

import React, { useState, useRef, useEffect } from 'react';
import { Filter, Calendar, Building2, BookOpen, Layers, ChevronDown, Check, RotateCcw } from 'lucide-react';
import { PerformanceFilterState, Modalidade, PeriodFilter } from '@/types';
import { mockInstitutionsList, mockBancas } from '@/data/mockQuestions';
import { useTheme } from '@/context/ThemeContext';

interface PerformanceFilterBarProps {
  filters: PerformanceFilterState;
  onChange: (newFilters: PerformanceFilterState) => void;
  onReset: () => void;
}

export const PerformanceFilterBar: React.FC<PerformanceFilterBarProps> = ({
  filters,
  onChange,
  onReset
}) => {
  const { accentConfig } = useTheme();
  const [isOpenInstitutions, setIsOpenInstitutions] = useState(false);
  const [instSearch, setInstSearch] = useState('');
  const institutionsDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpenInstitutions) return;
    const handleMouseDown = (e: MouseEvent) => {
      if (institutionsDropdownRef.current && !institutionsDropdownRef.current.contains(e.target as Node)) {
        setIsOpenInstitutions(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpenInstitutions(false);
    };
    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpenInstitutions]);

  const filteredInstitutions = React.useMemo(() => {
    if (!instSearch.trim()) return mockInstitutionsList;
    return mockInstitutionsList.filter((inst) =>
      inst.toLowerCase().includes(instSearch.toLowerCase().trim())
    );
  }, [instSearch]);

  const toggleInstitution = (inst: string) => {
    let next: string[];
    if (filters.institutions.includes(inst)) {
      next = filters.institutions.filter((item) => item !== inst);
    } else {
      next = [...filters.institutions, inst];
    }
    onChange({ ...filters, institutions: next });
  };

  const clearInstitutions = () => {
    onChange({ ...filters, institutions: [] });
  };

  return (
    <div className="bg-white dark:bg-[var(--bg-card)] border border-zinc-200 dark:border-zinc-800/80 rounded-2xl p-5 sm:p-6 shadow-sm space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-100 dark:border-zinc-800/80 pb-4">
        <div className="flex items-center gap-2.5">
          <div
            className="w-9 h-9 rounded-xl flex items-center justify-center shadow-sm"
            style={{ backgroundColor: accentConfig.bgRgba, color: accentConfig.primaryHex }}
          >
            <Filter className="w-4.5 h-4.5" />
          </div>
          <h2 className="font-heading text-sm sm:text-base font-bold text-zinc-900 dark:text-white">
            Filtros de Desempenho
          </h2>
        </div>

        <div className="flex items-center gap-2.5">
          <span
            className="text-xs px-3 py-1 rounded-full font-bold border"
            style={{
              backgroundColor: accentConfig.bgRgba,
              borderColor: accentConfig.borderRgba,
              color: accentConfig.primaryHex
            }}
          >
            {filters.modalidade}
          </span>
          <button
            onClick={onReset}
            className="flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-xl text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Redefinir</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Modalidade */}
        <div>
          <label className="block text-xs font-bold text-zinc-600 dark:text-zinc-400 mb-1.5 flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-[var(--primary-color)]" />
            Modalidade
          </label>
          <select
            value={filters.modalidade}
            onChange={(e) => onChange({ ...filters, modalidade: e.target.value as Modalidade })}
            className="w-full bg-zinc-50 dark:bg-[var(--bg-input)] border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-white font-medium rounded-xl px-3 py-2.5 focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)] cursor-pointer shadow-sm"
          >
            <option value="Residência">Residência Médica</option>
            <option value="Revalida">Revalida</option>
            <option value="Graduação / Internato">Graduação / Internato</option>
          </select>
        </div>

        {/* Período */}
        <div>
          <label className="block text-xs font-bold text-zinc-600 dark:text-zinc-400 mb-1.5 flex items-center gap-1.5">
            <Calendar className="w-3.5 h-3.5 text-emerald-500" />
            Período de Análise
          </label>
          <select
            value={filters.period}
            onChange={(e) => onChange({ ...filters, period: e.target.value as PeriodFilter })}
            className="w-full bg-zinc-50 dark:bg-[var(--bg-input)] border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-white font-medium rounded-xl px-3 py-2.5 focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)] cursor-pointer shadow-sm"
          >
            <option value="1d">1 Dia (Hoje)</option>
            <option value="7d">7 Dias (Padrão)</option>
            <option value="30d">Últimos 30 dias</option>
            <option value="mes">Mês Atual</option>
            <option value="3m">Últimos 3 meses</option>
            <option value="6m">Últimos 6 meses</option>
            <option value="custom">Período Livre</option>
            <option value="2026.1">Semestre 2026.1 (Jan - Jun)</option>
            <option value="2026.2">Semestre 2026.2 (Jul - Dez)</option>
            <option value="all">Todo o Histórico</option>
          </select>
        </div>

        {/* Instituição */}
        <div className="relative" ref={institutionsDropdownRef}>
          <label className="block text-xs font-bold text-zinc-600 dark:text-zinc-400 mb-1.5 flex items-center justify-between">
            <span className="flex items-center gap-1.5">
              <Building2 className="w-3.5 h-3.5 text-purple-500" />
              Instituições ({filters.institutions.length === 0 ? 'Todas' : `${filters.institutions.length}`})
            </span>
            {filters.institutions.length > 0 && (
              <button
                type="button"
                onClick={clearInstitutions}
                className="text-[11px] font-bold text-[var(--primary-color)] hover:underline cursor-pointer"
              >
                Limpar
              </button>
            )}
          </label>
          <button
            type="button"
            onClick={() => setIsOpenInstitutions(!isOpenInstitutions)}
            className="w-full bg-zinc-50 dark:bg-[var(--bg-input)] border border-zinc-200 dark:border-zinc-800 text-sm text-left text-zinc-900 dark:text-white font-medium rounded-xl px-3 py-2.5 flex items-center justify-between focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)] cursor-pointer shadow-sm"
          >
            <span className="truncate text-xs">
              {filters.institutions.length === 0
                ? 'Todas as Instituições'
                : filters.institutions.join(', ')}
            </span>
            <ChevronDown className="w-4 h-4 text-zinc-400 shrink-0 ml-1" />
          </button>

          {/* Dropdown com checkboxes */}
          {isOpenInstitutions && (
            <div className="absolute z-30 mt-1 w-full bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-xl p-2 max-h-64 overflow-y-auto space-y-1">
              <input
                type="text"
                value={instSearch}
                onChange={(e) => setInstSearch(e.target.value)}
                placeholder="Filtrar instituição..."
                className="w-full px-2.5 py-1 text-xs rounded-lg bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-800 dark:text-zinc-200 focus:outline-none focus:border-[var(--primary-color)] mb-1"
                onClick={(e) => e.stopPropagation()}
              />
              {filteredInstitutions.length === 0 ? (
                <div className="p-2 text-center text-xs text-zinc-400">Nenhuma encontrada</div>
              ) : (
                filteredInstitutions.map((inst) => {
                  const isChecked = filters.institutions.includes(inst);
                  return (
                    <button
                      key={inst}
                      type="button"
                      role="option"
                      aria-selected={isChecked}
                      onClick={() => toggleInstitution(inst)}
                      className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer text-xs text-left text-zinc-700 dark:text-zinc-200 transition-colors"
                    >
                      <div
                        className={`w-4 h-4 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                          isChecked
                            ? 'bg-[var(--primary-color)] border-[var(--accent-border)] text-white'
                            : 'border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800'
                        }`}
                      >
                        {isChecked && <Check className="w-3 h-3 stroke-[3]" />}
                      </div>
                      <span className="truncate">{inst}</span>
                    </button>
                  );
                })
              )}
            </div>
          )}
        </div>

        {/* Banca */}
        <div>
          <label className="block text-xs font-bold text-zinc-600 dark:text-zinc-400 mb-1.5 flex items-center gap-1.5">
            <BookOpen className="w-3.5 h-3.5 text-amber-500" />
            Banca Examinadora
          </label>
          <select
            value={filters.banca}
            onChange={(e) => onChange({ ...filters, banca: e.target.value })}
            className="w-full bg-zinc-50 dark:bg-[var(--bg-input)] border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-white font-medium rounded-xl px-3 py-2.5 focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)] cursor-pointer shadow-sm"
          >
            {mockBancas.map((banca) => (
              <option key={banca} value={banca}>{banca}</option>
            ))}
          </select>
        </div>
      </div>
    </div>
  );
};
