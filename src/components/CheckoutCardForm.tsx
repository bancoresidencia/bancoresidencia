'use client';

import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { CardPayment } from '@mercadopago/sdk-react';
import type { ComponentProps } from 'react';

type Brick = ComponentProps<typeof CardPayment>;
interface Props {
  amount: number;
  email?: string;
  maxInstallments: number;
  dark: boolean;
  color: string;
  onSubmit: Brick['onSubmit'];
}

export function CheckoutCardForm({ amount, email, maxInstallments, dark, color, onSubmit }: Props) {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const submit = useRef(onSubmit);
  useEffect(() => { submit.current = onSubmit; }, [onSubmit]);
  const handleSubmit = useCallback<Brick['onSubmit']>((data) => submit.current(data), []);
  const ready = useCallback(() => setState('ready'), []);
  const handleError = useCallback<NonNullable<Brick['onError']>>(error => {
    if (error.type === 'critical') setState('failed');
  }, []);
  const initialization = useMemo(() => ({ amount, payer: { email } }), [amount, email]);
  const customization = useMemo<Brick['customization']>(() => ({
    paymentMethods: { maxInstallments }, visual: { hideFormTitle: true,
      style: { theme: dark ? 'dark' : 'default', customVariables: { baseColor: color } } }
  }), [maxInstallments, dark, color]);
  useEffect(() => {
    if (state !== 'loading') return;
    const timer = setTimeout(() => setState('failed'), 20000);
    return () => clearTimeout(timer);
  }, [state, attempt]);
  if (state === 'failed') {
    return (
      <div
        role="alert"
        className="rounded-xl border border-rose-200 dark:border-rose-800/70 bg-rose-50 dark:bg-rose-950/40 p-4 text-xs text-rose-800 dark:text-rose-200 flex flex-wrap items-center justify-between gap-2"
      >
        <span>Não foi possível carregar o formulário de cartão.</span>
        <button
          type="button"
          className="font-semibold underline hover:opacity-80 cursor-pointer"
          onClick={() => {
            setAttempt((n) => n + 1);
            setState('loading');
          }}
        >
          Tentar novamente
        </button>
      </div>
    );
  }
  return (
    <>
      {state === 'loading' && (
        <div
          role="status"
          className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/50 p-4 text-xs text-zinc-600 dark:text-zinc-400 flex items-center gap-2.5"
        >
          <span className="w-3.5 h-3.5 rounded-full border-2 border-zinc-300 dark:border-zinc-700 border-t-[var(--primary-color)] animate-spin shrink-0" />
          <span>Carregando formulário do cartão…</span>
        </div>
      )}
      <CardPayment
        key={attempt}
        initialization={initialization}
        customization={customization}
        locale="pt-BR"
        onReady={ready}
        onError={handleError}
        onSubmit={handleSubmit}
      />
    </>
  );
}
