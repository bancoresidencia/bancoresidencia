'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertCircle, CheckCircle2, Eye, EyeOff, Loader2, Lock } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { Logo } from '@/components/Logo';
import { validatePasswordRequirements } from '@/utils/security';

export default function ResetPasswordPage() {
  const router = useRouter();
  const [checkingSession, setCheckingSession] = useState(true);
  const [hasSession, setHasSession] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const supabase = createClient();

    void supabase.auth.getUser().then(({ data }) => {
      if (!active) return;
      setHasSession(Boolean(data.user));
      setCheckingSession(false);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (event === 'PASSWORD_RECOVERY' || session?.user) {
        setHasSession(true);
        setCheckingSession(false);
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const validation = validatePasswordRequirements(newPassword);
    if (!validation.isValid) {
      setErrorMsg(
        validation.errorMessage ||
          'A nova senha deve conter no mínimo 10 caracteres, letras maiúsculas e minúsculas, um número e um símbolo.'
      );
      return;
    }

    if (newPassword !== confirmPassword) {
      setErrorMsg('As senhas digitadas não coincidem.');
      return;
    }

    setSubmitting(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) {
        setErrorMsg('Não foi possível redefinir sua senha. Solicite um novo link de recuperação.');
        return;
      }

      // Revoga todas as outras sessões ativas em outros dispositivos
      await supabase.auth.signOut({ scope: 'others' }).catch(() => {});

      setNewPassword('');
      setConfirmPassword('');
      setSuccessMsg('Senha redefinida com sucesso! Outras sessões foram encerradas. Redirecionando...');
      setTimeout(() => {
        router.replace('/dashboard');
      }, 1500);
    } catch {
      setErrorMsg('Erro de conexão ao redefinir a senha. Tente novamente.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="min-h-dvh grid place-items-center bg-[var(--bg-page)] px-4 py-8 text-[var(--foreground)]">
      <section className="w-full max-w-md space-y-5 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-[var(--bg-card)] p-6 shadow-lg">
        <Logo variant="full" className="h-9 w-auto max-w-[200px]" />

        <div>
          <h1 className="text-xl font-bold">Redefinir senha</h1>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            Crie uma senha forte (mínimo 10 caracteres, maiúscula, minúscula, número e símbolo).
          </p>
        </div>

        {checkingSession ? (
          <div className="flex items-center gap-2 py-4 text-xs text-zinc-500">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>Validando link de recuperação...</span>
          </div>
        ) : !hasSession ? (
          <div className="space-y-4">
            <div className="flex items-start gap-2 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 p-3 text-xs text-rose-700 dark:text-rose-300">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>Este link de recuperação é inválido ou expirou. Solicite um novo link na tela de login.</span>
            </div>
            <Link
              href="/login"
              className="flex min-h-11 w-full items-center justify-center rounded-xl bg-[var(--primary-color)] px-4 text-sm font-semibold text-[var(--primary-contrast)] hover:bg-[var(--primary-hover)]"
            >
              Voltar para o login
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="reset-new-password" className="block text-xs font-semibold mb-1.5">
                Nova senha
              </label>
              <div className="relative">
                <Lock className="h-4 w-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="reset-new-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Digite sua nova senha"
                  className="w-full pl-10 pr-10 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-sm text-[var(--foreground)] focus:outline-hidden focus:ring-2 focus:ring-zinc-400"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 cursor-pointer"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div>
              <label htmlFor="reset-confirm-password" className="block text-xs font-semibold mb-1.5">
                Confirmar nova senha
              </label>
              <div className="relative">
                <Lock className="h-4 w-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="reset-confirm-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Repita sua nova senha"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-sm text-[var(--foreground)] focus:outline-hidden focus:ring-2 focus:ring-zinc-400"
                />
              </div>
            </div>

            {errorMsg && (
              <div className="flex items-start gap-2 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 p-3 text-xs text-rose-700 dark:text-rose-300">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            {successMsg && (
              <div className="flex items-start gap-2 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/30 p-3 text-xs text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{successMsg}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || !newPassword || !confirmPassword}
              className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[var(--primary-color)] px-4 text-sm font-semibold text-[var(--primary-contrast)] hover:bg-[var(--primary-hover)] disabled:opacity-50 cursor-pointer"
            >
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              <span>{submitting ? 'Salvando nova senha...' : 'Salvar nova senha'}</span>
            </button>
          </form>
        )}
      </section>
    </main>
  );
}
