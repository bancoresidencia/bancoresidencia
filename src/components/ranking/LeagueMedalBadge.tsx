'use client';

import React from 'react';
import { Shield } from 'lucide-react';
import { cn } from '@/components/ui/cn';
import { getLeagueTierById, type LeagueTierId } from '@/config/leagueConfig';

interface LeagueMedalBadgeProps {
  tierId: LeagueTierId;
  size?: 'sm' | 'md' | 'lg';
  showRange?: boolean;
  className?: string;
}

/**
 * Medalhinha vetorial sóbria com fita + emblema circular/lapidado na cor canônica da liga.
 */
export function LeagueMedalIcon({
  tierId,
  className = 'size-4',
}: {
  tierId: LeagueTierId;
  className?: string;
}) {
  const tier = getLeagueTierById(tierId);
  const isUnranked = tier.id === 'unranked';
  const isGemTier =
    tier.id === 'ametista' || tier.id === 'rubi' || tier.id === 'diamante' || tier.id === 'esmeralda';

  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={cn('shrink-0', className)}
      aria-hidden="true"
    >
      {/* Fita superior da medalha */}
      <path
        d="M7.5 2.5H10.5L12 8.2L9.2 8.8L7.5 2.5Z"
        fill={tier.ribbonColor}
        opacity={isUnranked ? 0.45 : 0.88}
      />
      <path
        d="M16.5 2.5H13.5L12 8.2L14.8 8.8L16.5 2.5Z"
        fill={tier.color}
        opacity={isUnranked ? 0.35 : 0.95}
      />
      {/* Disco principal da medalha */}
      <circle
        cx="12"
        cy="14.5"
        r="6.5"
        fill={isUnranked ? 'transparent' : tier.color}
        fillOpacity={isUnranked ? 0 : 0.22}
        stroke={tier.color}
        strokeWidth="1.8"
        strokeDasharray={isUnranked ? '2.5 2' : undefined}
      />
      {/* Emblema interno (lapidação para gemas ou aro clássico para metais) */}
      {!isUnranked &&
        (isGemTier ? (
          <path
            d="M12 10.6L15.1 14.5L12 18.4L8.9 14.5L12 10.6Z"
            fill={tier.color}
            opacity="0.92"
          />
        ) : (
          <circle cx="12" cy="14.5" r="2.7" fill={tier.color} opacity="0.88" />
        ))}
    </svg>
  );
}

export function LeagueMedalBadge({
  tierId,
  size = 'sm',
  showRange = false,
  className,
}: LeagueMedalBadgeProps) {
  const tier = getLeagueTierById(tierId);

  const sizeStyles = {
    sm: 'px-2 py-0.5 text-xs gap-1 rounded-lg',
    md: 'px-2.5 py-1 text-xs gap-1.5 rounded-lg',
    lg: 'px-3 py-1.5 text-sm gap-2 rounded-xl',
  }[size];

  const iconSizes = {
    sm: 'size-4',
    md: 'size-4.5',
    lg: 'size-5',
  }[size];

  return (
    <span
      className={cn(
        'inline-flex w-fit items-center border font-semibold tracking-tight tabular-nums whitespace-nowrap',
        tier.badgeClass,
        sizeStyles,
        className,
      )}
    >
      <LeagueMedalIcon tierId={tier.id} className={iconSizes} />
      <span>{tier.name}</span>
      {showRange && tier.minPercentile !== null && (
        <span className="font-normal opacity-75">({tier.rangeLabel})</span>
      )}
    </span>
  );
}

export function EvaluationNeutralBadge({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex w-fit items-center gap-1.5 rounded-lg border border-zinc-300/80 bg-zinc-100 px-2.5 py-0.5 text-xs font-semibold text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800/80 dark:text-zinc-300',
        className,
      )}
    >
      <Shield className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
      <span>Em avaliação</span>
    </span>
  );
}
