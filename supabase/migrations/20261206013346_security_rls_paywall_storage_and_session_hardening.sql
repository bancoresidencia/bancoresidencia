-- ==============================================================================
-- MIGRAÇÃO: Security Audit Fase 2 — Endurecimento RLS, Paywall, Storage e Sessões
-- Corrige:
--   [F2-01] Fecha leitura direta PostgREST em tabelas pagas/Pro (materiais,
--           submateriais, censo de recorrência e insights), e exige Pro/Admin
--           ativo em official_flashcards.
--   [F2-02] Exige deleted_at IS NULL em is_super_admin() / is_curator_or_admin(),
--           oculta profiles.deletion_cancel_token_hash de authenticated e cria
--           public.revoke_user_sessions(UUID) restrita a service_role.
--   [F2-03] Bloqueia listagem pública anônima e escrita direta client-side no
--           bucket flashcard-media (todo upload passa por /api/flashcards/upload-media).
-- ==============================================================================

BEGIN;
SET LOCAL lock_timeout = '5s';

-- ------------------------------------------------------------------------------
-- 1. [F2-02] Funções de papel com bloqueio de contas em exclusão LGPD (deleted_at)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid()
      AND deleted_at IS NULL
      AND lower(btrim(role)) IN ('admin', 'superadmin')
  );
$$;

CREATE OR REPLACE FUNCTION public.is_curator_or_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid()
      AND deleted_at IS NULL
      AND lower(btrim(role)) IN ('admin', 'superadmin', 'curador', 'curator')
  );
$$;

CREATE OR REPLACE FUNCTION public.has_active_pro_or_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid()
      AND deleted_at IS NULL
      AND (
        lower(btrim(role)) IN ('admin', 'superadmin', 'curador', 'curator')
        OR (
          lower(btrim(coalesce(subscription_plan, 'free'))) IN ('pro', 'premium')
          AND lower(btrim(coalesce(subscription_status, ''))) = 'active'
          AND subscription_expires_at IS NOT NULL
          AND subscription_expires_at > NOW()
        )
      )
  );
$$;

REVOKE ALL ON FUNCTION public.has_active_pro_or_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.has_active_pro_or_admin() TO authenticated, service_role;

-- ------------------------------------------------------------------------------
-- 2. [F2-02] Ocultar deletion_cancel_token_hash de SELECT por authenticated
-- ------------------------------------------------------------------------------
DO $$
DECLARE
  v_cols TEXT;
BEGIN
  IF to_regclass('public.profiles') IS NOT NULL THEN
    SELECT string_agg(quote_ident(column_name), ', ' ORDER BY ordinal_position)
      INTO v_cols
      FROM information_schema.columns
     WHERE table_schema = 'public'
       AND table_name = 'profiles'
       AND column_name <> 'deletion_cancel_token_hash';

    IF v_cols IS NOT NULL THEN
      REVOKE SELECT ON TABLE public.profiles FROM authenticated;
      EXECUTE format('GRANT SELECT (%s) ON TABLE public.profiles TO authenticated', v_cols);
    END IF;
  END IF;
END $$;

-- ------------------------------------------------------------------------------
-- 3. [F2-02] RPC server-only para revogação imediata de sessões (ex.: rebaixamento de papel)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.revoke_user_sessions(p_user_id UUID)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_deleted INTEGER := 0;
BEGIN
  IF p_user_id IS NULL THEN
    RETURN 0;
  END IF;

  DELETE FROM auth.refresh_tokens WHERE user_id = p_user_id::text;
  DELETE FROM auth.sessions WHERE user_id = p_user_id;
  GET DIAGNOSTICS v_deleted = ROW_COUNT;

  RETURN v_deleted;
END;
$$;

REVOKE ALL ON FUNCTION public.revoke_user_sessions(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.revoke_user_sessions(UUID) TO service_role;

-- ------------------------------------------------------------------------------
-- 4. [F2-01] Fechar bypass PostgREST em tabelas pagas/Pro (acesso exclusivo via API/service_role)
-- ------------------------------------------------------------------------------
DO $$
DECLARE
  v_tbl TEXT;
  v_service_only_tables CONSTANT TEXT[] := ARRAY[
    'study_materials',
    'study_submaterials',
    'taxonomy_nodes',
    'recurrence_snapshots',
    'recurrence_metrics',
    'institution_recurrence_profiles',
    'institution_recurrence_similarity',
    'focus_recurrence_insights'
  ];
BEGIN
  FOREACH v_tbl IN ARRAY v_service_only_tables LOOP
    IF to_regclass('public.' || v_tbl) IS NULL THEN
      CONTINUE;
    END IF;

    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', v_tbl);
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM PUBLIC, anon, authenticated', v_tbl);
    EXECUTE format('GRANT ALL ON TABLE public.%I TO service_role', v_tbl);
  END LOOP;
END $$;

-- Remove policies abertas legadas de SELECT para PUBLIC/authenticated nas tabelas server-only
DROP POLICY IF EXISTS "Leitura de materiais de estudo publicados" ON public.study_materials;
DROP POLICY IF EXISTS "Authenticated select published study_submaterials" ON public.study_submaterials;
DROP POLICY IF EXISTS "Authenticated select active taxonomy_nodes" ON public.taxonomy_nodes;
DROP POLICY IF EXISTS "Authenticated select certified recurrence_snapshots" ON public.recurrence_snapshots;
DROP POLICY IF EXISTS "Authenticated select certified recurrence_metrics" ON public.recurrence_metrics;
DROP POLICY IF EXISTS "Authenticated select certified institution_recurrence_profiles" ON public.institution_recurrence_profiles;
DROP POLICY IF EXISTS "Authenticated select certified institution_recurrence_similarity" ON public.institution_recurrence_similarity;
DROP POLICY IF EXISTS "Authenticated select certified focus_recurrence_insights" ON public.focus_recurrence_insights;

-- Em official_flashcards, preserva syncOfficialFlashcardsFromRemote apenas para Pro/Premium/Admin ativos
DO $$
BEGIN
  IF to_regclass('public.official_flashcards') IS NOT NULL THEN
    DROP POLICY IF EXISTS "Authenticated select published official_flashcards" ON public.official_flashcards;
    CREATE POLICY "Pro or admin select published official_flashcards"
      ON public.official_flashcards
      FOR SELECT
      TO authenticated
      USING (status = 'published' AND public.has_active_pro_or_admin());

    REVOKE ALL ON TABLE public.official_flashcards FROM PUBLIC, anon, authenticated;
    GRANT SELECT ON TABLE public.official_flashcards TO authenticated;
    GRANT ALL ON TABLE public.official_flashcards TO service_role;
  END IF;
END $$;

-- ------------------------------------------------------------------------------
-- 5. [F2-03] Endurecer bucket flashcard-media (sem listagem anônima e sem upload direto)
-- ------------------------------------------------------------------------------
DROP POLICY IF EXISTS "Leitura pública de mídias de flashcards" ON storage.objects;
DROP POLICY IF EXISTS "Aluno envia mídia para sua própria pasta em flashcard-media" ON storage.objects;
DROP POLICY IF EXISTS "Aluno atualiza mídia em sua própria pasta em flashcard-media" ON storage.objects;

CREATE POLICY "Aluno lista apenas sua própria pasta em flashcard-media"
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'flashcard-media'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

-- ------------------------------------------------------------------------------
-- 6. [F3-01] Índice único parcial anti-TOCTOU para reembolso integral Meta 10
-- ------------------------------------------------------------------------------
DO $$
BEGIN
  IF to_regclass('public.ambassador_refund_requests') IS NOT NULL THEN
    CREATE UNIQUE INDEX IF NOT EXISTS uq_ambassador_refund_active_user
      ON public.ambassador_refund_requests (user_id)
      WHERE status IN ('pending', 'approved');
  END IF;
END $$;

-- ------------------------------------------------------------------------------
-- 7. [F4-01] Anti-Scraping: revogar acesso direto PostgREST às views de questões,
--            question_facets, official_exams e acesso anônimo a query_study_questions
-- ------------------------------------------------------------------------------
DO $$
DECLARE
  v_rel TEXT;
  v_scraping_targets CONSTANT TEXT[] := ARRAY[
    'view_questions_all',
    'view_questions_acesso_direto',
    'view_questions_revalida',
    'view_questions_rplus',
    'view_questions_titulo',
    'question_facets',
    'official_exams'
  ];
BEGIN
  FOREACH v_rel IN ARRAY v_scraping_targets LOOP
    IF to_regclass('public.' || v_rel) IS NOT NULL THEN
      EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC, anon, authenticated', v_rel);
      EXECUTE format('GRANT SELECT ON public.%I TO service_role', v_rel);
    END IF;
  END LOOP;
END $$;

REVOKE ALL ON FUNCTION public.query_study_questions(jsonb, text, int, int) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.query_study_questions(jsonb, text, int, int) TO authenticated, service_role;

COMMIT;

NOTIFY pgrst, 'reload schema';
