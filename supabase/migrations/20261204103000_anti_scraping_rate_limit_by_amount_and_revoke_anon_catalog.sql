-- ==============================================================================
-- Anti-Scraping & Weighted Rate Limiting Hardening
-- 1. Adiciona rate_limit_increment_by(p_id, p_window_s, p_delta) para contabilizar
--    tetos por quantidade de questões entregues (100/hora e 800/dia para Pro).
-- 2. Revoga EXECUTE de anon em query_study_questions para impedir scraping direto
--    no Supabase REST API pulando Next.js e Cloudflare.
-- ==============================================================================

CREATE OR REPLACE FUNCTION public.rate_limit_increment_by(
  p_id        text,
  p_window_s  integer,
  p_delta     integer DEFAULT 1
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now     bigint := extract(epoch from now())::bigint;
  v_reset   bigint := v_now + GREATEST(1, p_window_s);
  v_delta   integer := GREATEST(1, LEAST(COALESCE(p_delta, 1), 10000));
  v_count   integer;
BEGIN
  INSERT INTO public.rate_limit_counters (id, count, reset_at, updated_at)
    VALUES (p_id, v_delta, v_reset, now())
  ON CONFLICT (id) DO UPDATE
    SET
      count      = CASE
                     WHEN rate_limit_counters.reset_at <= v_now
                     THEN v_delta
                     ELSE rate_limit_counters.count + v_delta
                   END,
      reset_at   = CASE
                     WHEN rate_limit_counters.reset_at <= v_now
                     THEN v_reset
                     ELSE rate_limit_counters.reset_at
                   END,
      updated_at = now()
  RETURNING count INTO v_count;

  RETURN v_count;
END;
$$;

REVOKE ALL ON FUNCTION public.rate_limit_increment_by(text, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rate_limit_increment_by(text, integer, integer) TO service_role;

-- Fecha acesso direto de anon ao catálogo de questões via Supabase REST API
REVOKE ALL ON FUNCTION public.query_study_questions(jsonb, text, int, int) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.query_study_questions(jsonb, text, int, int) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
