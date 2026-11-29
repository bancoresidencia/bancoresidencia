'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  Eye,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Trophy,
  X,
} from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { PageHeader } from '@/components/ui/PageHeader';
import { Select } from '@/components/ui/Select';
import { Skeleton } from '@/components/ui/Skeleton';
import { Textarea } from '@/components/ui/Textarea';

interface IntegrityReason {
  code: string;
  label: string;
  severity: 'high' | 'critical';
  weight: number;
  summary: string;
}

interface IntegrityFlagItem {
  id: string;
  userId: string;
  studentName: string;
  username: string | null;
  college: string | null;
  leagueMonth: string;
  status: 'quarantined' | 'cleared' | 'suspended_month' | 'suspended_permanent';
  riskScore: number;
  reasons: IntegrityReason[];
  evidence: Record<string, unknown>;
  autoQuarantined: boolean;
  detectedAt: string;
  reviewedAt: string | null;
  adminNotes: string | null;
  cooldownUntil: string | null;
}

interface IntegritySummary {
  quarantined: number;
  cleared: number;
  suspendedMonth: number;
  suspendedPermanent: number;
}

const STATUS_META: Record<
  IntegrityFlagItem['status'],
  { label: string; variant: 'warning' | 'success' | 'destructive' | 'outline' }
> = {
  quarantined: { label: 'Em avaliação (Quarentena)', variant: 'warning' },
  cleared: { label: 'Absolvido', variant: 'success' },
  suspended_month: { label: 'Oculto no mês', variant: 'destructive' },
  suspended_permanent: { label: 'Suspenso permanente', variant: 'destructive' },
};

const dateFmt = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

export function AdminLeagueIntegrity() {
  const [statusFilter, setStatusFilter] = useState<string>('quarantined');
  const [loading, setLoading] = useState(true);
  const [scanning, setScanning] = useState(false);
  const [closingMonth, setClosingMonth] = useState(false);
  const [flags, setFlags] = useState<IntegrityFlagItem[]>([]);
  const [summary, setSummary] = useState<IntegritySummary>({
    quarantined: 0,
    cleared: 0,
    suspendedMonth: 0,
    suspendedPermanent: 0,
  });
  const [selected, setSelected] = useState<IntegrityFlagItem | null>(null);
  const [notes, setNotes] = useState('');
  const [pendingDecision, setPendingDecision] = useState<IntegrityFlagItem['status'] | null>(null);
  const [confirmCloseMonth, setConfirmCloseMonth] = useState(false);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const loadFlags = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/league/integrity?status=${encodeURIComponent(statusFilter)}`, {
        cache: 'no-store',
      });
      const data = await res.json();
      if (!res.ok || !data?.success) throw new Error(data?.error || 'Erro ao carregar alertas.');
      setFlags(data.flags ?? []);
      if (data.summary) setSummary(data.summary);
    } catch (err: unknown) {
      setBanner({ type: 'error', text: err instanceof Error ? err.message : 'Falha ao carregar alertas.' });
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    void loadFlags();
  }, [loadFlags]);

  async function handleRunScan() {
    setScanning(true);
    setBanner(null);
    try {
      const res = await fetch('/api/admin/league/integrity', { method: 'POST' });
      const data = await res.json();
      if (!res.ok || !data?.success) throw new Error(data?.error || 'Falha na varredura.');
      setBanner({
        type: 'success',
        text: `Varredura concluída (${data.scannedUsers} alunos analisados, ${data.newFlagsDetected} novos alertas).`,
      });
      await loadFlags();
    } catch (err: unknown) {
      setBanner({ type: 'error', text: err instanceof Error ? err.message : 'Erro na varredura.' });
    } finally {
      setScanning(false);
    }
  }

  async function handleCloseMonth() {
    setClosingMonth(true);
    setConfirmCloseMonth(false);
    setBanner(null);
    try {
      const res = await fetch('/api/admin/league/close-month', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) throw new Error(data?.error || 'Falha ao fechar liga.');
      setBanner({ type: 'success', text: data.message });
    } catch (err: unknown) {
      setBanner({ type: 'error', text: err instanceof Error ? err.message : 'Erro ao fechar liga.' });
    } finally {
      setClosingMonth(false);
    }
  }

  async function applyDecision() {
    if (!selected || !pendingDecision) return;
    const targetId = selected.id;
    const decision = pendingDecision;
    setPendingDecision(null);
    setBanner(null);
    try {
      const res = await fetch(`/api/admin/league/integrity/${encodeURIComponent(targetId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: decision, notes }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) throw new Error(data?.error || 'Falha ao salvar decisão.');
      setBanner({
        type: 'success',
        text: `Decisão "${STATUS_META[decision].label}" registrada e cache do ranking atualizado.`,
      });
      setSelected(null);
      setNotes('');
      await loadFlags();
    } catch (err: unknown) {
      setBanner({ type: 'error', text: err instanceof Error ? err.message : 'Erro ao aplicar decisão.' });
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Integridade da Liga & Outliers"
        subtitle="Detecção automática de anomalias, quarentena temporária e auditoria administrativa do ranking"
        icon={<ShieldAlert className="size-5" strokeWidth={1.75} />}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" onClick={handleRunScan} disabled={scanning} className="gap-1.5">
              <RefreshCw className={`size-3.5 ${scanning ? 'animate-spin' : ''}`} />
              <span>{scanning ? 'Analisando...' : 'Executar Varredura'}</span>
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => setConfirmCloseMonth(true)}
              disabled={closingMonth}
              className="gap-1.5"
            >
              <Trophy className="size-3.5" />
              <span>{closingMonth ? 'Fechando...' : 'Fechar Liga do Mês'}</span>
            </Button>
          </div>
        }
      />

      {banner && (
        <Card
          variant="flat"
          className={`p-3.5 text-xs font-medium ${
            banner.type === 'success'
              ? 'border-emerald-500/30 bg-emerald-50/70 text-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200'
              : 'border-rose-500/30 bg-rose-50/70 text-rose-900 dark:bg-rose-950/30 dark:text-rose-200'
          }`}
        >
          {banner.text}
        </Card>
      )}

      {/* KPIs */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card className="p-4">
          <span className="ds-overline text-zinc-500">Em Quarentena</span>
          <p className="mt-1 font-heading text-2xl font-black tabular-nums text-amber-600 dark:text-amber-400">
            {summary.quarantined}
          </p>
        </Card>
        <Card className="p-4">
          <span className="ds-overline text-zinc-500">Absolvidos</span>
          <p className="mt-1 font-heading text-2xl font-black tabular-nums text-emerald-600 dark:text-emerald-400">
            {summary.cleared}
          </p>
        </Card>
        <Card className="p-4">
          <span className="ds-overline text-zinc-500">Ocultos no Mês</span>
          <p className="mt-1 font-heading text-2xl font-black tabular-nums text-rose-600 dark:text-rose-400">
            {summary.suspendedMonth}
          </p>
        </Card>
        <Card className="p-4">
          <span className="ds-overline text-zinc-500">Suspensos Permanentes</span>
          <p className="mt-1 font-heading text-2xl font-black tabular-nums text-zinc-900 dark:text-zinc-100">
            {summary.suspendedPermanent}
          </p>
        </Card>
      </div>

      {/* Filtro */}
      <div className="flex items-center justify-between gap-3">
        <Select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label="Filtrar alertas por status"
          className="max-w-xs"
        >
          <option value="quarantined">Pendentes em Quarentena</option>
          <option value="suspended_month">Ocultos no Mês</option>
          <option value="suspended_permanent">Suspensos Permanentes</option>
          <option value="cleared">Absolvidos</option>
          <option value="all">Todos os Registros</option>
        </Select>
      </div>

      {/* Lista */}
      {loading ? (
        <Skeleton variant="card" className="h-56" />
      ) : flags.length === 0 ? (
        <Card className="p-6 text-center">
          <ShieldCheck className="mx-auto mb-2 size-8 text-emerald-500" strokeWidth={1.75} />
          <p className="font-semibold text-zinc-800 dark:text-zinc-200">
            Nenhum alerta encontrado neste filtro.
          </p>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            Alunos com risco ≥ 70 são ocultados automaticamente da liga e listados aqui para auditoria.
          </p>
        </Card>
      ) : (
        <Card noPadding className="overflow-hidden rounded-2xl border border-zinc-200/80 dark:border-zinc-800">
          <div className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
            {flags.map((flag) => (
              <div
                key={flag.id}
                className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between hover:bg-zinc-50/70 dark:hover:bg-zinc-900/40"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-heading text-sm font-bold text-zinc-900 dark:text-zinc-100">
                      {flag.username ? `@${flag.username}` : flag.studentName}
                    </span>
                    <Badge variant={STATUS_META[flag.status].variant} size="sm">
                      {STATUS_META[flag.status].label}
                    </Badge>
                    <span className="rounded-md bg-rose-500/10 px-2 py-0.5 font-mono text-xs font-bold tabular-nums text-rose-700 dark:text-rose-300">
                      Risco {flag.riskScore}/100
                    </span>
                  </div>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Liga {flag.leagueMonth} • Detectado em {dateFmt.format(new Date(flag.detectedAt))}
                    {flag.college ? ` • ${flag.college}` : ''}
                  </p>
                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    {flag.reasons.map((r) => (
                      <span
                        key={r.code}
                        className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-[11px] font-medium text-zinc-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
                      >
                        <AlertTriangle className="size-3 text-amber-500" />
                        {r.label}
                      </span>
                    ))}
                  </div>
                </div>

                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setSelected(flag);
                    setNotes(flag.adminNotes ?? '');
                  }}
                  className="shrink-0 gap-1.5"
                >
                  <Eye className="size-3.5" />
                  <span>Auditar</span>
                </Button>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Drawer de Evidências */}
      {selected && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          onClick={() => setSelected(null)}
        >
          <div
            className="flex h-full w-full max-w-lg flex-col border-l border-zinc-200 bg-white shadow-2xl dark:border-zinc-800 dark:bg-[#121215]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-zinc-200/80 px-5 py-4 dark:border-zinc-800">
              <div>
                <h2 className="font-heading text-base font-bold text-zinc-900 dark:text-zinc-100">
                  Auditoria de Integridade
                </h2>
                <p className="text-xs text-zinc-500">
                  {selected.studentName} {selected.username ? `(@${selected.username})` : ''}
                </p>
              </div>
              <Button variant="ghost" size="icon" onClick={() => setSelected(null)} aria-label="Fechar auditoria">
                <X className="size-4" />
              </Button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              <div className="space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-500">Anomalias Detectadas</h3>
                {selected.reasons.map((r) => (
                  <div
                    key={r.code}
                    className="rounded-xl border border-amber-500/30 bg-amber-50/50 p-3 text-xs dark:bg-amber-950/20"
                  >
                    <div className="flex items-center justify-between font-bold text-amber-900 dark:text-amber-300">
                      <span>{r.label}</span>
                      <span className="font-mono">+{r.weight} pts</span>
                    </div>
                    <p className="mt-1 text-zinc-700 dark:text-zinc-300">{r.summary}</p>
                  </div>
                ))}
              </div>

              <div className="space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-500">Evidências Técnicas</h3>
                <div className="grid grid-cols-2 gap-2 text-xs tabular-nums">
                  {Object.entries(selected.evidence).map(([k, v]) => (
                    <div
                      key={k}
                      className="rounded-lg border border-zinc-200/80 bg-zinc-50/70 p-2.5 dark:border-zinc-800 dark:bg-zinc-900/40"
                    >
                      <span className="block text-[10px] text-zinc-500">{k}</span>
                      <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                        {v === null || v === undefined ? '—' : String(v)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="admin-integrity-notes" className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                  Parecer do Administrador (gravado em auditoria)
                </label>
                <Textarea
                  id="admin-integrity-notes"
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Descreva a justificativa da decisão..."
                />
              </div>

              <div className="grid grid-cols-1 gap-2 pt-2">
                <Button
                  variant="outline"
                  onClick={() => setPendingDecision('cleared')}
                  className="justify-start gap-2 border-emerald-500/40 text-emerald-700 dark:text-emerald-300"
                >
                  <CheckCircle2 className="size-4" />
                  <span>Absolver e restaurar imediatamente na Liga (cooldown 7d)</span>
                </Button>
                <Button
                  variant="outline"
                  onClick={() => setPendingDecision('suspended_month')}
                  className="justify-start gap-2 border-amber-500/40 text-amber-800 dark:text-amber-300"
                >
                  <AlertTriangle className="size-4" />
                  <span>Manter oculto apenas nesta Liga mensal ({selected.leagueMonth})</span>
                </Button>
                <Button
                  variant="outline"
                  onClick={() => setPendingDecision('suspended_permanent')}
                  className="justify-start gap-2 border-rose-500/40 text-rose-700 dark:text-rose-300"
                >
                  <Ban className="size-4" />
                  <span>Suspender permanentemente dos rankings públicos</span>
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        isOpen={Boolean(pendingDecision)}
        title="Confirmar decisão de integridade"
        description={
          pendingDecision
            ? `Confirma aplicar o status "${STATUS_META[pendingDecision].label}" para este candidato? A ação será registrada na trilha de auditoria.`
            : ''
        }
        confirmLabel="Confirmar Decisão"
        variant={pendingDecision === 'cleared' ? 'primary' : 'destructive'}
        onConfirm={applyDecision}
        onClose={() => setPendingDecision(null)}
      />

      <ConfirmDialog
        isOpen={confirmCloseMonth}
        title="Fechar Liga do Mês Atual"
        description="Esta ação grava um snapshot imutável com as medalhas oficiais (Ferro a Ametista) para todos os estudantes elegíveis do mês atual."
        confirmLabel="Fechar e Consolidar Medalhas"
        variant="primary"
        onConfirm={handleCloseMonth}
        onClose={() => setConfirmCloseMonth(false)}
      />
    </div>
  );
}
