'use client';

import React, { forwardRef } from 'react';
import { cn } from './cn';

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  error?: string;
  hint?: string;
  containerClassName?: string;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ className, containerClassName, label, error, hint, id, ...props }, ref) => {
    const generatedId = React.useId();
    const textareaId = id || generatedId;

    return (
      <div className={cn('w-full space-y-1.5', containerClassName)}>
        {label && (
          <label
            htmlFor={textareaId}
            className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300"
          >
            {label}
          </label>
        )}
        <textarea
          ref={ref}
          id={textareaId}
          className={cn(
            'w-full rounded-xl border bg-[var(--bg-input,#ffffff)] dark:bg-[var(--bg-input,#18181b)]',
            'px-3 py-2 text-base sm:text-sm text-[var(--fg-primary)] placeholder:text-zinc-400 dark:placeholder:text-zinc-500',
            'transition-colors duration-150',
            'focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]/30 focus:border-[var(--primary-color)]',
            'disabled:cursor-not-allowed disabled:opacity-50',
            error
              ? 'border-[var(--destructive)] focus:ring-[var(--destructive)]/30'
              : 'border-[var(--border-default)]',
            className
          )}
          {...props}
        />
        {error && <p className="text-xs text-[var(--destructive)]">{error}</p>}
        {!error && hint && <p className="text-xs text-[var(--fg-muted)]">{hint}</p>}
      </div>
    );
  }
);

Textarea.displayName = 'Textarea';
