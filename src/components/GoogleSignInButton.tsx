'use client';

import React, { useEffect, useRef, useState } from 'react';

interface GoogleCredentialResponse {
  credential?: string;
  select_by?: string;
}

interface GoogleIdInitializeConfig {
  client_id: string;
  callback: (response: GoogleCredentialResponse) => void;
  nonce?: string;
  ux_mode?: 'popup' | 'redirect';
  context?: 'signin' | 'signup' | 'use';
  auto_select?: boolean;
  cancel_on_tap_outside?: boolean;
  use_fedcm_for_prompt?: boolean;
}

interface GoogleRenderButtonOptions {
  type?: 'standard' | 'icon';
  theme?: 'outline' | 'filled_blue' | 'filled_black';
  size?: 'large' | 'medium' | 'small';
  text?: 'signin_with' | 'signup_with' | 'continue_with' | 'signin';
  shape?: 'rectangular' | 'pill' | 'circle' | 'square';
  logo_alignment?: 'left' | 'center';
  width?: number;
  locale?: string;
}

interface GoogleAccountsIdApi {
  initialize: (config: GoogleIdInitializeConfig) => void;
  renderButton: (parent: HTMLElement, options: GoogleRenderButtonOptions) => void;
  cancel: () => void;
}

type GoogleIdentityWindow = Window & {
  google?: {
    accounts?: {
      id?: GoogleAccountsIdApi;
    };
  };
  __gsiState?: {
    initialized: boolean;
    rawNonce: string;
    onCredential: ((idToken: string, nonce: string) => Promise<void>) | null;
  };
};

interface GoogleSignInButtonProps {
  onCredential: (idToken: string, nonce: string) => Promise<void>;
  onFallbackClick: () => Promise<void>;
  disabled?: boolean;
  loading?: boolean;
  context?: 'signin' | 'signup';
}

const GOOGLE_AUTH_CLIENT_ID =
  process.env.NEXT_PUBLIC_GOOGLE_AUTH_CLIENT_ID?.trim() ||
  process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID?.trim() ||
  '';

const GIS_MAX_BUTTON_WIDTH = 400;

function getGsiState() {
  const win = window as GoogleIdentityWindow;
  if (!win.__gsiState) {
    win.__gsiState = {
      initialized: false,
      rawNonce: '',
      onCredential: null
    };
  }
  return win.__gsiState;
}

async function generateNoncePair(): Promise<{ rawNonce: string; hashedNonce: string }> {
  const randomBytes = new Uint8Array(32);
  crypto.getRandomValues(randomBytes);
  const rawNonce = Array.from(randomBytes, (b) => b.toString(16).padStart(2, '0')).join('');
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(rawNonce));
  const hashedNonce = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
  return { rawNonce, hashedNonce };
}

function loadGoogleIdentityScript(): Promise<GoogleAccountsIdApi> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined') {
      reject(new Error('Window unavailable'));
      return;
    }

    const existingApi = (window as GoogleIdentityWindow).google?.accounts?.id;
    if (existingApi) {
      resolve(existingApi);
      return;
    }

    let attempts = 0;
    const interval = window.setInterval(() => {
      attempts += 1;
      const api = (window as GoogleIdentityWindow).google?.accounts?.id;
      if (api) {
        window.clearInterval(interval);
        resolve(api);
        return;
      }
      if (attempts >= 80) {
        window.clearInterval(interval);
        reject(new Error('Google Identity Services timeout'));
      }
    }, 100);

    const existingScript = document.getElementById('google-gsi-client');
    if (!existingScript) {
      const script = document.createElement('script');
      script.id = 'google-gsi-client';
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.defer = true;
      script.onerror = () => {
        window.clearInterval(interval);
        reject(new Error('Failed to load Google Identity Services'));
      };
      document.head.appendChild(script);
    }
  });
}

function GoogleLogoSvg() {
  return (
    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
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
  );
}

export const GoogleSignInButton: React.FC<GoogleSignInButtonProps> = ({
  onCredential,
  onFallbackClick,
  disabled = false,
  loading = false,
  context = 'signin'
}) => {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const gisContainerRef = useRef<HTMLDivElement | null>(null);
  const onCredentialRef = useRef(onCredential);
  const [status, setStatus] = useState<'loading' | 'ready' | 'fallback'>(() =>
    GOOGLE_AUTH_CLIENT_ID ? 'loading' : 'fallback'
  );
  const [overlayScaleX, setOverlayScaleX] = useState(1);

  useEffect(() => {
    onCredentialRef.current = onCredential;
    if (typeof window !== 'undefined') {
      getGsiState().onCredential = onCredential;
    }
  }, [onCredential]);

  useEffect(() => {
    if (!GOOGLE_AUTH_CLIENT_ID) return;

    let cancelled = false;
    let activeApi: GoogleAccountsIdApi | null = null;

    const setupGoogleButton = async () => {
      try {
        if (typeof window === 'undefined' || !window.crypto?.subtle) {
          throw new Error('Web Crypto unavailable');
        }

        const api = await loadGoogleIdentityScript();
        if (cancelled || !gisContainerRef.current) return;
        activeApi = api;

        const gsiState = getGsiState();
        gsiState.onCredential = (...args) => onCredentialRef.current(...args);

        if (!gsiState.initialized) {
          const { rawNonce, hashedNonce } = await generateNoncePair();
          if (cancelled || !gisContainerRef.current) return;

          gsiState.rawNonce = rawNonce;
          gsiState.initialized = true;

          api.initialize({
            client_id: GOOGLE_AUTH_CLIENT_ID,
            nonce: hashedNonce,
            ux_mode: 'popup',
            context,
            auto_select: false,
            use_fedcm_for_prompt: true,
            callback: (response: GoogleCredentialResponse) => {
              const state = getGsiState();
              if (!response.credential || !state.onCredential) return;
              void state.onCredential(response.credential, state.rawNonce);
            }
          });
        }

        const wrapperWidth = Math.floor(wrapperRef.current?.getBoundingClientRect().width || 360);
        const buttonWidth = Math.max(220, Math.min(GIS_MAX_BUTTON_WIDTH, wrapperWidth));
        const nextScaleX = wrapperWidth > GIS_MAX_BUTTON_WIDTH ? wrapperWidth / GIS_MAX_BUTTON_WIDTH : 1;

        const container = gisContainerRef.current;
        container.innerHTML = '';
        api.renderButton(container, {
          type: 'standard',
          theme: 'outline',
          size: 'large',
          text: 'continue_with',
          shape: 'rectangular',
          width: buttonWidth,
          locale: 'pt-BR'
        });

        if (!cancelled) {
          setOverlayScaleX(nextScaleX);
          setStatus('ready');
        }
      } catch {
        if (!cancelled) {
          setStatus('fallback');
        }
      }
    };

    void setupGoogleButton();

    return () => {
      cancelled = true;
      try {
        activeApi?.cancel();
      } catch {
        // Ignore cancel errors on unmount
      }
    };
  }, [context]);

  const isDisabled = disabled || loading;
  const label = loading ? 'Autenticando com o Google...' : 'Continuar com o Google';

  if (status === 'fallback') {
    return (
      <button
        type="button"
        onClick={onFallbackClick}
        disabled={isDisabled}
        className="w-full py-2.5 sm:py-3 px-4 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900/90 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-800 dark:text-zinc-100 text-xs sm:text-sm font-semibold transition-all flex items-center justify-center gap-2.5 cursor-pointer shadow-xs hover:border-zinc-400 dark:hover:border-zinc-600 disabled:opacity-50"
      >
        <GoogleLogoSvg />
        <span>{label}</span>
      </button>
    );
  }

  return (
    <div
      ref={wrapperRef}
      className={`relative w-full group rounded-xl overflow-hidden ${isDisabled ? 'opacity-50 pointer-events-none' : ''}`}
    >
      {/* Design visual idêntico ao botão original do Hippocampus */}
      <div
        aria-hidden="true"
        className="w-full py-2.5 sm:py-3 px-4 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900/90 group-hover:bg-zinc-50 dark:group-hover:bg-zinc-800 text-zinc-800 dark:text-zinc-100 text-xs sm:text-sm font-semibold transition-all flex items-center justify-center gap-2.5 shadow-xs group-hover:border-zinc-400 dark:group-hover:border-zinc-600 select-none"
      >
        <GoogleLogoSvg />
        <span>{label}</span>
      </div>

      {/* Camada clicável invisível do Google Identity Services (mantém domínio hippocampusresidencia.com.br) */}
      <div
        ref={gisContainerRef}
        className={`absolute inset-0 z-10 flex items-center justify-center cursor-pointer ${
          status === 'ready' ? 'opacity-[0.001]' : 'opacity-0 pointer-events-none'
        }`}
        style={{
          transform: `scaleX(${overlayScaleX}) scaleY(1.3)`,
          transformOrigin: 'center center'
        }}
      />
    </div>
  );
};
