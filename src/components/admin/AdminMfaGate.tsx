'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertCircle, Check, Copy, KeyRound, Lock, ShieldCheck } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { HippocampusLoading } from '@/components/HippocampusLoading';

type GateStatus = 'checking' | 'verified' | 'challenge' | 'reauth' | 'enroll' | 'error';

interface EnrollmentData {
  factorId: string;
  qrCode: string;
  secret: string;
}

export function AdminMfaGate({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [status, setStatus] = useState<GateStatus>('checking');
  const [factorId, setFactorId] = useState<string>('');
  const [enrollment, setEnrollment] = useState<EnrollmentData | null>(null);
  const [reauthEmail, setReauthEmail] = useState<string | null>(null);
  const [reauthPassword, setReauthPassword] = useState('');
  const [code, setCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [copied, setCopied] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadMfaState = useCallback(async () => {
    const supabase = createClient();

    try {
      const { data: aalData, error: aalError } =
        await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      if (aalError) {
        setErrorMsg('Não foi possível validar o nível de segurança da sua sessão.');
        setStatus('error');
        return;
      }

      if (aalData?.currentLevel === 'aal2') {
        setStatus('verified');
        return;
      }

      const { data: factorsData, error: factorsError } = await supabase.auth.mfa.listFactors();
      if (factorsError) {
        setErrorMsg('Não foi possível consultar os fatores 2FA da sua conta.');
        setStatus('error');
        return;
      }

      const verifiedTotp = factorsData?.totp?.find((f) => f.status === 'verified');
      if (verifiedTotp) {
        setFactorId(verifiedTotp.id);
        setStatus('challenge');
        return;
      }

      // Exige reautenticação explícita (senha atual) antes de inscrever o primeiro fator 2FA (impede sequestro por sessão AAL1 comprometida)
      const { data: userData } = await supabase.auth.getUser();
      const currentUser = userData?.user;
      const providers = Array.isArray(currentUser?.app_metadata?.providers)
        ? (currentUser.app_metadata.providers as string[])
        : [];
      const hasPasswordProvider =
        providers.includes('email') ||
        Boolean(currentUser?.identities?.some((id) => id.provider === 'email'));

      if (hasPasswordProvider && currentUser?.email) {
        setReauthEmail(currentUser.email);
        setReauthPassword('');
        setStatus('reauth');
        return;
      }

      await startTotpEnrollment(supabase);
    } catch {
      setErrorMsg('Erro de conexão ao verificar a autenticação em duas etapas.');
      setStatus('error');
    }
  }, []);

  async function startTotpEnrollment(supabase: ReturnType<typeof createClient>) {
    const { data: factorsData } = await supabase.auth.mfa.listFactors();
    // Remove eventuais fatores TOTP incompletos de tentativas anteriores antes de criar um novo QR Code
    const unverifiedTotps = (factorsData?.all || []).filter(
      (f) => f.factor_type === 'totp' && f.status === 'unverified'
    );
    for (const stale of unverifiedTotps) {
      await supabase.auth.mfa.unenroll({ factorId: stale.id });
    }

    const { data: enrollData, error: enrollError } = await supabase.auth.mfa.enroll({
      factorType: 'totp',
      friendlyName: 'Hippocampus Admin 2FA',
    });

    if (enrollError || !enrollData?.totp) {
      setErrorMsg(
        'Não foi possível iniciar a configuração do 2FA. Verifique se o MFA TOTP está habilitado no Supabase Auth.'
      );
      setStatus('error');
      return;
    }

    setFactorId(enrollData.id);
    setEnrollment({
      factorId: enrollData.id,
      qrCode: enrollData.totp.qr_code,
      secret: enrollData.totp.secret,
    });
    setStatus('enroll');
  };

  const handleReauthBeforeEnroll = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reauthEmail || !reauthPassword) {
      setErrorMsg('Informe sua senha atual para confirmar sua identidade antes de ativar o 2FA.');
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    const supabase = createClient();
    try {
      const { error: signInErr } = await supabase.auth.signInWithPassword({
        email: reauthEmail,
        password: reauthPassword,
      });
      if (signInErr) {
        setErrorMsg('Senha atual incorreta. Verifique e tente novamente.');
        setReauthPassword('');
        return;
      }
      setReauthPassword('');
      await startTotpEnrollment(supabase);
    } catch {
      setErrorMsg('Falha ao reautenticar sua sessão. Tente novamente.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRetryMfaState = useCallback(() => {
    setStatus('checking');
    setErrorMsg(null);
    void loadMfaState();
  }, [loadMfaState]);

  useEffect(() => {
    let active = true;
    void (async () => {
      if (active) await loadMfaState();
    })();
    return () => {
      active = false;
    };
  }, [loadMfaState]);

  const handleVerifyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = code.replace(/\D/g, '').trim();
    if (cleanCode.length !== 6) {
      setErrorMsg('Digite o código de 6 dígitos exibido no seu aplicativo autenticador.');
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    const supabase = createClient();

    try {
      const targetFactorId = enrollment?.factorId || factorId;
      const { error } = await supabase.auth.mfa.challengeAndVerify({
        factorId: targetFactorId,
        code: cleanCode,
      });

      if (error) {
        setErrorMsg('Código inválido ou expirado. Confira o código atual de 6 dígitos e tente novamente.');
        setCode('');
        return;
      }

      setStatus('verified');
    } catch {
      setErrorMsg('Falha inesperada ao validar o código 2FA. Tente novamente.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopySecret = async () => {
    if (!enrollment?.secret) return;
    try {
      await navigator.clipboard.writeText(enrollment.secret);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard indisponível
    }
  };

  if (status === 'verified') {
    return <>{children}</>;
  }

  if (status === 'checking') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--bg-page)] text-[var(--foreground)]">
        <HippocampusLoading size="md" message="Validando autenticação em duas etapas..." fullScreen={false} />
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-[var(--bg-page)] text-[var(--foreground)]">
      <div className="w-full max-w-md rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-[var(--bg-card)] p-6 shadow-sm space-y-5">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div>
            <h1 className="text-base font-bold text-[var(--foreground)]">
              {status === 'reauth'
                ? 'Confirme sua senha para ativar o 2FA'
                : status === 'enroll'
                  ? 'Ativar Verificação em Duas Etapas (2FA)'
                  : 'Verificação Administrativa (2FA)'}
            </h1>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
              {status === 'reauth'
                ? 'Por segurança, confirme sua senha atual antes de vincular um novo aplicativo autenticador à sua conta administrativa.'
                : status === 'enroll'
                  ? 'O acesso ao painel administrativo exige 2FA obrigatório. Escaneie o QR Code no Google Authenticator, Authy ou 1Password.'
                  : 'Informe o código de 6 dígitos gerado pelo seu aplicativo autenticador para liberar o painel.'}
            </p>
          </div>
        </div>

        {status === 'error' && (
          <div className="space-y-3">
            <div className="flex items-start gap-2 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 p-3 text-xs text-rose-700 dark:text-rose-300">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg || 'Não foi possível concluir a verificação 2FA.'}</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleRetryMfaState}
                className="flex-1 py-2.5 px-4 rounded-xl text-xs font-bold bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 cursor-pointer"
              >
                Tentar novamente
              </button>
              <button
                type="button"
                onClick={() => router.replace('/dashboard')}
                className="py-2.5 px-4 rounded-xl text-xs font-semibold border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 cursor-pointer"
              >
                Voltar
              </button>
            </div>
          </div>
        )}

        {status === 'reauth' && (
          <form onSubmit={handleReauthBeforeEnroll} className="space-y-4">
            <div>
              <label
                htmlFor="admin-mfa-reauth-password"
                className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5"
              >
                Senha atual
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="admin-mfa-reauth-password"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={reauthPassword}
                  onChange={(e) => setReauthPassword(e.target.value)}
                  placeholder="Digite sua senha atual"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-sm text-[var(--foreground)] focus:outline-hidden focus:ring-2 focus:ring-zinc-400"
                />
              </div>
            </div>

            {errorMsg && (
              <div className="flex items-start gap-2 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 p-3 text-xs text-rose-700 dark:text-rose-300">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div className="flex items-center gap-2 pt-1">
              <button
                type="submit"
                disabled={submitting || !reauthPassword}
                className="flex-1 py-2.5 px-4 rounded-xl text-xs font-bold bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 disabled:opacity-50 cursor-pointer"
              >
                {submitting ? 'Validando...' : 'Continuar para ativação do 2FA'}
              </button>
              <button
                type="button"
                onClick={() => router.replace('/dashboard')}
                className="py-2.5 px-4 rounded-xl text-xs font-semibold border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 cursor-pointer"
              >
                Sair
              </button>
            </div>
          </form>
        )}

        {(status === 'enroll' || status === 'challenge') && (
          <form onSubmit={handleVerifyCode} className="space-y-4">
            {status === 'enroll' && enrollment && (
              <div className="space-y-3">
                <div className="flex justify-center p-3 rounded-xl bg-white border border-zinc-200">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={enrollment.qrCode}
                    alt="QR Code para configuração do autenticador 2FA"
                    className="w-44 h-44"
                  />
                </div>
                <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/70 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 flex items-center gap-1.5">
                      <KeyRound className="w-3.5 h-3.5" />
                      Chave manual (se preferir digitar)
                    </span>
                    <button
                      type="button"
                      onClick={handleCopySecret}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-zinc-700 dark:text-zinc-300 hover:underline cursor-pointer"
                    >
                      {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                      {copied ? 'Copiado' : 'Copiar'}
                    </button>
                  </div>
                  <p className="mt-1.5 font-mono text-xs break-all text-[var(--foreground)] select-all">
                    {enrollment.secret}
                  </p>
                </div>
              </div>
            )}

            <div>
              <label
                htmlFor="admin-mfa-code"
                className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5"
              >
                Código de 6 dígitos
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="admin-mfa-code"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  required
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="000000"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-center font-mono text-base tracking-[0.35em] tabular-nums text-[var(--foreground)] focus:outline-hidden focus:ring-2 focus:ring-zinc-400"
                />
              </div>
            </div>

            {errorMsg && (
              <div className="flex items-start gap-2 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 p-3 text-xs text-rose-700 dark:text-rose-300">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div className="flex items-center gap-2 pt-1">
              <button
                type="submit"
                disabled={submitting || code.length !== 6}
                className="flex-1 py-2.5 px-4 rounded-xl text-xs font-bold bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 disabled:opacity-50 cursor-pointer"
              >
                {submitting ? 'Verificando...' : 'Confirmar código 2FA'}
              </button>
              <button
                type="button"
                onClick={() => router.replace('/dashboard')}
                className="py-2.5 px-4 rounded-xl text-xs font-semibold border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 cursor-pointer"
              >
                Sair
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
