'use client';

import React, { forwardRef } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from './cn';

export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  error?: string;
  hint?: string;
  containerClassName?: string;
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(
  ({ className, containerClassName, label, error, hint, id, children, ...props }, ref) => {
    const generatedId = React.useId();
    const selectId = id || generatedId;

    return (
      <div className={cn('w-full space-y-1.5', containerClassName)}>
        {label && (
          <label
            htmlFor={selectId}
            className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300"
          >
            {label}
          </label>
        )}
        <div className="relative">
          <select
            ref={ref}
            id={selectId}
            className={cn(
              'w-full appearance-none rounded-xl border bg-[var(--bg-input,#ffffff)] dark:bg-[var(--bg-input,#18181b)]',
              'px-3 py-2 pr-9 text-base sm:text-sm text-[var(--fg-primary)] transition-colors duration-150',
              'focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]/30 focus:border-[var(--primary-color)]',
              'disabled:cursor-not-allowed disabled:opacity-50',
              error
                ? 'border-[var(--destructive)] focus:ring-[var(--destructive)]/30'
                : 'border-[var(--border-default)]',
              className
            )}
            {...props}
          >
            {children}
          </select>
          <ChevronDown
            className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--fg-muted)]"
            aria-hidden="true"
          />
        </div>
        {error && <p className="text-xs text-[var(--destructive)]">{error}</p>}
        {!error && hint && <p className="text-xs text-[var(--fg-muted)]">{hint}</p>}
      </div>
    );
  }
);

Select.displayName = 'Select';
