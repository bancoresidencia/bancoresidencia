'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Download,
  Trash2,
  ShieldAlert,
  Cookie,
  CheckCircle2,
  AlertCircle,
  Loader2,
  X,
} from 'lucide-react';
import { LEGAL_ENTITY, LEGAL_VERSIONS } from '@/config/legal';
import { createClient } from '@/lib/supabase/client';

export function LgpdDataAndDeletionPanel() {
  const router = useRouter();
  const [exporting, setExporting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [confirmInput, setConfirmInput] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [requiresPasswordReauth, setRequiresPasswordReauth] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (!showDeleteModal) return;
    let active = true;
    const supabase = createClient();
    void supabase.auth.getUser().then(({ data }) => {
      if (!active) return;
      const authUser = data.user;
      const providers = Array.isArray(authUser?.app_metadata?.providers)
        ? (authUser.app_metadata.providers as string[])
        : [];
      const hasEmail =
        providers.includes('email') ||
        Boolean(authUser?.identities?.some((identity) => identity.provider === 'email'));
      setRequiresPasswordReauth(hasEmail);
    });
    return () => {
      active = false;
    };
  }, [showDeleteModal]);

  async function handleExportData() {
    setFeedback(null);
    setExporting(true);
    try {
      const res = await fetch('/api/account/export', { method: 'GET', cache: 'no-store' });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error || 'Não foi possível exportar seus dados.');
      }
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `hippocampus-dados-lgpd-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      setFeedback({
        type: 'success',
        text: 'Exportação concluída! O arquivo JSON com todos os seus dados foi baixado.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erro ao exportar dados.',
      });
    } finally {
      setExporting(false);
    }
  }

  async function handleConfirmDelete(e: React.FormEvent) {
    e.preventDefault();
    if (confirmInput.trim().toUpperCase() !== 'EXCLUIR') {
      setFeedback({ type: 'error', text: 'Digite EXCLUIR para confirmar a solicitação.' });
      return;
    }
    if (requiresPasswordReauth && !currentPassword) {
      setFeedback({ type: 'error', text: 'Informe sua senha atual para confirmar a exclusão da conta.' });
      return;
    }

    setFeedback(null);
    setDeleting(true);
    try {
      const res = await fetch('/api/account/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          confirmText: confirmInput.trim().toUpperCase(),
          ...(requiresPasswordReauth ? { currentPassword } : {}),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        error?: string;
        message?: string;
      };
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Não foi possível solicitar a exclusão da conta.');
      }
      setShowDeleteModal(false);
      router.push('/?account_deleted=pending');
      router.refresh();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erro ao solicitar exclusão da conta.',
      });
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-5">
      {feedback && (
        <div
          className={`p-3.5 rounded-xl border text-xs flex items-start gap-2.5 ${
            feedback.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-700 dark:text-emerald-300'
              : 'bg-rose-500/10 border-rose-500/20 text-rose-700 dark:text-rose-300'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Card 1: Portabilidade e Preferências LGPD */}
      <div className="bg-white dark:bg-[var(--bg-card)] border border-zinc-200/90 dark:border-zinc-800/80 p-6 rounded-2xl shadow-xs space-y-4">
        <div className="space-y-1">
          <h2 className="text-xs font-extrabold text-zinc-900 dark:text-white uppercase tracking-wider flex items-center gap-2">
            <Download className="w-4 h-4 text-[var(--primary-color)]" />
            <span>Seus Dados Pessoais e Privacidade (LGPD)</span>
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
            Conforme o Art. 18 da LGPD, você tem direito a baixar uma cópia completa de todos os dados vinculados à sua
            conta e gerenciar suas preferências de cookies a qualquer momento.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={exporting}
            onClick={handleExportData}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-zinc-900 dark:bg-zinc-100 hover:opacity-90 text-white dark:text-zinc-900 text-xs font-bold transition-opacity cursor-pointer disabled:opacity-50"
          >
            {exporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
            <span>{exporting ? 'Gerando arquivo...' : 'Baixar todos os meus dados (JSON)'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (typeof window !== 'undefined') {
                window.dispatchEvent(new CustomEvent('hippocampus:open-cookie-settings'));
              }
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-800 dark:text-zinc-200 text-xs font-semibold transition-colors cursor-pointer"
          >
            <Cookie className="w-4 h-4 text-[var(--primary-color)]" />
            <span>Preferências de Cookies</span>
          </button>
        </div>

        <div className="flex flex-wrap gap-x-4 gap-y-1 pt-2 border-t border-zinc-100 dark:border-zinc-800/80 text-[11px] text-zinc-500 dark:text-zinc-400">
          <Link href="/privacidade" className="hover:underline text-[var(--primary-color)] font-semibold">
            Política de Privacidade
          </Link>
          <Link href="/cookies" className="hover:underline text-[var(--primary-color)] font-semibold">
            Política de Cookies
          </Link>
          <Link href="/termos" className="hover:underline text-[var(--primary-color)] font-semibold">
            Termos de Uso
          </Link>
          <Link href="/reembolso" className="hover:underline text-[var(--primary-color)] font-semibold">
            Pagamento e Reembolso
          </Link>
          <Link href="/atendimento" className="hover:underline text-[var(--primary-color)] font-semibold">
            Canais de Atendimento
          </Link>
        </div>
      </div>

      {/* Card 2: Exclusão de Conta (Soft Delete 30 dias + Hard Delete) */}
      <div className="bg-white dark:bg-[var(--bg-card)] border border-rose-200/80 dark:border-rose-900/50 p-6 rounded-2xl shadow-xs space-y-4">
        <div className="space-y-1.5">
          <h2 className="text-xs font-extrabold text-rose-600 dark:text-rose-400 uppercase tracking-wider flex items-center gap-2">
            <ShieldAlert className="w-4 h-4" />
            <span>Excluir Minha Conta</span>
          </h2>
          <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
            Ao solicitar a exclusão, sua conta é <strong>bloqueada imediatamente</strong> e todas as sessões ativas são
            encerradas. Você terá uma <strong>janela de reversão de {LEGAL_VERSIONS.deletionGraceDays} dias</strong> para
            cancelar a exclusão (fazendo login novamente ou clicando no link enviado por e-mail).
          </p>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
            Após os {LEGAL_VERSIONS.deletionGraceDays} dias, seus dados pessoais, progresso, flashcards e arquivos
            enviados serão apagados definitivamente, mantendo apenas os registros exigidos por lei (dados fiscais, logs
            de acesso por 6 meses, comprovante de aceite dos Termos/antifraude e métricas agregadas anonimizadas). Se
            ainda houver período Premium vigente ao retornar após a exclusão, entre em contato pelo WhatsApp{' '}
            <strong>{LEGAL_ENTITY.whatsappSupportDisplay}</strong> com seu comprovante de pagamento e dados pessoais.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setConfirmInput('');
            setCurrentPassword('');
            setFeedback(null);
            setShowDeleteModal(true);
          }}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition-colors cursor-pointer"
        >
          <Trash2 className="w-4 h-4" />
          <span>Solicitar Exclusão da Conta</span>
        </button>
      </div>

      {showDeleteModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Confirmar exclusão da conta"
          className="fixed inset-0 z-[100] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <form
            onSubmit={handleConfirmDelete}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-[#121215] border border-zinc-200 dark:border-zinc-800 shadow-2xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-extrabold text-zinc-900 dark:text-white flex items-center gap-2">
                <Trash2 className="w-5 h-5 text-rose-500" />
                <span>Confirmar exclusão de conta</span>
              </h3>
              <button
                type="button"
                aria-label="Fechar"
                onClick={() => setShowDeleteModal(false)}
                className="p-1.5 rounded-lg text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2 text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
              <p>
                Sua conta será bloqueada imediatamente e excluída definitivamente em{' '}
                <strong>{LEGAL_VERSIONS.deletionGraceDays} dias</strong>. Durante esse período, você poderá cancelar a
                exclusão fazendo login novamente ou pelo link enviado ao seu e-mail.
              </p>
              <p>
                Digite <strong>EXCLUIR</strong> abaixo para confirmar:
              </p>
            </div>

            <input
              type="text"
              value={confirmInput}
              onChange={(e) => setConfirmInput(e.target.value)}
              placeholder="Digite EXCLUIR"
              autoComplete="off"
              className="w-full px-3.5 py-2.5 text-xs bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-xl text-zinc-900 dark:text-white focus:outline-hidden focus:border-rose-500"
            />

            {requiresPasswordReauth && (
              <div className="space-y-1.5">
                <label
                  htmlFor="delete-account-current-password"
                  className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300"
                >
                  Confirme sua senha atual
                </label>
                <input
                  id="delete-account-current-password"
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Digite sua senha atual"
                  autoComplete="current-password"
                  required
                  className="w-full px-3.5 py-2.5 text-xs bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-xl text-zinc-900 dark:text-white focus:outline-hidden focus:border-rose-500"
                />
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowDeleteModal(false)}
                className="px-4 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 text-xs font-semibold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={
                  deleting ||
                  confirmInput.trim().toUpperCase() !== 'EXCLUIR' ||
                  (requiresPasswordReauth && !currentPassword)
                }
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {deleting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                <span>{deleting ? 'Processando...' : 'Excluir minha conta'}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
