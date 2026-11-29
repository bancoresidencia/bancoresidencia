'use client';

import React, { useEffect, useState } from 'react';
import { AtSign, Calendar, CheckCircle2, EyeOff, AlertCircle, Save, Trophy } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Toggle } from '@/components/ui/Toggle';
import { cn } from '@/components/ui/cn';
import { EvaluationNeutralBadge, LeagueMedalBadge, LeagueMedalIcon } from '@/components/ranking/LeagueMedalBadge';
import { LeaguePillarsCard } from '@/components/ranking/LeaguePillarsCard';
import { getLeagueTierById, isValidUsername, normalizeUsername } from '@/config/leagueConfig';
import type { LeaderboardResponse, LeagueMedalRecord } from '@/types/ranking';

const integer = new Intl.NumberFormat('pt-BR');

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

export function LeagueProfilePrivacyPanel({ fallbackFullName }: { fallbackFullName: string }) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [username, setUsername] = useState('');
  const [rankingOptOut, setRankingOptOut] = useState(false);
  const [medals, setMedals] = useState<LeagueMedalRecord[]>([]);
  const [rankingSummary, setRankingSummary] = useState<LeaderboardResponse | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [privRes, rankRes] = await Promise.all([
          fetch('/api/profile/privacy', { cache: 'no-store' }),
          fetch('/api/ranking?tab=league&limit=1&platformScores=false', { cache: 'no-store' }),
        ]);
        if (!active) return;

        if (privRes.ok) {
          const privData = await privRes.json();
          if (privData?.success) {
            setUsername(privData.settings?.username ?? '');
            setRankingOptOut(Boolean(privData.settings?.rankingOptOut));
            setMedals(Array.isArray(privData.medals) ? privData.medals : []);
          }
        }
        if (rankRes.ok) {
          const rankData = (await rankRes.json()) as LeaderboardResponse;
          if (rankData?.success) setRankingSummary(rankData);
        }
      } catch {
        // mantém defaults
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, []);

  async function handleSavePrivacy(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);

    const normalized = normalizeUsername(username);
    if (normalized !== null && !isValidUsername(normalized)) {
      setFeedback({
        type: 'error',
        text: 'Use 3 a 24 caracteres (letras, números, ponto, traço ou sublinhado) ou deixe vazio para usar seu nome completo.',
      });
      return;
    }

    setSaving(true);
    try {
      const res = await fetch('/api/profile/privacy', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: normalized,
          rankingOptOut,
          publicProfileEnabled: !rankingOptOut,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        setFeedback({ type: 'error', text: data?.error || 'Não foi possível salvar suas preferências.' });
        return;
      }
      setUsername(data.settings?.username ?? '');
      setRankingOptOut(Boolean(data.settings?.rankingOptOut));
      setFeedback({
        type: 'success',
        text: rankingOptOut
          ? 'Modo privado salvo: você não aparece nos rankings públicos, mas continua vendo seu rendimento geral.'
          : 'Nome de usuário e visibilidade na Liga TRI atualizados com sucesso.',
      });
    } catch {
      setFeedback({ type: 'error', text: 'Erro de conexão ao salvar preferências.' });
    } finally {
      setSaving(false);
    }
  }

  const progress = rankingSummary?.currentUserProgress;
  const currentStudent = rankingSummary?.currentUser;
  const isUnderEvaluation =
    progress?.integrityStatus === 'quarantined' ||
    progress?.integrityStatus === 'suspended_month' ||
    progress?.integrityStatus === 'suspended_permanent';

  const orderedMedals = sortMedalsByPrestige(medals);
  const activeTierId = currentStudent?.leagueTier ?? orderedMedals[0]?.leagueTier ?? 'unranked';
  const activeTier = getLeagueTierById(activeTierId);

  const previewHandle = normalizeUsername(username)
    ? `@${normalizeUsername(username)}`
    : fallbackFullName || 'Seu Nome Completo';

  const initials = previewHandle
    .replace(/^@/, '')
    .split(/\s+/)
    .map((n) => n[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase() || 'DR';

  return (
    <Card className="rounded-2xl border border-zinc-200/80 bg-white p-4 shadow-xs dark:border-zinc-800 dark:bg-[#121215] sm:p-5 space-y-5">
      {/* Cartão Vitrine revestido da cor da liga do estudante */}
      <div className={cn('rounded-2xl border p-4 sm:p-5 space-y-4', activeTier.cardSurfaceClass)}>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3.5">
            <div
              className={cn(
                'flex size-14 shrink-0 items-center justify-center rounded-2xl border-2 font-heading text-lg font-black shadow-sm',
                activeTier.avatarSurfaceClass,
              )}
            >
              {initials}
            </div>

            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="truncate font-heading text-base font-extrabold text-zinc-900 dark:text-zinc-50 sm:text-lg">
                  {previewHandle}
                </h3>
                {isUnderEvaluation ? (
                  <EvaluationNeutralBadge />
                ) : (
                  <LeagueMedalBadge tierId={activeTierId} size="sm" />
                )}
              </div>

              {/* Medalhas conquistadas em ordem, logo abaixo do nome */}
              {orderedMedals.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {orderedMedals.map((medal) => {
                    const mTier = getLeagueTierById(medal.leagueTier);
                    return (
                      <span
                        key={medal.leagueMonth}
                        title={`Liga ${mTier.name} • ${formatMonthLabel(medal.leagueMonth)}`}
                        className={cn(
                          'inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[11px] font-semibold tabular-nums',
                          mTier.badgeClass,
                        )}
                      >
                        <LeagueMedalIcon tierId={medal.leagueTier} className="size-3.5" />
                        <span>{formatMonthLabel(medal.leagueMonth)}</span>
                      </span>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {progress && (
            <div className="flex items-center gap-2.5 tabular-nums">
              <div className="rounded-xl border border-white/60 bg-white/80 px-3.5 py-2 text-right shadow-2xs dark:border-zinc-800 dark:bg-zinc-900/70">
                <span className="block text-[10px] font-bold uppercase text-zinc-500">
                  {currentStudent ? 'Percentil' : 'Ref. Pessoal'}
                </span>
                <span className="font-heading text-xl font-black text-zinc-900 dark:text-zinc-100">
                  {currentStudent
                    ? currentStudent.formattedPercentile
                    : progress.privateEstimatedPercentile !== null
                    ? progress.privateEstimatedPercentile.toFixed(1).replace('.', ',')
                    : '—'}
                </span>
              </div>
              <div className="rounded-xl border border-white/60 bg-white/80 px-3.5 py-2 text-right shadow-2xs dark:border-zinc-800 dark:bg-zinc-900/70">
                <span className="block text-[10px] font-bold uppercase text-zinc-500">Score</span>
                <span
                  className="font-heading text-xl font-black"
                  style={{ color: activeTier.color }}
                >
                  {(currentStudent?.leagueScore ?? progress.privateLeagueScore).toFixed(1).replace('.', ',')}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Pilares simplificados limpos */}
        {!loading && (currentStudent?.components || progress?.privateComponents) && (
          <LeaguePillarsCard
            components={currentStudent?.components ?? progress?.privateComponents}
            compact
            accentColor={activeTier.color}
          />
        )}
      </div>

      {/* Formulário de Nome de Usuário único + Opt-out do Ranking */}
      <form onSubmit={handleSavePrivacy} className="space-y-4">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="space-y-1.5">
            <label htmlFor="league-username" className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
              Nome de usuário único (opcional)
            </label>
            <div className="relative">
              <AtSign className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400" />
              <Input
                id="league-username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="ex: dr_rafael (vazio = nome completo)"
                maxLength={24}
                className="pl-9"
                disabled={loading || saving}
              />
            </div>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
              Se preenchido, substitui seu nome completo na Liga e no perfil público.
            </p>
          </div>

          <div className="flex items-start justify-between gap-3 rounded-xl border border-zinc-200/80 bg-zinc-50/60 p-3.5 dark:border-zinc-800 dark:bg-zinc-900/40">
            <div className="space-y-1">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                <EyeOff className="size-3.5 text-zinc-500" />
                Ocultar meus dados do ranking público
              </div>
              <p className="text-[11px] leading-relaxed text-zinc-500 dark:text-zinc-400">
                Você sai da contagem e exibição das ligas, mas continua acompanhando seu rendimento geral.
              </p>
            </div>
            <Toggle
              checked={rankingOptOut}
              onCheckedChange={setRankingOptOut}
              disabled={loading || saving}
              aria-label="Ocultar meus dados do ranking público"
            />
          </div>
        </div>

        {feedback && (
          <div
            className={`flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
              feedback.type === 'success'
                ? 'border-emerald-500/30 bg-emerald-50/70 text-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-300'
                : 'border-rose-500/30 bg-rose-50/70 text-rose-800 dark:bg-rose-950/30 dark:text-rose-300'
            }`}
          >
            {feedback.type === 'success' ? (
              <CheckCircle2 className="size-4 shrink-0" />
            ) : (
              <AlertCircle className="size-4 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}

        <div className="flex justify-end">
          <Button type="submit" size="sm" disabled={loading || saving} className="gap-1.5">
            <Save className="size-3.5" />
            <span>{saving ? 'Salvando...' : 'Salvar Identidade e Privacidade'}</span>
          </Button>
        </div>
      </form>

      {/* Estante Detalhada de Medalhas (em ordem de prestígio) */}
      <div className="space-y-2.5 border-t border-zinc-100 pt-4 dark:border-zinc-800/80">
        <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
          <Trophy className="size-3.5" />
          Minhas Medalhas Mensais
        </h4>
        {orderedMedals.length === 0 ? (
          <p className="rounded-xl border border-dashed border-zinc-200 p-3.5 text-xs text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
            Suas medalhas de liga (Ferro a Ametista) aparecerão aqui automaticamente no fechamento de cada mês.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {orderedMedals.map((medal) => {
              const mTier = getLeagueTierById(medal.leagueTier);
              return (
                <div
                  key={medal.leagueMonth}
                  className={cn(
                    'flex items-center justify-between rounded-xl border p-3',
                    mTier.cardSurfaceClass,
                  )}
                >
                  <div className="flex items-center gap-2.5">
                    <LeagueMedalIcon tierId={medal.leagueTier} className="size-6" />
                    <div>
                      <span className="block text-xs font-bold text-zinc-900 dark:text-zinc-100">
                        {mTier.name}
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
                    <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      #{integer.format(medal.rankPosition)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </Card>
  );
}
