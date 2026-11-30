-- ==============================================================================
-- MIGRAÇÃO: LGPD — Soft Delete (Carência 30 dias), Hard Delete e Prova de Aceite
-- Controladora: RDG SOLUÇÕES (CNPJ 59.494.975/0001-66) — Plataforma Hippocampus
-- ==============================================================================

-- 1. Colunas de Soft Delete e versionamento de aceite em public.profiles
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS deletion_scheduled_for TIMESTAMPTZ DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS deletion_cancel_token_hash TEXT DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS terms_version TEXT DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS terms_accepted_at TIMESTAMPTZ DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS is_adult_or_supervised BOOLEAN DEFAULT TRUE;

CREATE INDEX IF NOT EXISTS idx_profiles_deletion_scheduled
  ON public.profiles (deletion_scheduled_for)
  WHERE deleted_at IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_profiles_deletion_token_hash
  ON public.profiles (deletion_cancel_token_hash)
  WHERE deletion_cancel_token_hash IS NOT NULL;

-- 2. Tabela imutável de prova jurídica de aceite dos Termos e Políticas (LGPD Art. 7º, VI)
-- Sem ON DELETE CASCADE em user_id para preservar a prova legal após hard delete.
CREATE TABLE IF NOT EXISTS public.legal_consents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  user_email_hash TEXT NOT NULL,
  terms_version TEXT NOT NULL,
  privacy_version TEXT NOT NULL,
  is_adult_or_supervised BOOLEAN NOT NULL DEFAULT TRUE,
  accepted_ip TEXT,
  user_agent TEXT,
  accepted_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_legal_consents_user_id ON public.legal_consents (user_id);

ALTER TABLE public.legal_consents ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own legal consents" ON public.legal_consents;
CREATE POLICY "Users can view own legal consents"
  ON public.legal_consents
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert own legal consents" ON public.legal_consents;
CREATE POLICY "Users can insert own legal consents"
  ON public.legal_consents
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

-- 3. Função segura de limpeza definitiva (Hard Delete) de dados pessoais de 1 usuário expirado
-- Preserva estritamente os 3 cenários LGPD:
--   (a) Obrigação legal/fiscal: orders, ambassador_withdrawals, ambassador_referrals
--   (b) Defesa em processos/segurança: legal_consents, audit_logs, league_integrity_audit_log
--   (c) Estatísticas agregadas anonimizadas
CREATE OR REPLACE FUNCTION public.purge_user_personal_data(p_user_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_deleted_at TIMESTAMPTZ;
  v_scheduled_for TIMESTAMPTZ;
BEGIN
  SELECT deleted_at, deletion_scheduled_for
    INTO v_deleted_at, v_scheduled_for
    FROM public.profiles
   WHERE id = p_user_id;

  IF v_deleted_at IS NULL OR v_scheduled_for IS NULL OR v_scheduled_for > NOW() THEN
    RETURN jsonb_build_object('purged', FALSE, 'reason', 'not_eligible_or_within_grace_period');
  END IF;

  -- Apaga histórico acadêmico, progresso, flashcards, anotações e integrações pessoais
  DELETE FROM public.user_answers WHERE user_id = p_user_id;
  DELETE FROM public.study_answer_submissions WHERE user_id = p_user_id;
  DELETE FROM public.user_bookmarks WHERE user_id = p_user_id;
  DELETE FROM public.user_lists WHERE user_id = p_user_id;
  DELETE FROM public.user_folders WHERE user_id = p_user_id;
  DELETE FROM public.user_study_progress WHERE user_id = p_user_id;
  DELETE FROM public.user_focus_progress WHERE user_id = p_user_id;
  DELETE FROM public.user_study_sessions WHERE user_id = p_user_id;
  DELETE FROM public.user_schedule_items WHERE user_id = p_user_id;
  DELETE FROM public.user_study_schedules WHERE user_id = p_user_id;
  DELETE FROM public.user_scheduled_tasks WHERE user_id = p_user_id;
  DELETE FROM public.user_study_highlights WHERE user_id = p_user_id;
  DELETE FROM public.student_question_ink WHERE user_id = p_user_id;
  DELETE FROM public.user_custom_checklists WHERE user_id = p_user_id;
  DELETE FROM public.user_checklist_preferences WHERE user_id = p_user_id;
  DELETE FROM public.user_flashcard_reviews WHERE user_id = p_user_id;
  DELETE FROM public.user_flashcard_daily_logs WHERE user_id = p_user_id;
  DELETE FROM public.user_flashcard_progress WHERE user_id = p_user_id;
  DELETE FROM public.user_created_flashcards WHERE user_id = p_user_id;
  DELETE FROM public.user_flashcard_decks WHERE user_id = p_user_id;
  DELETE FROM public.user_calendar_integrations WHERE user_id = p_user_id;
  DELETE FROM public.question_comment_likes WHERE user_id = p_user_id;
  DELETE FROM public.question_comments WHERE user_id = p_user_id;
  DELETE FROM public.user_rankings_cache WHERE user_id = p_user_id;
  DELETE FROM public.league_monthly_snapshots WHERE user_id = p_user_id;

  -- Registra evento de auditoria de exclusão definitiva (sem PII direta)
  INSERT INTO public.audit_logs (action, actor_id, metadata)
  VALUES (
    'lgpd_hard_delete_completed',
    p_user_id,
    jsonb_build_object(
      'purged_at', NOW(),
      'original_deleted_at', v_deleted_at,
      'retention_basis', 'lgpd_legal_obligation_and_defense_only'
    )
  );

  RETURN jsonb_build_object('purged', TRUE, 'user_id', p_user_id);
END;
$$;

REVOKE ALL ON FUNCTION public.purge_user_personal_data(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.purge_user_personal_data(UUID) FROM anon;
REVOKE ALL ON FUNCTION public.purge_user_personal_data(UUID) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.purge_user_personal_data(UUID) TO service_role;
