import React from 'react';
import { cn } from './cn';

export interface KpiCardProps {
  label: string;
  value: string | number;
  hint?: string;
  delta?: string;
  icon?: React.ReactNode;
  accent?: boolean;
  className?: string;
}

export const KpiCard: React.FC<KpiCardProps> = ({
  label,
  value,
  hint,
  delta,
  icon,
  accent = false,
  className
}) => {
  return (
    <div
      className={cn(
        'min-w-0 max-w-full rounded-2xl border border-[var(--border-default)] bg-[var(--bg-card)] p-3.5 sm:p-5 flex flex-col justify-between gap-1.5 sm:gap-2',
        className
      )}
    >
      <div className="flex items-center justify-between gap-2 min-w-0">
        <span className="text-xs font-medium text-[var(--fg-muted)] truncate">{label}</span>
        {icon && (
          <span
            className={cn(
              'shrink-0',
              accent ? 'text-[var(--primary-color)]' : 'text-[var(--fg-muted)]'
            )}
            aria-hidden="true"
          >
            {icon}
          </span>
        )}
      </div>

      <div className="flex items-baseline gap-2 min-w-0">
        <span className="ds-kpi text-xl sm:text-2xl font-extrabold text-[var(--fg-primary)] truncate">
          {value}
        </span>
        {delta && (
          <span className="text-xs font-semibold tabular-nums text-[var(--primary-color)]">
            {delta}
          </span>
        )}
      </div>

      {hint && <p className="text-xs text-[var(--fg-muted)] leading-snug">{hint}</p>}
    </div>
  );
};
