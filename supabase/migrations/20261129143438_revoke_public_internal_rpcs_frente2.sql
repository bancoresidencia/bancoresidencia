-- =============================================================================
-- Migração: Fechamento de RPCs internas SECURITY DEFINER expostas a PUBLIC/anon
-- Resolve F2-02 e F2-03 da Triagem de Segurança (Frente 2)
--
-- Problema corrigido:
--   1. rate_limit_increment / rate_limit_cleanup (SECURITY DEFINER) estavam
--      executáveis por PUBLIC/anon/authenticated, permitindo DoS direcionado
--      contra qualquer usuário/IP e preenchimento arbitrário de rate_limit_counters.
--   2. refresh_question_facets (REFRESH MATERIALIZED VIEW), get_questions_stats
--      e get_faceted_question_counts estavam executáveis por anon, permitindo
--      amplificação de DoS (locks e statement timeouts no Postgres).
--   3. Garante revogação de todas as sobrecargas (overloads) de RPCs internas
--      administrativas/manutenção, concedendo EXECUTE apenas a service_role.
-- =============================================================================

BEGIN;
SET LOCAL lock_timeout = '5s';

-- 1. Revoga acesso direto à tabela interna rate_limit_counters (além do RLS já ativo)
DO $$
BEGIN
  IF to_regclass('public.rate_limit_counters') IS NOT NULL THEN
    EXECUTE 'REVOKE ALL ON TABLE public.rate_limit_counters FROM PUBLIC, anon, authenticated';
    EXECUTE 'GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.rate_limit_counters TO service_role';
  END IF;
END $$;

-- 2. Revoga EXECUTE de PUBLIC, anon e authenticated em todas as sobrecargas das RPCs internas
--    e concede EXECUTE estritamente a service_role.
DO $$
DECLARE
  fn_record RECORD;
  fn_signature TEXT;
BEGIN
  FOR fn_record IN
    SELECT
      p.oid,
      n.nspname AS schema_name,
      p.proname AS func_name,
      pg_get_function_identity_arguments(p.oid) AS identity_args
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname IN (
        'rate_limit_increment',
        'rate_limit_cleanup',
        'refresh_question_facets',
        'get_questions_stats',
        'get_faceted_question_counts',
        'batch_update_taxonomy',
        'admin_batch_update_taxonomy_v3',
        'admin_stage2_cleanup_shard',
        'sync_study_question_index'
      )
  LOOP
    fn_signature := format('%I.%I(%s)', fn_record.schema_name, fn_record.func_name, fn_record.identity_args);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', fn_signature);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', fn_signature);
  END LOOP;
END $$;

COMMIT;
