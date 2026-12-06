'use client';

import React from 'react';
import { usePathname } from 'next/navigation';
import { cn } from './cn';
import { getPlatformPageGroup } from '@/utils/platformPageMeta';

export interface PageHeaderProps {
  title: string;
  subtitle?: string;
  overline?: string;
  icon?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}

export const PageHeader: React.FC<PageHeaderProps> = ({
  title,
  overline,
  icon,
  actions,
  className
}) => {
  const pathname = usePathname();
  const resolvedOverline = overline ?? getPlatformPageGroup(pathname);

  return (
    <header
      className={cn(
        'flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3.5 border-b border-[var(--border-default)]/60',
        className
      )}
    >
      <div className="flex items-center gap-3 min-w-0">
        {icon && (
          <div
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-subtle)] text-[var(--primary-color)]"
            aria-hidden="true"
          >
            {icon}
          </div>
        )}
        <div className="min-w-0 flex-1">
          {resolvedOverline && (
            <span className="block text-[10px] font-bold uppercase tracking-[0.12em] text-[var(--fg-muted)] leading-none mb-1">
              {resolvedOverline}
            </span>
          )}
          <h1 className="ds-h1 break-words">{title}</h1>
        </div>
      </div>

      {actions && (
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {actions}
        </div>
      )}
    </header>
  );
};
