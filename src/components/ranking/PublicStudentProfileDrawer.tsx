'use client';

import React, { useEffect, useState } from 'react';
import { Building2, Calendar, Lock, Stethoscope, Target, Trophy, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/Skeleton';
import { cn } from '@/components/ui/cn';
import { getLeagueTierById } from '@/config/leagueConfig';
import { LeagueMedalBadge, LeagueMedalIcon } from './LeagueMedalBadge';
import { LeaguePillarsCard } from './LeaguePillarsCard';
import type { LeagueMedalRecord, PublicStudentProfileResponse } from '@/types/ranking';

const integer = new Intl.NumberFormat('pt-BR');

interface PublicStudentProfileDrawerProps {
  publicHandle: string | null;
  onClose: () => void;
}

function formatMonthLabel(ym: string): string {
  const [y, m] = ym.split('-').map(Number);
  if (!y || !m) return ym;
  return new Intl.DateTimeFormat('pt-BR', { month: 'short', year: 'numeric' }).format(new Date(y, m - 1, 1));
}

function sortMedalsByPrestige(medals: LeagueMedalRecord[]): LeagueMedalRecord[] {
  return [...medals].sort((a, b) => {
    const orderDiff = getLeagueTierById(b.leagueTier).order - getLeagueTierById(a.leagueTier).order;
    if (orderDiff !== 0) return orderDiff;
    return b.leagueMonth.localeCompare(a.leagueMonth);
  });
}

export function PublicStudentProfileDrawer({ publicHandle, onClose }: PublicStudentProfileDrawerProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [profile, setProfile] = useState<PublicStudentProfileResponse['profile'] | null>(null);

  useEffect(() => {
    if (!publicHandle) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = originalOverflow;
    };
  }, [publicHandle, onClose]);

  useEffect(() => {
    if (!publicHandle) {
      setProfile(null);
      setError(null);
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    setError(null);

    fetch(`/api/profile/public/${encodeURIComponent(publicHandle)}`, {
      signal: controller.signal,
      cache: 'no-store',
    })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok || !data?.success) {
          throw new Error(data?.error || 'Perfil privado ou indisponível.');
        }
        setProfile(data.profile);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setProfile(null);
        setError(err instanceof Error ? err.message : 'Perfil privado ou indisponível.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [publicHandle]);

  if (!publicHandle) return null;

  const tier = profile ? getLeagueTierById(profile.leagueTier) : getLeagueTierById('unranked');
  const orderedMedals = profile ? sortMedalsByPrestige(profile.medals) : [];
  const initials = profile
    ? profile.displayName
        .replace(/^@/, '')
        .split(/\s+/)
        .map((n) => n[0])
        .filter(Boolean)
        .slice(0, 2)
        .join('')
        .toUpperCase()
    : 'DR';

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Perfil do estudante"
      onClick={onClose}
    >
      <div
        className="flex h-full w-full max-w-lg flex-col border-l border-zinc-200 bg-white shadow-2xl dark:border-zinc-800 dark:bg-[#121215]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-zinc-200/80 px-5 py-4 dark:border-zinc-800">
          <h2 className="font-heading text-base font-bold text-zinc-900 dark:text-zinc-100">
            Perfil do Estudante
          </h2>
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="Fechar perfil">
            <X className="size-4" />
          </Button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {loading ? (
            <div className="space-y-4">
              <Skeleton variant="card" className="h-36" />
              <Skeleton variant="card" className="h-28" />
            </div>
          ) : error || !profile ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-zinc-200/80 bg-zinc-50/70 p-6 text-center dark:border-zinc-800 dark:bg-zinc-900/40">
              <Lock className="mb-3 size-8 text-zinc-400" strokeWidth={1.75} />
              <p className="font-semibold text-zinc-800 dark:text-zinc-200">Perfil Indisponível</p>
              <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                {error || 'Este estudante optou por manter seus dados privados.'}
              </p>
            </div>
          ) : (
            <>
              {/* Hero do Estudante revestido na cor da liga */}
              <div className={cn('rounded-2xl border p-4 sm:p-5 space-y-4', tier.cardSurfaceClass)}>
                <div className="flex items-start gap-4">
                  {/* Ícone/Avatar revestido da cor da liga do aluno */}
                  {profile.avatarUrl ? (
                    <img
                      src={profile.avatarUrl}
                      alt={profile.displayName}
                      className={cn('size-16 shrink-0 rounded-2xl border-2 object-cover shadow-sm', tier.avatarSurfaceClass)}
                    />
                  ) : (
                    <div
                      className={cn(
                        'flex size-16 shrink-0 items-center justify-center rounded-2xl border-2 font-heading text-xl font-black shadow-sm',
                        tier.avatarSurfaceClass,
                      )}
                    >
                      {initials}
                    </div>
                  )}

                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="truncate font-heading text-lg font-extrabold tracking-tight text-zinc-900 dark:text-zinc-50">
                        {profile.displayName}
                      </h3>
                      <LeagueMedalBadge tierId={profile.leagueTier} size="sm" />
                    </div>

                    {/* Medalhas conquistadas em ordem, logo abaixo do nome */}
                    {orderedMedals.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        {orderedMedals.map((medal) => (
                          <span
                            key={medal.leagueMonth}
                            title={`${getLeagueTierById(medal.leagueTier).name} • ${formatMonthLabel(medal.leagueMonth)} (Percentil ${medal.percentile.toFixed(1).replace('.', ',')})`}
                            className={cn(
                              'inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[11px] font-semibold tabular-nums',
                              getLeagueTierById(medal.leagueTier).badgeClass,
                            )}
                          >
                            <LeagueMedalIcon tierId={medal.leagueTier} className="size-3.5" />
                            <span>{formatMonthLabel(medal.leagueMonth)}</span>
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-zinc-600 dark:text-zinc-400">
                      {profile.specialtyTarget && (
                        <span className="inline-flex items-center gap-1 font-medium text-zinc-800 dark:text-zinc-200">
                          <Stethoscope className="size-3.5 opacity-75" />
                          {profile.specialtyTarget}
                        </span>
                      )}
                      {profile.college && (
                        <span className="inline-flex items-center gap-1">
                          <Building2 className="size-3.5 opacity-75" />
                          {profile.college}
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1">
                        <Target className="size-3.5 opacity-75" />
                        {profile.bancaFoco}
                      </span>
                    </div>
                  </div>
                </div>

                {/* KPIs principais */}
                <div className="grid grid-cols-3 gap-2.5">
                  <div className="rounded-xl border border-white/60 bg-white/80 p-3 text-center shadow-2xs dark:border-zinc-800 dark:bg-zinc-900/70">
                    <span className="ds-overline text-zinc-500 dark:text-zinc-400">Percentil</span>
                    <p className="mt-1 font-heading text-xl font-black tabular-nums text-zinc-900 dark:text-zinc-50">
                      {profile.formattedPercentile}
                    </p>
                  </div>
                  <div className="rounded-xl border border-white/60 bg-white/80 p-3 text-center shadow-2xs dark:border-zinc-800 dark:bg-zinc-900/70">
                    <span className="ds-overline text-zinc-500 dark:text-zinc-400">Score</span>
                    <p
                      className="mt-1 font-heading text-xl font-black tabular-nums"
                      style={{ color: tier.color }}
                    >
                      {profile.leagueScore.toFixed(1).replace('.', ',')}
                    </p>
                  </div>
                  <div className="rounded-xl border border-white/60 bg-white/80 p-3 text-center shadow-2xs dark:border-zinc-800 dark:bg-zinc-900/70">
                    <span className="ds-overline text-zinc-500 dark:text-zinc-400">Posição</span>
                    <p className="mt-1 font-heading text-xl font-black tabular-nums text-zinc-900 dark:text-zinc-50">
                      {profile.rank ? `#${integer.format(profile.rank)}` : '—'}
                    </p>
                  </div>
                </div>
              </div>

              {/* Pilares visuais limpos na cor da liga */}
              <LeaguePillarsCard components={profile.components} accentColor={tier.color} />

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/60 p-3.5 dark:border-zinc-800 dark:bg-zinc-900/40">
                  <span className="text-zinc-500 dark:text-zinc-400">Questões no mês (válidas)</span>
                  <p className="mt-1 font-heading text-base font-bold tabular-nums text-zinc-900 dark:text-zinc-100">
                    {integer.format(profile.monthValidAnswers)}
                  </p>
                </div>
                <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/60 p-3.5 dark:border-zinc-800 dark:bg-zinc-900/40">
                  <span className="text-zinc-500 dark:text-zinc-400">Taxa de acertos (momento)</span>
                  <p className="mt-1 font-heading text-base font-bold tabular-nums text-zinc-900 dark:text-zinc-100">
                    {profile.accuracy.toFixed(1).replace('.', ',')}%
                  </p>
                </div>
              </div>

              {/* Histórico detalhado das medalhas (em ordem de prestígio) */}
              <div className="space-y-2.5">
                <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  <Trophy className="size-3.5" />
                  Histórico de Ligas Mensais
                </h4>
                {orderedMedals.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-zinc-200 p-3.5 text-xs text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                    Nenhuma liga mensal encerrada ainda.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {orderedMedals.map((medal) => {
                      const medalTier = getLeagueTierById(medal.leagueTier);
                      return (
                        <div
                          key={medal.leagueMonth}
                          className={cn(
                            'flex items-center justify-between rounded-xl border p-3',
                            medalTier.cardSurfaceClass,
                          )}
                        >
                          <div className="flex items-center gap-2.5">
                            <LeagueMedalIcon tierId={medal.leagueTier} className="size-6" />
                            <div>
                              <span className="block text-xs font-bold text-zinc-900 dark:text-zinc-100">
                                Liga {medalTier.name}
                              </span>
                              <span className="inline-flex items-center gap-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                                <Calendar className="size-3" />
                                {formatMonthLabel(medal.leagueMonth)}
                              </span>
                            </div>
                          </div>
                          <div className="text-right tabular-nums">
                            <span className="block text-sm font-black text-zinc-900 dark:text-zinc-100">
                              {medal.percentile.toFixed(1).replace('.', ',')}
                            </span>
                            <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                              #{integer.format(medal.rankPosition)}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
