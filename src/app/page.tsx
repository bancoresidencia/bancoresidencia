'use client';

import { Suspense, useCallback, useEffect, useRef, useState, type SyntheticEvent } from 'react';
import dynamic from 'next/dynamic';
import { useRouter, useSearchParams } from 'next/navigation';
import { HippocampusLoading } from '@/components/HippocampusLoading';
import { HippocampusStartupStatus } from '@/components/HippocampusStartupStatus';
import { LandingPage } from '@/components/LandingPage';
import { isPlanId, type PlanId } from '@/config/plans';
import { useAuth, hasSupabaseAuthCookie } from '@/context/AuthContext';
import { captureReferralFromUrl } from '@/utils/referralCapture';
import { useOverlayDismiss } from '@/hooks/useOverlayDismiss';

const loadAuthScreen = () => import('@/components/AuthScreen').then((module) => module.AuthScreen);

const AuthScreen = dynamic(loadAuthScreen,
  { loading: () => <HippocampusLoading fullScreen={false} size="md" /> }
);

function warmAuthScreen(event: SyntheticEvent) {
  if (event.target instanceof Element && event.target.closest('[data-landing-auth]')) {
    void loadAuthScreen().catch(() => {});
  }
}

type AuthMode = 'login' | 'register';
type AuthRequest = { mode: AuthMode; planTitle?: string };

const legacyRoutes = new Map([
  ['home', '/dashboard'],
  ['agenda', '/agenda'],
  ['banco', '/questoes'],
  ['caderno_erros', '/caderno-de-erros'],
  ['cadernos', '/caderno-de-erros'],
  ['flashcards', '/flashcards'],
  ['resumos', '/materiais'],
  ['materiais', '/materiais'],
  ['listas', '/listas'],
  ['provas', '/provas'],
  ['simulados', '/simulados'],
  ['stats', '/desempenho'],
  ['desempenho', '/desempenho'],
  ['ranking', '/ranking'],
  ['configuracoes', '/configuracoes'],
  ['curadoria', '/admin/curadoria'],
  ['reportes', '/admin/reportes'],
  ['auditoria_medevo', '/admin/medevo'],
]);

function readStoredPlan(): PlanId | null {
  try {
    const storedPlan = sessionStorage.getItem('pending_checkout_plan') ||
      localStorage.getItem('pending_checkout_plan');
    return isPlanId(storedPlan) ? storedPlan : null;
  } catch {
    return null;
  }
}

function HomeNavigation({
  onAuthRequest,
}: {
  onAuthRequest: (request: AuthRequest) => void;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, isAuthenticated } = useAuth();
  const isSignedIn = Boolean(isAuthenticated && user);

  useEffect(() => {
    void captureReferralFromUrl(searchParams);
  }, [searchParams]);

  useEffect(() => {
    const legacyRoute = legacyRoutes.get(searchParams.get('tab') ?? '');
    if (!legacyRoute) return;

    const query = searchParams.get('q') || searchParams.get('search');
    router.replace(query && legacyRoute === '/questoes'
      ? '/questoes?search=' + encodeURIComponent(query)
      : legacyRoute);
  }, [router, searchParams]);

  useEffect(() => {
    if (isSignedIn || legacyRoutes.has(searchParams.get('tab') ?? '')) return;

    const authParam = searchParams.get('auth') || searchParams.get('mode');
    if (searchParams.get('login') === '1' || authParam === 'login') {
      onAuthRequest({ mode: 'login' });
      return;
    }
    if (authParam === 'register') {
      onAuthRequest({ mode: 'register' });
      return;
    }

    const planParam = searchParams.get('plan');
    const plan = isPlanId(planParam) ? planParam : readStoredPlan();
    if (plan && (searchParams.get('checkout') === '1' || planParam)) {
      onAuthRequest({ mode: 'register', planTitle: plan });
    }
  }, [isSignedIn, onAuthRequest, searchParams]);

  return null;
}

export default function RootHomePage() {
  const { user, isAuthenticated, isLoading } = useAuth();
  const [authModal, setAuthModal] = useState<AuthRequest | null>(null);
  const [showRedirectFallback, setShowRedirectFallback] = useState(false);
  const hasTriggeredRedirectRef = useRef(false);
  const isSignedIn = Boolean(isAuthenticated && user);

  // Redirecionamento determinístico fora de <Suspense>: sempre alinhado à mesma condição
  // que exibe "Preparando seu ambiente...", eliminando qualquer travamento por isLoading.
  useEffect(() => {
    if (!isSignedIn) {
      hasTriggeredRedirectRef.current = false;
      return;
    }

    if (typeof window === 'undefined') return;
    const tabParam = new URLSearchParams(window.location.search).get('tab') ?? '';
    if (legacyRoutes.has(tabParam)) return;

    try {
      sessionStorage.removeItem('pending_checkout_plan');
      localStorage.removeItem('pending_checkout_plan');
    } catch { }

    if (!hasTriggeredRedirectRef.current && hasSupabaseAuthCookie()) {
      hasTriggeredRedirectRef.current = true;
      window.location.replace('/dashboard');
    }

    // Watchdog de segurança: caso o navegador retenha a página > 3s, oferece ação manual imediata
    const fallbackTimer = window.setTimeout(() => {
      setShowRedirectFallback(true);
    }, 3000);

    return () => {
      window.clearTimeout(fallbackTimer);
    };
  }, [isSignedIn]);

  const handleOpenAuth = useCallback((mode: AuthMode = 'login', planTitle?: string) => {
    setAuthModal({ mode, planTitle });
  }, []);

  const handleCloseAuth = useCallback(() => {
    setAuthModal(null);
    if (typeof window !== 'undefined') {
      try {
        const url = new URL(window.location.href);
        if (url.searchParams.has('checkout') || url.searchParams.has('login') || url.searchParams.has('auth') || url.searchParams.has('plan')) {
          url.searchParams.delete('checkout');
          url.searchParams.delete('login');
          url.searchParams.delete('auth');
          url.searchParams.delete('plan');
          window.history.replaceState({}, '', url.pathname + (url.search ? url.search : ''));
        }
      } catch {}
    }
  }, []);

  const handleDemoLogin = useCallback(() => handleOpenAuth('login'), [handleOpenAuth]);

  // enableHistory: false evita window.history.back() no fechamento do modal abortar window.location.replace('/dashboard')
  useOverlayDismiss({ isOpen: Boolean(authModal), onClose: handleCloseAuth, enableHistory: false });

  return (
    <>
      <Suspense fallback={null}>
        <HomeNavigation onAuthRequest={setAuthModal} />
      </Suspense>

      {isSignedIn ? (
        <div className="relative flex min-h-dvh flex-1 flex-col bg-[#09090b]">
          <HippocampusStartupStatus message="Preparando seu ambiente..." />
          {showRedirectFallback && (
            <div className="fixed inset-x-0 bottom-10 z-20 flex flex-col items-center gap-3 px-4">
              <a
                href="/dashboard"
                className="rounded-xl bg-white px-5 py-2.5 text-xs font-semibold text-zinc-900 shadow-sm transition-colors hover:bg-zinc-200"
              >
                Continuar para o Dashboard
              </a>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="text-xs font-medium text-zinc-400 underline-offset-4 hover:text-zinc-200 hover:underline cursor-pointer"
              >
                Recarregar sessão
              </button>
            </div>
          )}
        </div>
      ) : (
        <div
          className="min-h-screen bg-[var(--bg-page)] text-[var(--foreground)] flex flex-col font-inter"
          data-hippo-startup-pending={isLoading || undefined}
          style={{ fontFamily: 'var(--font-inter), "Inter", sans-serif' }}
          onPointerOver={warmAuthScreen}
          onPointerDownCapture={warmAuthScreen}
          onFocusCapture={warmAuthScreen}
        >
          <LandingPage onOpenAuth={handleOpenAuth} onLoginDemo={handleDemoLogin} />

          {authModal && (
            <div
              role="dialog"
              aria-modal="true"
              className="fixed inset-0 z-50 flex justify-center items-start sm:items-center p-3 sm:p-5 bg-zinc-950/70 backdrop-blur-xs overflow-y-auto animate-fadeIn cursor-pointer"
              onClick={(e) => {
                if (e.target === e.currentTarget) handleCloseAuth();
              }}
            >
              <div className="w-full max-w-xl sm:max-w-[620px] my-auto py-3 sm:py-6 cursor-default">
                <AuthScreen
                  key={authModal.mode + '-' + (authModal.planTitle || 'default')}
                  initialMode={authModal.mode}
                  selectedPlanTitle={authModal.planTitle}
                  onClose={handleCloseAuth}
                  onSuccess={() => {
                    try {
                      sessionStorage.removeItem('pending_checkout_plan');
                      localStorage.removeItem('pending_checkout_plan');
                    } catch { }
                    if (!hasTriggeredRedirectRef.current) {
                      hasTriggeredRedirectRef.current = true;
                      window.location.replace('/dashboard');
                    }
                  }}
                />
              </div>
            </div>
          )}
        </div>
      )}
    </>
  );
}
