'use client';

import React from 'react';
import { BookOpen, FileText } from 'lucide-react';
import { cn } from '@/components/ui/cn';
import type { MaterialVersionMode } from '@/types/materials';

interface MaterialModeSwitchProps {
  mode: MaterialVersionMode;
  hasSummary: boolean;
  hasBook: boolean;
  onChange: (mode: MaterialVersionMode) => void;
}

export const MaterialModeSwitch: React.FC<MaterialModeSwitchProps> = ({
  mode,
  hasSummary,
  hasBook,
  onChange
}) => {
  const options: Array<{
    id: MaterialVersionMode;
    label: string;
    available: boolean;
    icon: typeof FileText;
  }> = [
    { id: 'summary', label: 'Resumo', available: hasSummary, icon: FileText },
    { id: 'book', label: 'Livro', available: hasBook, icon: BookOpen }
  ];

  return (
    <div
      role="tablist"
      aria-label="Versão do material"
      className="inline-flex items-center rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-100/80 dark:bg-zinc-900 p-0.5"
    >
      {options.map((opt) => {
        const Icon = opt.icon;
        const active = mode === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(opt.id)}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs sm:text-sm font-medium transition-all cursor-pointer whitespace-nowrap',
              active
                ? 'bg-[var(--bg-card,#ffffff)] dark:bg-[#18181b] text-zinc-900 dark:text-zinc-100 shadow-xs'
                : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
            )}
          >
            <Icon className="h-3.5 w-3.5 shrink-0" strokeWidth={active ? 1.9 : 1.75} />
            <span>{opt.label}</span>
            {!opt.available && (
              <span className="h-1.5 w-1.5 rounded-full bg-zinc-400/70" title="Em preparação" />
            )}
          </button>
        );
      })}
    </div>
  );
};
