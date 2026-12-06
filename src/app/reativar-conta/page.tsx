'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { RotateCcw, ShieldAlert, CheckCircle2, AlertCircle, Loader2, LogOut, MessageCircle } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { LEGAL_ENTITY, buildWhatsAppUrl } from '@/config/legal';

interface DeletionStatus {
  pendingDeletion: boolean;
  expired?: boolean;
  deletedAt?: string | null;
  deletionScheduledFor?: string | null;
}

function ReactivateContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { logout } = useAuth();
  const [token] = useState(() => searchParams.get('token')?.trim() || '');

  useEffect(() => {
    if (token && typeof window !== 'undefined' && window.location.search.includes('token=')) {
      window.history.replaceState({}, document.title, window.location.pathname);
    }
  }, [token]);

  const [loading, setLoading] = useState(!token);
  const [submitting, setSubmitting] = useState(false);
  const [status, setStatus] = useState<DeletionStatus | null>(null);
  const [result, setResult] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (token) return;
    let active = true;
    async function checkStatus() {
      try {
        const res = await fetch('/api/account/reactivate', { cache: 'no-store' });
        if (!active) return;
        if (res.ok) {
          const data = (await res.json()) as DeletionStatus;
          setStatus(data);
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void checkStatus();
    return () => {
      active = false;
    };
  }, [token]);

  async function handleReactivate() {
    setResult(null);
    setSubmitting(true);
    try {
      const res = await fetch('/api/account/reactivate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(token ? { token } : {}),
      });
      const data = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        message?: string;
        error?: string;
      };
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Não foi possível cancelar a exclusão.');
      }
      setResult({
        type: 'success',
        text: data.message || 'Exclusão cancelada e conta reativada com sucesso!',
      });
      setTimeout(() => {
        router.push(token ? '/login' : '/dashboard');
        router.refresh();
      }, 1500);
    } catch (err) {
      setResult({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erro ao reativar conta.',
      });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleKeepDeletedAndLogout() {
    await logout();
    router.push('/');
  }

  const formattedDeadline = status?.deletionScheduledFor
    ? new Intl.DateTimeFormat('pt-BR', { dateStyle: 'long' }).format(new Date(status.deletionScheduledFor))
    : null;

  const whatsappUrl = buildWhatsAppUrl(
    LEGAL_ENTITY.whatsappSupportNumber,
    'Olá! Preciso de ajuda com reativação de conta ou validação de período Premium remanescente no Hippocampus.'
  );

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-[#09090b] text-zinc-800 dark:text-zinc-200 flex items-center justify-center p-4">
      <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#121215] border border-zinc-200 dark:border-zinc-800 shadow-lg p-6 sm:p-8 space-y-6">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
              Conta Pendente de Exclusão
            </span>
            <h1 className="text-xl font-extrabold text-zinc-900 dark:text-white tracking-tight">
              Deseja cancelar a exclusão e reativar sua conta?
            </h1>
          </div>
        </div>

        {loading ? (
          <div className="flex items-center gap-2 text-xs text-zinc-500 py-4">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Verificando status da sua conta...</span>
          </div>
        ) : (
          <div className="space-y-4 text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
            {token ? (
              <p>
                Você acessou o link de cancelamento de exclusão enviado ao seu e-mail. Clique no botão abaixo para
                cancelar o pedido de exclusão e restaurar o acesso normal à sua conta e a todo o seu histórico.
              </p>
            ) : status?.pendingDeletion ? (
              <p>
                Sua conta está marcada para exclusão definitiva
                {formattedDeadline ? (
                  <>
                    {' '}
                    em <strong>{formattedDeadline}</strong>
                  </>
                ) : null}
                . Enquanto estamos dentro da janela de reversão de 30 dias, todo o seu histórico permanece intacto.
              </p>
            ) : (
              <p>
                Não identificamos uma solicitação de exclusão pendente para esta sessão. Se sua conta já estiver ativa,
                você pode voltar normalmente para o painel.
              </p>
            )}

            {result && (
              <div
                className={`p-3.5 rounded-xl border text-xs flex items-start gap-2.5 ${
                  result.type === 'success'
                    ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                    : 'bg-rose-500/10 border-rose-500/20 text-rose-700 dark:text-rose-300'
                }`}
              >
                {result.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                )}
                <span>{result.text}</span>
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
              <button
                type="button"
                disabled={submitting || status?.expired}
                onClick={handleReactivate}
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[var(--primary-color)] hover:bg-[var(--primary-hover)] text-[var(--primary-contrast)] text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
              >
                {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <RotateCcw className="w-4 h-4" />}
                <span>{submitting ? 'Reativando...' : 'Sim, cancelar exclusão e reativar'}</span>
              </button>

              {!token && (
                <button
                  type="button"
                  onClick={handleKeepDeletedAndLogout}
                  className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-200 text-xs font-semibold transition-colors cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Manter exclusão e sair</span>
                </button>
              )}
            </div>

            <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200/80 dark:border-zinc-800 text-[11px] text-zinc-500 dark:text-zinc-400 space-y-2">
              <p>
                Caso sua exclusão definitiva já tenha sido concluída e ainda reste período Premium vigente, entre em
                contato pelo WhatsApp oficial com seu comprovante de pagamento e dados pessoais.
              </p>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 font-bold text-emerald-600 dark:text-emerald-400 hover:underline"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>WhatsApp Suporte ({LEGAL_ENTITY.whatsappSupportDisplay})</span>
                </a>
                <Link href="/" className="font-semibold text-[var(--primary-color)] hover:underline">
                  Voltar ao início
                </Link>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function ReativarContaPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-zinc-50 dark:bg-[#09090b] text-xs text-zinc-500">
          Carregando...
        </div>
      }
    >
      <ReactivateContent />
    </Suspense>
  );
}
