import React from 'react';
import { cn } from './cn';

export type CalloutVariant = 'accent' | 'neutral' | 'success' | 'warning' | 'destructive';

export interface CalloutProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: CalloutVariant;
  title?: string;
  icon?: React.ReactNode;
}

const variantClasses: Record<CalloutVariant, string> = {
  accent:
    'border-[var(--accent-border)] bg-[var(--accent-subtle)] text-[var(--fg-primary)]',
  neutral:
    'border-[var(--border-default)] bg-[var(--bg-subtle)] text-[var(--fg-primary)]',
  success:
    'border-emerald-500/25 bg-emerald-500/10 text-emerald-950 dark:text-emerald-100',
  warning:
    'border-amber-500/25 bg-amber-500/10 text-amber-950 dark:text-amber-100',
  destructive:
    'border-red-500/25 bg-red-500/10 text-red-950 dark:text-red-100'
};

export const Callout: React.FC<CalloutProps> = ({
  variant = 'neutral',
  title,
  icon,
  children,
  className,
  ...props
}) => {
  return (
    <div
      className={cn(
        'flex items-start gap-3 rounded-2xl border p-4 text-sm leading-relaxed',
        variantClasses[variant],
        className
      )}
      {...props}
    >
      {icon && <span className="mt-0.5 shrink-0">{icon}</span>}
      <div className="min-w-0 flex-1 space-y-1">
        {title && <p className="font-semibold leading-snug">{title}</p>}
        <div className="text-[13px] opacity-90">{children}</div>
      </div>
    </div>
  );
};
