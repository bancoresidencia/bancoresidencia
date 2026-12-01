'use client';

import React, { useEffect } from 'react';
import { cn } from './cn';
import { BackArrowButton } from './BackArrowButton';
import { useOverlayDismiss } from '@/hooks/useOverlayDismiss';

export interface DrawerProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  side?: 'left' | 'right';
  widthClassName?: string;
  children: React.ReactNode;
  className?: string;
}

export const Drawer: React.FC<DrawerProps> = ({
  isOpen,
  onClose,
  title,
  subtitle,
  side = 'right',
  widthClassName = 'max-w-md',
  children,
  className
}) => {
  useOverlayDismiss({ isOpen, onClose });

  useEffect(() => {
    if (!isOpen) return;
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = originalOverflow;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      className={cn(
        'fixed inset-0 z-50 flex',
        side === 'right' ? 'justify-end' : 'justify-start'
      )}
    >
      <div
        onClick={onClose}
        className="fixed inset-0 bg-black/50 transition-opacity"
        aria-hidden="true"
      />
      <div
        className={cn(
          'relative z-10 flex h-dvh max-h-dvh w-full max-w-[92vw] sm:max-w-full flex-col bg-[var(--bg-card,#ffffff)] dark:bg-[var(--card,#121215)] text-[var(--fg-primary)] shadow-2xl pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)]',
          side === 'right'
            ? 'border-l border-[var(--border-default)] rounded-l-2xl'
            : 'border-r border-[var(--border-default)] rounded-r-2xl',
          widthClassName,
          className
        )}
      >
        {(title || subtitle) && (
          <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-[var(--border-default)]">
            <div className="min-w-0">
              {title && <h2 className="ds-h2 truncate">{title}</h2>}
              {subtitle && <p className="text-xs text-[var(--fg-muted)] mt-0.5">{subtitle}</p>}
            </div>
            <BackArrowButton onClick={onClose} variant="ghost" title="Fechar (Esc)" ariaLabel="Fechar" />
          </div>
        )}
        <div className="flex-1 overflow-y-auto p-5">{children}</div>
      </div>
    </div>
  );
};
