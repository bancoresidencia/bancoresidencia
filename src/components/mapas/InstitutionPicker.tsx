'use client';

import React, { useMemo, useState } from 'react';
import { Building2, ChevronDown, Search, Check } from 'lucide-react';
import { Input, Badge } from '@/components/ui';
import type { InstitutionRecurrenceProfileRecord } from '@/types/recurrenceMap';

const QUICK_POPULAR_KEYS = [
  'ENARE / ENAMED',
  'USP-SP',
  'UNICAMP',
  'SUS-SP',
  'PSU-MG',
  'AMP',
  'SES-PE',
  'IAMSPE',
  'SCMSP',
  'UFRJ'
];

export function resolveDefaultInstitutionKey(
  institutions: InstitutionRecurrenceProfileRecord[],
  targetExamName?: string | null
): string {
  if (institutions.length === 0) return 'ENARE / ENAMED';

  if (targetExamName && targetExamName.trim().length > 0) {
    const q = targetExamName.trim().toLowerCase();
    const exact = institutions.find(
      (i) =>
        i.institutionKey.toLowerCase() === q ||
        i.institutionName.toLowerCase() === q
    );
    if (exact) return exact.institutionKey;

    const partial = institutions.find(
      (i) =>
        i.institutionKey.toLowerCase().includes(q) ||
        q.includes(i.institutionKey.toLowerCase()) ||
        i.institutionName.toLowerCase().includes(q)
    );
    if (partial) return partial.institutionKey;
  }

  const enare = institutions.find(
    (i) =>
      i.institutionKey.toUpperCase() === 'ENARE / ENAMED' ||
      i.institutionKey.toUpperCase().includes('ENARE')
  );
  if (enare) return enare.institutionKey;

  return institutions[0].institutionKey;
}

interface InstitutionPickerProps {
  institutions: InstitutionRecurrenceProfileRecord[];
  selectedKey: string;
  selectedProfile: InstitutionRecurrenceProfileRecord | null;
  onSelect: (institutionKey: string) => void;
}

export function InstitutionPicker({
  institutions,
  selectedKey,
  selectedProfile,
  onSelect
}: InstitutionPickerProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');

  const quickChips = useMemo(() => {
    const byKey = new Map(institutions.map((i) => [i.institutionKey.toUpperCase(), i]));
    return QUICK_POPULAR_KEYS.map((k) => byKey.get(k.toUpperCase())).filter(
      (item): item is InstitutionRecurrenceProfileRecord => Boolean(item)
    );
  }, [institutions]);

  const filteredInstitutions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return institutions.slice(0, 60);
    return institutions
      .filter(
        (inst) =>
          inst.institutionKey.toLowerCase().includes(q) ||
          inst.institutionName.toLowerCase().includes(q) ||
          (inst.uf && inst.uf.toLowerCase().includes(q))
      )
      .slice(0, 60);
  }, [institutions, query]);

  const activeName =
    selectedProfile?.institutionName ??
    institutions.find((i) => i.institutionKey === selectedKey)?.institutionName ??
    selectedKey;
  const activeUf = selectedProfile?.uf ?? null;
  const activeTotal = selectedProfile?.totalQuestions ?? null;

  return (
    <div className="space-y-3 min-w-0">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          aria-expanded={isOpen}
          className="flex items-center justify-between gap-3 w-full sm:w-auto sm:min-w-[320px] px-3.5 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:border-[var(--accent-border)] transition-colors text-left"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-subtle)] text-[var(--primary-color)]">
              <Building2 className="w-4 h-4" strokeWidth={1.75} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-sm text-zinc-900 dark:text-zinc-100 truncate">
                  {selectedKey}
                </span>
                {activeUf && <Badge variant="secondary">{activeUf}</Badge>}
              </div>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate max-w-[260px] sm:max-w-[340px]">
                {activeName}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {activeTotal !== null && (
              <span className="text-xs font-semibold text-[var(--primary-color)] tabular-nums">
                {activeTotal.toLocaleString('pt-BR')} q
              </span>
            )}
            <ChevronDown
              className={`w-4 h-4 text-zinc-400 transition-transform ${isOpen ? 'rotate-180' : ''}`}
            />
          </div>
        </button>

        {quickChips.length > 0 && (
          <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none pb-0.5">
            {quickChips.slice(0, 6).map((inst) => {
              const isSelected = inst.institutionKey === selectedKey;
              return (
                <button
                  key={inst.institutionKey}
                  type="button"
                  onClick={() => {
                    onSelect(inst.institutionKey);
                    setIsOpen(false);
                  }}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                    isSelected
                      ? 'bg-[var(--primary-color)] text-[var(--primary-contrast)]'
                      : 'bg-zinc-100 dark:bg-zinc-800/80 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-700'
                  }`}
                >
                  {inst.institutionKey}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {isOpen && (
        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-3 space-y-2.5 shadow-sm">
          <div className="relative">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <Input
              id="mapas-institution-search"
              name="institutionSearch"
              type="search"
              aria-label="Pesquisar instituição por sigla, nome ou estado"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Pesquisar instituição por sigla, nome ou UF (ex: USP, ENARE, MG)..."
              className="pl-9 text-base sm:text-sm"
            />
          </div>

          <div className="max-h-60 overflow-y-auto divide-y divide-zinc-100 dark:divide-zinc-800/70">
            {filteredInstitutions.length === 0 ? (
              <p className="py-4 text-center text-xs text-zinc-500">
                Nenhuma instituição encontrada para &quot;{query}&quot;.
              </p>
            ) : (
              filteredInstitutions.map((inst) => {
                const isSelected = inst.institutionKey === selectedKey;
                return (
                  <button
                    key={inst.institutionKey}
                    type="button"
                    onClick={() => {
                      onSelect(inst.institutionKey);
                      setIsOpen(false);
                      setQuery('');
                    }}
                    className={`w-full flex items-center justify-between gap-3 px-2.5 py-2 text-left rounded-lg transition-colors ${
                      isSelected
                        ? 'bg-[var(--accent-subtle)] text-[var(--primary-color)]'
                        : 'hover:bg-zinc-50 dark:hover:bg-zinc-800/60'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-xs sm:text-sm text-zinc-900 dark:text-zinc-100">
                          {inst.institutionKey}
                        </span>
                        {inst.uf && (
                          <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                            {inst.uf}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                        {inst.institutionName}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-xs font-medium text-zinc-600 dark:text-zinc-300 tabular-nums">
                        {inst.totalQuestions.toLocaleString('pt-BR')} q
                      </span>
                      {isSelected && <Check className="w-4 h-4 text-[var(--primary-color)]" />}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
