/**
 * Rate Limiter Persistente — Serverless-safe
 *
 * Resolve C-1: Maps in-memory não funcionam no Vercel porque cada instância
 * serverless tem memória isolada. Esta implementação usa o Supabase (via RPC
 * atômico) como backend compartilhado entre todas as instâncias.
 *
 * Fallback automático para Map em memória em desenvolvimento local
 * (quando SUPABASE_SECRET_KEY não está configurada).
 *
 * Uso:
 *   const limited = await isRateLimited('ai_user', userId, 10, 60);
 *   if (limited) return 429;
 */

import { getSupabaseAdmin } from '@/lib/supabase/adminClient';

// ---------------------------------------------------------------------------
// Fallback in-memory (apenas dev local)
// ---------------------------------------------------------------------------
interface FallbackEntry {
  count: number;
  resetAt: number;
}
const fallbackMap = new Map<string, FallbackEntry>();

function isRateLimitedInMemory(id: string, limit: number, windowSeconds: number, delta = 1): boolean {
  const safeDelta = Math.max(1, Math.trunc(delta));
  const now = Date.now();
  const entry = fallbackMap.get(id);
  if (entry && entry.resetAt > now) {
    if (entry.count + safeDelta > limit) return true;
    entry.count += safeDelta;
    return false;
  }
  // Limpeza simples para evitar crescimento ilimitado em dev
  if (fallbackMap.size >= 2000) {
    for (const [k, v] of fallbackMap) {
      if (v.resetAt <= now) fallbackMap.delete(k);
      if (fallbackMap.size < 1500) break;
    }
  }
  if (safeDelta > limit) return true;
  fallbackMap.set(id, { count: safeDelta, resetAt: now + windowSeconds * 1000 });
  return false;
}

export type RateLimitFallbackMode = 'open' | 'memory' | 'closed';

/**
 * Verifica e incrementa atomicamente o rate limit via Supabase RPC.
 */
export async function isRateLimited(
  prefix: string,
  key: string,
  limit: number,
  windowSeconds = 60,
  fallbackMode: RateLimitFallbackMode = 'memory'
): Promise<boolean> {
  return isRateLimitedByAmount(prefix, key, limit, windowSeconds, 1, fallbackMode);
}

/**
 * Verifica e incrementa atomicamente o rate limit por quantidade (`delta`),
 * útil para cotas por número de questões (ex: 100/hora e 800/dia).
 */
export async function isRateLimitedByAmount(
  prefix: string,
  key: string,
  limit: number,
  windowSeconds = 60,
  delta = 1,
  fallbackMode: RateLimitFallbackMode = 'memory'
): Promise<boolean> {
  const safeDelta = Math.max(1, Math.trunc(delta));
  const id = `${prefix}:${key}`;
  const isProduction = process.env.NODE_ENV === 'production';

  if (!isProduction) {
    return isRateLimitedInMemory(id, limit, windowSeconds, safeDelta);
  }

  const resolveFallback = (): boolean => {
    if (fallbackMode === 'closed') return true;
    if (fallbackMode === 'memory') return isRateLimitedInMemory(id, limit, windowSeconds, safeDelta);
    return false;
  };

  try {
    const supabase = getSupabaseAdmin();

    const { data, error } = safeDelta === 1
      ? await supabase.rpc('rate_limit_increment', {
          p_id: id,
          p_window_s: windowSeconds,
        })
      : await supabase.rpc('rate_limit_increment_by', {
          p_id: id,
          p_window_s: windowSeconds,
          p_delta: safeDelta,
        });

    if (error) {
      console.warn('[RateLimiter] Supabase RPC falhou:', error.message);
      return resolveFallback();
    }

    const count = typeof data === 'number' ? data : Number(data);
    return count > limit;
  } catch (err) {
    console.warn('[RateLimiter] Exceção inesperada:', err);
    return resolveFallback();
  }
}

/**
 * Versão síncrona de compatibilidade retroativa (apenas para locais onde
 * a função ainda não pode ser async). Usa SEMPRE o fallback in-memory.
 * NÃO usar em produção para limites críticos — prefira isRateLimited().
 *
 * @deprecated Preferir isRateLimited() (async, Supabase-backed)
 */
export function isRateLimitedSync(
  prefix: string,
  key: string,
  limit: number,
  windowSeconds = 60
): boolean {
  return isRateLimitedInMemory(`${prefix}:${key}`, limit, windowSeconds);
}
