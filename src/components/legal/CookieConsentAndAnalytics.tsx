'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import Script from 'next/script';
import { usePathname } from 'next/navigation';
import { Cookie, Settings2, X, Check } from 'lucide-react';
import { LEGAL_VERSIONS } from '@/config/legal';

const CONSENT_STORAGE_KEY = 'hippocampus_cookie_consent_v1';

export interface CookieConsentState {
  essential: true;
  analytics: boolean;
  marketing: boolean;
  version: string;
  updatedAt: string;
}

const GTM_ID = (process.env.NEXT_PUBLIC_GTM_ID || 'GTM-FVTFP67T').trim();
const GA_MEASUREMENT_ID = (process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID || '').trim();
const META_PIXEL_ID = (process.env.NEXT_PUBLIC_META_PIXEL_ID || '').trim();

const SAFE_GTM_ID_REGEX = /^GTM-[A-Z0-9]{4,20}$/;
const SAFE_GA_ID_REGEX = /^G-[A-Z0-9]{6,20}$/;
const SAFE_PIXEL_ID_REGEX = /^\d{6,24}$/;

function readStoredConsent(): CookieConsentState | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(CONSENT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CookieConsentState>;
    if (typeof parsed.analytics !== 'boolean' || typeof parsed.marketing !== 'boolean') {
      return null;
    }
    return {
      essential: true,
      analytics: parsed.analytics,
      marketing: parsed.marketing,
      version: typeof parsed.version === 'string' ? parsed.version : LEGAL_VERSIONS.cookies,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

function saveConsent(analytics: boolean, marketing: boolean): CookieConsentState {
  const next: CookieConsentState = {
    essential: true,
    analytics,
    marketing,
    version: LEGAL_VERSIONS.cookies,
    updatedAt: new Date().toISOString(),
  };
  try {
    localStorage.setItem(CONSENT_STORAGE_KEY, JSON.stringify(next));
    const win = window as unknown as { dataLayer?: unknown[] };
    if (Array.isArray(win.dataLayer)) {
      win.dataLayer.push([
        'consent',
        'update',
        {
          analytics_storage: analytics ? 'granted' : 'denied',
          ad_storage: marketing ? 'granted' : 'denied',
          ad_user_data: marketing ? 'granted' : 'denied',
          ad_personalization: marketing ? 'granted' : 'denied',
        },
      ]);
    }
  } catch {
    // Ignore storage quota errors in restricted browsing modes
  }
  return next;
}

export function CookieConsentAndAnalytics({ nonce }: { nonce?: string }) {
  const [consent, setConsent] = useState<CookieConsentState | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [showBanner, setShowBanner] = useState(false);
  const [showPreferences, setShowPreferences] = useState(false);
  const [draftAnalytics, setDraftAnalytics] = useState(true);
  const [draftMarketing, setDraftMarketing] = useState(true);

  useEffect(() => {
    const stored = readStoredConsent();
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setConsent(stored);
    setHydrated(true);
    if (!stored) {
      setShowBanner(true);
    } else {
      setDraftAnalytics(stored.analytics);
      setDraftMarketing(stored.marketing);
    }

    const handleOpenSettings = () => {
      const current = readStoredConsent();
      setDraftAnalytics(current?.analytics ?? true);
      setDraftMarketing(current?.marketing ?? true);
      setShowPreferences(true);
      setShowBanner(false);
    };

    window.addEventListener('hippocampus:open-cookie-settings', handleOpenSettings);
    return () => {
      window.removeEventListener('hippocampus:open-cookie-settings', handleOpenSettings);
    };
  }, []);

  const handleAcceptAll = () => {
    const next = saveConsent(true, true);
    setConsent(next);
    setShowBanner(false);
    setShowPreferences(false);
  };

  const handleRejectOptional = () => {
    const next = saveConsent(false, false);
    setConsent(next);
    setShowBanner(false);
    setShowPreferences(false);
  };

  const handleSavePreferences = () => {
    const next = saveConsent(draftAnalytics, draftMarketing);
    setConsent(next);
    setShowBanner(false);
    setShowPreferences(false);
  };

  const pathname = usePathname();
  const isCheckoutRoute = pathname === '/checkout' || pathname?.startsWith('/checkout/');

  const canLoadGtm =
    hydrated &&
    !isCheckoutRoute &&
    Boolean(consent?.analytics || consent?.marketing) &&
    SAFE_GTM_ID_REGEX.test(GTM_ID);
  const canLoadGa =
    hydrated && !isCheckoutRoute && Boolean(consent?.analytics) && SAFE_GA_ID_REGEX.test(GA_MEASUREMENT_ID);
  const canLoadMeta =
    hydrated && !isCheckoutRoute && Boolean(consent?.marketing) && SAFE_PIXEL_ID_REGEX.test(META_PIXEL_ID);

  return (
    <>
      {canLoadGtm && (
        <>
          <Script
            id="hippocampus-gtm-init"
            strategy="afterInteractive"
            nonce={nonce}
            dangerouslySetInnerHTML={{
              __html: `
                window.dataLayer = window.dataLayer || [];
                function gtag(){dataLayer.push(arguments);}
                gtag('consent', 'default', {
                  analytics_storage: '${consent?.analytics ? 'granted' : 'denied'}',
                  ad_storage: '${consent?.marketing ? 'granted' : 'denied'}',
                  ad_user_data: '${consent?.marketing ? 'granted' : 'denied'}',
                  ad_personalization: '${consent?.marketing ? 'granted' : 'denied'}'
                });
                gtag('js', new Date());
                window.dataLayer.push({ 'gtm.start': new Date().getTime(), event: 'gtm.js' });
              `,
            }}
          />
          <Script
            id="hippocampus-gtm-src"
            src={`https://www.googletagmanager.com/gtm.js?id=${GTM_ID}`}
            strategy="afterInteractive"
            nonce={nonce}
          />
        </>
      )}

      {canLoadGa && (
        <>
          <Script
            id="hippocampus-ga4-src"
            src={`https://www.googletagmanager.com/gtag/js?id=${GA_MEASUREMENT_ID}`}
            strategy="afterInteractive"
            nonce={nonce}
          />
          <Script
            id="hippocampus-ga4-init"
            strategy="afterInteractive"
            nonce={nonce}
            dangerouslySetInnerHTML={{
              __html: `
                window.dataLayer = window.dataLayer || [];
                function gtag(){dataLayer.push(arguments);}
                gtag('js', new Date());
                gtag('config', '${GA_MEASUREMENT_ID}', { anonymize_ip: true });
              `,
            }}
          />
        </>
      )}

      {canLoadMeta && (
        <Script
          id="hippocampus-meta-pixel"
          strategy="afterInteractive"
          nonce={nonce}
          dangerouslySetInnerHTML={{
            __html: `
              !function(f,b,e,v,n,t,s)
              {if(f.fbq)return;n=f.fbq=function(){n.callMethod?
              n.callMethod.apply(n,arguments):n.queue.push(arguments)};
              if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';
              n.queue=[];t=b.createElement(e);t.async=!0;
              t.src=v;s=b.getElementsByTagName(e)[0];
              s.parentNode.insertBefore(t,s)}(window, document,'script',
              'https://connect.facebook.net/en_US/fbevents.js');
              fbq('init', '${META_PIXEL_ID}');
              fbq('track', 'PageView');
            `,
          }}
        />
      )}

      {hydrated && showBanner && (
        <div
          role="dialog"
          aria-label="Aviso de privacidade e cookies"
          className="fixed bottom-3 left-3 right-3 z-[90] max-w-5xl mx-auto rounded-2xl bg-white dark:bg-[#121215] border border-zinc-200 dark:border-zinc-800 shadow-2xl px-4 py-3 sm:px-5 sm:py-3.5 animate-in fade-in slide-in-from-bottom-4 duration-200"
        >
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-center gap-3 flex-1 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-[var(--accent-subtle)] text-[var(--primary-color)] flex items-center justify-center shrink-0">
                <Cookie className="w-4 h-4" />
              </div>
              <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-snug">
                Usamos cookies essenciais para segurança e login, além de cookies analíticos e de marketing mediante seu
                consentimento. Consulte a{' '}
                <Link href="/cookies" className="font-semibold underline text-[var(--primary-color)]">
                  Política de Cookies
                </Link>{' '}
                e a{' '}
                <Link href="/privacidade" className="font-semibold underline text-[var(--primary-color)]">
                  Política de Privacidade
                </Link>
                .
              </p>
            </div>

            <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setShowPreferences(true);
                  setShowBanner(false);
                }}
                className="px-3 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Settings2 className="w-3.5 h-3.5" />
                <span>Gerenciar cookies</span>
              </button>
              <button
                type="button"
                onClick={handleRejectOptional}
                className="px-3.5 py-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-200 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                Rejeitar
              </button>
              <button
                type="button"
                onClick={handleAcceptAll}
                className="px-4 py-1.5 rounded-xl bg-[var(--primary-color)] hover:bg-[var(--primary-hover)] text-[var(--primary-contrast)] text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
              >
                Aceitar
              </button>
            </div>
          </div>
        </div>
      )}

      {hydrated && showPreferences && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Preferências de Cookies"
          className="fixed inset-0 z-[100] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#121215] border border-zinc-200 dark:border-zinc-800 shadow-2xl p-6 space-y-5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Cookie className="w-5 h-5 text-[var(--primary-color)]" />
                <h2 className="text-base font-extrabold text-zinc-900 dark:text-white">Preferências de Cookies</h2>
              </div>
              <button
                type="button"
                aria-label="Fechar"
                onClick={() => setShowPreferences(false)}
                className="p-1.5 rounded-lg text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200/80 dark:border-zinc-800 flex items-start justify-between gap-3">
                <div>
                  <p className="font-bold text-zinc-900 dark:text-white">Estritamente Necessários</p>
                  <p className="text-zinc-600 dark:text-zinc-400 mt-0.5">
                    Login seguro, proteção CSRF, sessão e checkout no Mercado Pago. Sempre ativos.
                  </p>
                </div>
                <span className="px-2 py-1 rounded-md bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 font-bold shrink-0">
                  Ativo
                </span>
              </div>

              <label className="p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200/80 dark:border-zinc-800 flex items-start justify-between gap-3 cursor-pointer">
                <div>
                  <p className="font-bold text-zinc-900 dark:text-white">Analíticos (Google Analytics 4)</p>
                  <p className="text-zinc-600 dark:text-zinc-400 mt-0.5">
                    Medição estatística de audiência e desempenho para aprimorar a plataforma.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={draftAnalytics}
                  onChange={(e) => setDraftAnalytics(e.target.checked)}
                  className="mt-1 w-4 h-4 rounded text-[var(--primary-color)] cursor-pointer"
                />
              </label>

              <label className="p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200/80 dark:border-zinc-800 flex items-start justify-between gap-3 cursor-pointer">
                <div>
                  <p className="font-bold text-zinc-900 dark:text-white">Marketing (Google Ads e Meta Pixel)</p>
                  <p className="text-zinc-600 dark:text-zinc-400 mt-0.5">
                    Mensuração de campanhas, atribuição de matrículas e anúncios relevantes no Google, Facebook e Instagram.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={draftMarketing}
                  onChange={(e) => setDraftMarketing(e.target.checked)}
                  className="mt-1 w-4 h-4 rounded text-[var(--primary-color)] cursor-pointer"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={handleRejectOptional}
                className="px-3.5 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-xs font-semibold text-zinc-700 dark:text-zinc-200 cursor-pointer"
              >
                Recusar opcionais
              </button>
              <button
                type="button"
                onClick={handleSavePreferences}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--primary-color)] hover:bg-[var(--primary-hover)] text-[var(--primary-contrast)] text-xs font-bold cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Salvar preferências</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
