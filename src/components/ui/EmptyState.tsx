import React from 'react';
import { cn } from './cn';

export interface EmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon,
  title,
  description,
  action,
  className
}) => {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center text-center rounded-2xl border border-dashed border-[var(--border-default)] bg-[var(--bg-card)] px-6 py-10',
        className
      )}
    >
      {icon && (
        <div
          className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--border-default)] bg-[var(--bg-subtle)] text-[var(--fg-muted)]"
          aria-hidden="true"
        >
          {icon}
        </div>
      )}
      <h3 className="ds-h3">{title}</h3>
      {description && (
        <p className="mt-1 max-w-md text-sm text-[var(--fg-muted)] leading-relaxed">
          {description}
        </p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
};
