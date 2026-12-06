'use client';

import React, { useState } from 'react';
import { cn } from './cn';

export interface TooltipProps {
  content: React.ReactNode;
  children: React.ReactNode;
  position?: 'top' | 'bottom' | 'left' | 'right';
  className?: string;
  containerClassName?: string;
  disabled?: boolean;
}

export const Tooltip: React.FC<TooltipProps> = ({
  content,
  children,
  position = 'top',
  className,
  containerClassName,
  disabled = false
}) => {
  const [isVisible, setIsVisible] = useState(false);

  const positionClasses: Record<string, string> = {
    top: 'bottom-full left-1/2 -translate-x-1/2 mb-2',
    bottom: 'top-full left-1/2 -translate-x-1/2 mt-2',
    left: 'right-full top-1/2 -translate-y-1/2 mr-2',
    right: 'left-full top-1/2 -translate-y-1/2 ml-2'
  };

  return (
    <div
      className={cn('relative inline-flex items-center', containerClassName)}
      onMouseEnter={() => { if (!disabled) setIsVisible(true); }}
      onMouseLeave={() => setIsVisible(false)}
      onFocus={() => { if (!disabled) setIsVisible(true); }}
      onBlur={() => setIsVisible(false)}
    >
      {children}
      {!disabled && isVisible && content && (
        <div
          role="tooltip"
          className={cn(
            'absolute z-50 px-2.5 py-1 text-[11px] font-medium leading-tight whitespace-nowrap rounded-lg',
            'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 border border-zinc-800 dark:border-zinc-200 shadow-md',
            'animate-in fade-in zoom-in-95 duration-100 pointer-events-none',
            positionClasses[position],
            className
          )}
        >
          {content}
        </div>
      )}
    </div>
  );
};
