'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/context/ThemeContext';
import { createClient } from '@/lib/supabase/client';
import { Logo } from '@/components/Logo';
import { EmailConfirmationPending } from '@/components/EmailConfirmationPending';
import { validatePasswordRequirements } from '@/utils/security';
import { BackArrowButton } from '@/components/ui/BackArrowButton';
import {
  Mail,
  Lock,
  User,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  Layers,
  ArrowRight,
  ShieldCheck
} from 'lucide-react';

interface AuthScreenProps {
  onSuccess?: (planTitle?: string, isNewRegister?: boolean) => void;
  initialMode?: 'login' | 'register';
  onClose?: () => void;
  selectedPlanTitle?: string;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({
  onSuccess,
  initialMode = 'login',
  onClose,
  selectedPlanTitle
}) => {
  const { login, loginWithGoogle, register } = useAuth();
  const { accentConfig } = useTheme();

  const planDisplayName = selectedPlanTitle === 'monthly' ? 'Plano Mensal'
    : selectedPlanTitle === 'semiannual' ? 'Plano Semestral'
      : selectedPlanTitle === 'annual' ? 'Plano Anual'
        : selectedPlanTitle === 'biennial' ? 'Plano Bienal'
          : selectedPlanTitle;

  // 'login' | 'register' | 'forgot'
  const [mode, setMode] = useState<'login' | 'register' | 'forgot'>(initialMode);

  // Sincroniza dinamicamente se a prop initialMode mudar
  useEffect(() => {
    if (initialMode) {
      setMode(initialMode);
    }
  }, [initialMode]);

  // Form States
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Register Fields
  const [name, setName] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isOver18, setIsOver18] = useState(true);
  const [acceptedTerms, setAcceptedTerms] = useState(true);

  // UI States
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [confirmationEmail, setConfirmationEmail] = useState<string | null>(null);

  const resetMessages = () => {
    setErrorMsg(null);
    setSuccessMsg(null);
  };

  const requestEmailConfirmation = (address: string) => {
    setPassword('');
    setConfirmPassword('');
    setConfirmationEmail(address);
  };

  const handleToggleMode = (newMode: 'login' | 'register' | 'forgot') => {
    setMode(newMode);
    setConfirmPassword('');
    setShowConfirmPassword(false);
    resetMessages();
  };

  const handleForgotPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();
    const cleanEmail = email.trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setErrorMsg('Informe o e-mail da sua conta para receber o link de recuperação.');
      return;
    }
    setLoading(true);
    try {
      const supabase = createClient();
      const redirectTo =
        typeof window !== 'undefined'
          ? `${window.location.origin}/auth/callback?next=/configuracoes`
          : undefined;
      const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, { redirectTo });
      if (error) {
        setErrorMsg('Não foi possível enviar o link agora. Verifique o e-mail informado e tente novamente.');
      } else {
        setSuccessMsg('Se o e-mail estiver cadastrado, enviamos o link de redefinição para sua caixa de entrada.');
      }
    } catch {
      setErrorMsg('Falha de conexão ao solicitar redefinição de senha.');
    } finally {
      setLoading(false);
    }
  };

  // Avaliação de Força da Senha
  const getPasswordStrength = (pass: string) => {
    if (!pass) return { score: 0, label: '', color: 'bg-zinc-200 dark:bg-zinc-700' };
    let score = 0;
    if (pass.length >= 10) score++;
    if (pass.length >= 14) score++;
    if (/[A-Z]/.test(pass) && /[a-z]/.test(pass)) score++;
    if (/[0-9]/.test(pass)) score++;
    if (/[^A-Za-z0-9]/.test(pass)) score++;

    if (score <= 2 || pass.length < 10) return { score: 1, label: 'Fraca', color: 'bg-rose-500' };
    if (score <= 4) return { score: 2, label: 'Boa', color: 'bg-amber-500' };
    return { score: 3, label: 'Forte', color: 'bg-emerald-500' };
  };

  const passwordStrength = getPasswordStrength(password);
  const passwordValidation = validatePasswordRequirements(password);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();

    if (!email.trim() || !password) {
      setErrorMsg('Por favor, preencha o e-mail e a senha.');
      return;
    }

    setLoading(true);
    try {
      const res = await login(email, password);
      if (res.status === 'authenticated') {
        setSuccessMsg('Login realizado com sucesso! Redirecionando...');
        if (onSuccess) setTimeout(() => onSuccess(selectedPlanTitle), 500);
      } else if (res.status === 'confirmation-required') {
        requestEmailConfirmation(res.email);
      } else {
        setErrorMsg(res.message);
      }
    } catch {
      setErrorMsg('Ocorreu um erro inesperado ao autenticar.');
    } finally {
      setLoading(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();

    if (!name.trim()) {
      setErrorMsg('Por favor, informe seu nome completo.');
      return;
    }
    if (!email.trim() || !email.includes('@')) {
      setErrorMsg('Por favor, insira um endereço de e-mail válido.');
      return;
    }
    const validation = validatePasswordRequirements(password);
    if (!validation.isValid) {
      setErrorMsg(validation.errorMessage || 'A senha deve conter no mínimo 10 caracteres, letras maiúsculas e minúsculas, um número e um símbolo.');
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg('As senhas digitadas não coincidem. Por favor, repita a mesma senha.');
      return;
    }
    if (!isOver18) {
      setErrorMsg('Você precisa declarar ser maior de idade ou possuir autorização e supervisão dos pais/responsáveis legais.');
      return;
    }
    if (!acceptedTerms) {
      setErrorMsg('Você precisa aceitar os Termos de Uso, Política de Privacidade e Política de Reembolso.');
      return;
    }

    setLoading(true);
    try {
      const res = await register({
        name: name.trim(),
        email,
        password,
        checkoutPlan: selectedPlanTitle
      });

      if (res.status === 'authenticated') {
        void fetch('/api/account/consent', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ isAdultOrSupervised: isOver18 }),
        }).catch(() => {});
        setSuccessMsg('Conta criada com sucesso! Redirecionando para a configuração do seu perfil...');
        if (onSuccess) setTimeout(() => onSuccess(selectedPlanTitle, true), 600);
      } else if (res.status === 'confirmation-required') {
        requestEmailConfirmation(res.email);
      } else {
        setErrorMsg(res.message);
      }
    } catch {
      setErrorMsg('Erro inesperado ao registrar nova conta.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSubmit = async () => {
    resetMessages();
    setGoogleLoading(true);
    try {
      const res = await loginWithGoogle();
      if (!res.success) {
        setErrorMsg(res.message || 'Falha ao autenticar com o Google.');
        setGoogleLoading(false);
      }
    } catch {
      setErrorMsg('Ocorreu um erro inesperado ao conectar com a conta Google.');
      setGoogleLoading(false);
    }
  };


  if (confirmationEmail) {
    return (
      <EmailConfirmationPending
        email={confirmationEmail}
        justRegistered={mode === 'register'}
        onEdit={() => setConfirmationEmail(null)}
        onLogin={() => {
          setConfirmationEmail(null);
          handleToggleMode('login');
        }}
        onClose={onClose}
      />
    );
  }

  return (
    <div className="w-full flex items-center justify-center">
      <div className="w-full bg-white dark:bg-[var(--bg-card)] border border-zinc-200/90 dark:border-zinc-800/80 rounded-2xl sm:rounded-2xl shadow-2xl overflow-hidden transition-all duration-300">
        {/* Cabeçalho Visual da Marca (responsivo sem overflow em 360px) */}
        <div className="relative px-4 py-3.5 sm:px-7 sm:py-5 border-b border-zinc-100 dark:border-zinc-800/80 bg-gradient-to-b from-zinc-50/80 to-transparent dark:from-zinc-900/40">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 sm:gap-3 min-w-0">
              <Logo variant="full" className="h-8.5 sm:h-11 w-auto max-w-[165px] xs:max-w-[205px] sm:max-w-[260px] shrink-0 transition-transform hover:scale-102 duration-200" glow />
              <span className="hidden xs:inline-flex text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-[var(--accent-subtle)] text-[var(--primary-color)] border border-[var(--accent-border)] self-center shrink-0">
                2026
              </span>
            </div>

            {/* Ações da Direita: Voltar com área de toque >= 40px */}
            <div className="flex items-center gap-2 shrink-0">
              {onClose && (
                <BackArrowButton
                  onClick={onClose}
                  variant="ghost"
                  title="Voltar (Esc)"
                  ariaLabel="Voltar"
                  className="w-10 h-10 sm:w-9 sm:h-9"
                />
              )}
            </div>
          </div>

          {/* Destaque do Plano Selecionado (se houver) */}
          {selectedPlanTitle && (
            <div className="mt-3 p-3 rounded-2xl bg-gradient-to-r from-[var(--primary-color)] via-emerald-500/10 to-transparent border border-[var(--accent-border)] text-xs animate-fadeIn space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-[var(--primary-color)] font-bold min-w-0">
                  <Layers className="w-4 h-4 text-[var(--primary-color)] shrink-0" />
                  <span className="truncate">Plano: <strong className="font-extrabold text-zinc-900 dark:text-white">{planDisplayName}</strong></span>
                </div>
                <span className="shrink-0 whitespace-nowrap text-[10px] font-black uppercase tracking-wider bg-[var(--primary-color)] text-white px-2 py-0.5 rounded-md">
                  100% Liberado
                </span>
              </div>
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                <span>Garantia de 7 dias com <strong>Reembolso em 1 clique</strong>.</span>
              </div>
            </div>
          )}

          {/* Abas Alternadoras: Entrar vs Criar Conta */}
          <div className="mt-3.5 sm:mt-4 flex bg-zinc-100 dark:bg-zinc-900/90 p-1 rounded-xl border border-zinc-200/80 dark:border-zinc-800">
            <button
              type="button"
              onClick={() => handleToggleMode('login')}
              className={`flex-1 min-h-[42px] py-2 sm:py-2.5 px-2 rounded-lg text-xs sm:text-sm font-bold transition-all cursor-pointer touch-manipulation flex items-center justify-center gap-1.5 sm:gap-2 whitespace-nowrap ${mode === 'login' || mode === 'forgot'
                  ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white shadow-xs'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                }`}
            >
              <Lock className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
              <span>Entrar<span className="hidden sm:inline"> na Conta</span></span>
            </button>
            <button
              type="button"
              onClick={() => handleToggleMode('register')}
              className={`flex-1 min-h-[42px] py-2 sm:py-2.5 px-2 rounded-lg text-xs sm:text-sm font-bold transition-all cursor-pointer touch-manipulation flex items-center justify-center gap-1.5 sm:gap-2 whitespace-nowrap ${mode === 'register'
                  ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white shadow-xs'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                }`}
            >
              <User className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
              <span>Criar <span className="hidden sm:inline">Nova </span>Conta</span>
            </button>
          </div>
        </div>

        {/* Corpo do Formulário */}
        <div className="p-5 sm:p-6 space-y-3.5">
          {/* Mensagens de Feedback */}
          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-300 text-xs font-semibold flex items-center gap-2 animate-fadeIn">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600 dark:text-rose-400" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 text-xs font-semibold flex items-center gap-2 animate-fadeIn">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* Botão de Autenticação Social Google */}
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={handleGoogleSubmit}
              disabled={loading || googleLoading}
              className="w-full py-2.5 sm:py-3 px-4 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900/90 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-800 dark:text-zinc-100 text-xs sm:text-sm font-semibold transition-all flex items-center justify-center gap-2.5 cursor-pointer shadow-xs hover:border-zinc-400 dark:hover:border-zinc-600 disabled:opacity-50"
            >
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.15C3.26 21.36 7.34 24 12 24z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.58H1.25C.45 8.18 0 9.99 0 12s.45 3.82 1.25 5.42l4.03-3.15z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.34 0 3.26 2.64 1.25 6.58l4.03 3.15c.95-2.83 3.6-4.98 6.72-4.98z"
                />
              </svg>
              <span>{googleLoading ? 'Redirecionando para o Google...' : 'Continuar com o Google'}</span>
            </button>

            <div className="relative">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-zinc-200 dark:border-zinc-800" />
              </div>
              <div className="relative flex justify-center text-[10px] uppercase tracking-wider font-bold">
                <span className="bg-white dark:bg-[var(--bg-card)] px-3 text-zinc-400 dark:text-zinc-500">
                  {mode === 'login' ? 'ou entre com e-mail' : 'ou cadastre com e-mail'}
                </span>
              </div>
            </div>
          </div>

          {/* ================= FORMULÁRIO DE RECUPERAÇÃO DE SENHA ================= */}
          {mode === 'forgot' ? (
            <form onSubmit={handleForgotPasswordSubmit} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-zinc-700 dark:text-zinc-300 mb-1">
                  E-mail cadastrado
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-zinc-400">
                    <Mail className="w-4 h-4" />
                  </div>
                  <input
                    type="email"
                    required
                    autoComplete="email"
                    inputMode="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Seu e-mail de acesso"
                    className="w-full pl-10 pr-4 py-3 text-base sm:text-sm bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl focus:outline-hidden text-zinc-900 dark:text-white placeholder-slate-400 transition-all"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-[46px] py-3 px-4 rounded-xl text-sm font-bold text-white shadow-md flex items-center justify-center gap-2 transition-all cursor-pointer touch-manipulation disabled:opacity-50"
                style={{
                  backgroundColor: accentConfig.primaryHex,
                  boxShadow: `0 6px 20px -3px ${accentConfig.bgRgba}`
                }}
              >
                <span>{loading ? 'Enviando link...' : 'Enviar Link de Redefinição'}</span>
                {!loading && <ArrowRight className="w-4 h-4" />}
              </button>

              <div className="flex justify-center pt-1">
                <BackArrowButton
                  onClick={() => handleToggleMode('login')}
                  title="Voltar para Entrar na Conta"
                  ariaLabel="Voltar"
                />
              </div>
            </form>
          ) : mode === 'login' ? (
            <form onSubmit={handleLoginSubmit} className="space-y-3 sm:space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-zinc-700 dark:text-zinc-300 mb-1">
                  E-mail
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-zinc-400">
                    <Mail className="w-4 h-4" />
                  </div>
                  <input
                    type="email"
                    required
                    autoComplete="email"
                    inputMode="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="E-mail"
                    className="w-full pl-10 pr-4 py-2.5 sm:py-3 text-base sm:text-sm bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl focus:outline-hidden text-zinc-900 dark:text-white placeholder-slate-400 transition-all"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-bold text-zinc-700 dark:text-zinc-300">
                    Senha
                  </label>
                  <button
                    type="button"
                    onClick={() => handleToggleMode('forgot')}
                    className="text-[11px] font-semibold text-[var(--primary-color)] hover:underline cursor-pointer touch-manipulation"
                  >
                    Esqueci minha senha
                  </button>
                </div>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-zinc-400">
                    <Lock className="w-4 h-4" />
                  </div>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Senha"
                    className="w-full pl-10 pr-11 py-2.5 sm:py-3 text-base sm:text-sm bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl focus:outline-hidden focus:ring-2 text-zinc-900 dark:text-white placeholder-slate-400 transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={showPassword ? 'Ocultar senha' : 'Exibir senha'}
                    className="absolute inset-y-0 right-0 w-11 flex items-center justify-center text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300 cursor-pointer touch-manipulation"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* Botão Entrar */}
              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-[46px] py-3 sm:py-3.5 px-4 rounded-xl text-sm font-bold text-white shadow-md flex items-center justify-center gap-2 transition-all hover:scale-[1.01] cursor-pointer touch-manipulation disabled:opacity-50 mt-1"
                style={{
                  backgroundColor: accentConfig.primaryHex,
                  boxShadow: `0 6px 20px -3px ${accentConfig.bgRgba}`
                }}
              >
                {loading ? (
                  <span>Autenticando...</span>
                ) : (
                  <>
                    <span>Entrar na Plataforma</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>
          ) : (
            /* ================= FORMULÁRIO DE REGISTRO (SIMPLIFICADO) ================= */
            <form onSubmit={handleRegisterSubmit} className="space-y-3 sm:space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-zinc-700 dark:text-zinc-300 mb-1">
                  Nome completo
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-zinc-400">
                    <User className="w-4 h-4" />
                  </div>
                  <input
                    type="text"
                    required
                    autoComplete="name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Nome completo"
                    className="w-full pl-10 pr-4 py-2.5 sm:py-3 text-base sm:text-sm bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl focus:outline-hidden text-zinc-900 dark:text-white placeholder-slate-400 transition-all"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-zinc-700 dark:text-zinc-300 mb-1">
                  E-mail
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-zinc-400">
                    <Mail className="w-4 h-4" />
                  </div>
                  <input
                    type="email"
                    required
                    autoComplete="email"
                    inputMode="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="E-mail"
                    className="w-full pl-10 pr-4 py-2.5 sm:py-3 text-base sm:text-sm bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl focus:outline-hidden text-zinc-900 dark:text-white placeholder-slate-400 transition-all"
                  />
                </div>
              </div>

              {/* Senha e Repita a senha lado a lado no desktop */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-3.5">
                <div>
                  <label className="block text-xs font-bold text-zinc-700 dark:text-zinc-300 mb-1">
                    Senha
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-zinc-400">
                      <Lock className="w-4 h-4" />
                    </div>
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      autoComplete="new-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Senha"
                      className="w-full pl-10 pr-11 py-2.5 sm:py-3 text-base sm:text-sm bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl focus:outline-hidden text-zinc-900 dark:text-white placeholder-slate-400 transition-all"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute inset-y-0 right-0 w-11 flex items-center justify-center text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300 cursor-pointer touch-manipulation"
                      title={showPassword ? "Ocultar senha" : "Exibir senha"}
                      aria-label={showPassword ? "Ocultar senha" : "Exibir senha"}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {/* Repita a Senha */}
                <div>
                  <label className="block text-xs font-bold text-zinc-700 dark:text-zinc-300 mb-1">
                    Repita a senha
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-zinc-400">
                      <Lock className="w-4 h-4" />
                    </div>
                    <input
                      type={showConfirmPassword ? 'text' : 'password'}
                      required
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Repita a senha"
                      className="w-full pl-10 pr-11 py-2.5 sm:py-3 text-base sm:text-sm bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl focus:outline-hidden focus:ring-2 text-zinc-900 dark:text-white placeholder-slate-400 transition-all"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                      className="absolute inset-y-0 right-0 w-11 flex items-center justify-center text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300 cursor-pointer touch-manipulation"
                      title={showConfirmPassword ? "Ocultar senha" : "Exibir senha"}
                      aria-label={showConfirmPassword ? "Ocultar senha" : "Exibir senha"}
                    >
                      {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              </div>

              {password && (
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <div className="flex-1 h-1.5 rounded-full bg-zinc-200 dark:bg-zinc-700 overflow-hidden">
                      <div
                        className={`h-full ${passwordStrength.color} transition-all duration-300`}
                        style={{ width: `${(passwordStrength.score / 3) * 100}%` }}
                      />
                    </div>
                    <span className="text-[10px] font-bold text-zinc-500">
                      {passwordStrength.label}
                    </span>
                  </div>
                  <p
                    className={`text-[10px] transition-colors ${password && !passwordValidation.isValid
                        ? 'text-amber-600 dark:text-amber-400 font-medium'
                        : 'text-emerald-600 dark:text-emerald-400 font-medium'
                      }`}
                  >
                    {password && passwordValidation.isValid ? (
                      <span>✓ Senha forte e segura</span>
                    ) : (
                      <span>Mínimo 10 caracteres, contendo maiúscula, minúscula, número e símbolo especial.</span>
                    )}
                  </p>
                </div>
              )}

              {/* Checkboxes de Maioridade e Termos de Uso */}
              <div className="space-y-2 pt-1.5 border-t border-zinc-100 dark:border-zinc-800/80">
                <label className="flex items-start gap-2.5 cursor-pointer text-[11px] sm:text-xs text-zinc-600 dark:text-zinc-300 touch-manipulation py-0.5">
                  <input
                    type="checkbox"
                    checked={isOver18}
                    onChange={(e) => setIsOver18(e.target.checked)}
                    className="w-4 h-4 rounded text-[var(--primary-color)] focus:ring-[var(--primary-color)]/30 border-zinc-300 dark:border-zinc-700 dark:bg-zinc-900 cursor-pointer mt-0.5 shrink-0"
                  />
                  <span>
                    Declaro ser maior de idade ou, se menor, possuir autorização e supervisão de meus pais ou responsáveis legais
                  </span>
                </label>

                <label className="flex items-start gap-2.5 cursor-pointer text-[11px] sm:text-xs text-zinc-600 dark:text-zinc-300 touch-manipulation py-0.5">
                  <input
                    type="checkbox"
                    checked={acceptedTerms}
                    onChange={(e) => setAcceptedTerms(e.target.checked)}
                    className="w-4 h-4 rounded text-[var(--primary-color)] focus:ring-[var(--primary-color)]/30 border-zinc-300 dark:border-zinc-700 dark:bg-zinc-900 cursor-pointer mt-0.5 shrink-0"
                  />
                  <span>
                    Concordo com os{' '}
                    <Link
                      href="/termos"
                      target="_blank"
                      onClick={(e) => e.stopPropagation()}
                      className="font-bold underline text-[var(--primary-color)]"
                    >
                      Termos de Uso
                    </Link>
                    ,{' '}
                    <Link
                      href="/privacidade"
                      target="_blank"
                      onClick={(e) => e.stopPropagation()}
                      className="font-bold underline text-[var(--primary-color)]"
                    >
                      Política de Privacidade
                    </Link>{' '}
                    e{' '}
                    <Link
                      href="/reembolso"
                      target="_blank"
                      onClick={(e) => e.stopPropagation()}
                      className="font-bold underline text-[var(--primary-color)]"
                    >
                      Política de Reembolso
                    </Link>
                  </span>
                </label>
              </div>

              {/* Botão Cadastrar */}
              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 sm:py-3.5 px-4 rounded-xl text-sm font-bold text-white shadow-md flex items-center justify-center gap-2 transition-all hover:scale-[1.01] cursor-pointer disabled:opacity-50 mt-1"
                style={{
                  backgroundColor: accentConfig.primaryHex,
                  boxShadow: `0 6px 20px -3px ${accentConfig.bgRgba}`
                }}
              >
                {loading ? (
                  <span>Criando Conta...</span>
                ) : (
                  <>
                    <span>Criar Conta</span>
                    <Layers className="w-4 h-4" />
                  </>
                )}
              </button>

              {/* Alternador rápido para Login */}
              <div className="text-center pt-0.5">
                <button
                  type="button"
                  onClick={() => handleToggleMode('login')}
                  className="text-xs text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 transition-colors cursor-pointer"
                >
                  Já tem uma conta? <strong className="font-bold text-[var(--primary-color)]">Entrar na Conta</strong>
                </button>
              </div>
            </form>
          )}

        </div>
      </div>
    </div>
  );
};
