-- ==============================================================================
-- DB PII, LGPD & Financial Security Hardening (Cloudflare Security Audit)
-- Corrige:
--   [CRIT-01] purge_user_personal_data (audit_logs schema, question_reports PII, FKs fiscais ON DELETE SET NULL)
--   [HIGH-01] Regressão de RLS em ambassador_withdrawals e ambassador_refund_requests (is_admin -> is_super_admin + REVOKE write)
--   [MED-02]  legal_consents somente gravação via service_role (bloqueia forja de prova jurídica via PostgREST)
--   [MED-03]  league_integrity_flags e league_integrity_audit_log restritos a is_super_admin (audit log append-only)
--   [LOW-02]  request_ambassador_withdrawal_atomic exclui pedidos com refund_requested_at IS NOT NULL
--   [LOW-03]  protect_profile_sensitive_fields cobre colunas LGPD e referral
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. [HIGH-01] Reverter regressão de RLS em tabelas financeiras de embaixadores
-- ------------------------------------------------------------------------------
DO $$
BEGIN
  IF to_regclass('public.ambassador_withdrawals') IS NOT NULL THEN
    DROP POLICY IF EXISTS "Administradores gerenciam solicitações de saque" ON public.ambassador_withdrawals;
    CREATE POLICY "Administradores gerenciam solicitações de saque"
      ON public.ambassador_withdrawals
      FOR SELECT
      TO authenticated
      USING (public.is_super_admin());
    REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE public.ambassador_withdrawals
    FROM PUBLIC, anon, authenticated;
  END IF;

  IF to_regclass('public.ambassador_refund_requests') IS NOT NULL THEN
    DROP POLICY IF EXISTS "Administradores gerenciam solicitações de reembolso" ON public.ambassador_refund_requests;
    CREATE POLICY "Administradores gerenciam solicitações de reembolso"
      ON public.ambassador_refund_requests
      FOR SELECT
      TO authenticated
      USING (public.is_super_admin());
    REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE public.ambassador_refund_requests
    FROM PUBLIC, anon, authenticated;
  END IF;
END $$;

-- ------------------------------------------------------------------------------
-- 2. [MED-02] Blindar public.legal_consents contra INSERT direto via PostgREST
-- ------------------------------------------------------------------------------
DO $$
BEGIN
  IF to_regclass('public.legal_consents') IS NOT NULL THEN
    DROP POLICY IF EXISTS "Users can insert own legal consents" ON public.legal_consents;
    REVOKE ALL ON TABLE public.legal_consents FROM PUBLIC, anon, authenticated;
    GRANT SELECT ON TABLE public.legal_consents TO authenticated;
    GRANT SELECT, INSERT ON TABLE public.legal_consents TO service_role;
  END IF;
END $$;

-- ------------------------------------------------------------------------------
-- 3. [MED-03] Restringir league_integrity_flags e league_integrity_audit_log
-- ------------------------------------------------------------------------------
DO $$
BEGIN
  IF to_regclass('public.league_integrity_flags') IS NOT NULL THEN
    DROP POLICY IF EXISTS "Acesso estrito a admins em league_integrity_flags" ON public.league_integrity_flags;
    DROP POLICY IF EXISTS "Acesso estrito a super_admins em league_integrity_flags" ON public.league_integrity_flags;
    CREATE POLICY "Acesso estrito a super_admins em league_integrity_flags"
      ON public.league_integrity_flags
      FOR ALL
      TO authenticated
      USING (public.is_super_admin())
      WITH CHECK (public.is_super_admin());
  END IF;

  IF to_regclass('public.league_integrity_audit_log') IS NOT NULL THEN
    DROP POLICY IF EXISTS "Acesso estrito a admins em league_integrity_audit_log" ON public.league_integrity_audit_log;
    DROP POLICY IF EXISTS "Leitura de audit log restrita a super_admins" ON public.league_integrity_audit_log;
    CREATE POLICY "Leitura de audit log restrita a super_admins"
      ON public.league_integrity_audit_log
      FOR SELECT
      TO authenticated
      USING (public.is_super_admin());

    REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE public.league_integrity_audit_log
    FROM PUBLIC, anon, authenticated;
  END IF;
END $$;

-- ------------------------------------------------------------------------------
-- 4. [CRIT-01] Preservar registros fiscais (ON DELETE SET NULL) ao deletar auth.users
-- ------------------------------------------------------------------------------
DO $$
DECLARE
  v_rec RECORD;
  v_targets CONSTANT TEXT[][] := ARRAY[
    ARRAY['orders', 'user_id'],
    ARRAY['ambassador_withdrawals', 'user_id'],
    ARRAY['ambassador_referrals', 'referrer_id'],
    ARRAY['ambassador_refund_requests', 'user_id']
  ];
  v_tbl TEXT;
  v_col TEXT;
BEGIN
  FOR i IN 1..array_length(v_targets, 1) LOOP
    v_tbl := v_targets[i][1];
    v_col := v_targets[i][2];

    IF to_regclass('public.' || v_tbl) IS NULL THEN
      CONTINUE;
    END IF;

    -- Permite NULL para preservação fiscal anônima após exclusão de auth.users
    EXECUTE format('ALTER TABLE public.%I ALTER COLUMN %I DROP NOT NULL', v_tbl, v_col);

    -- Substitui qualquer FK existente para auth.users por ON DELETE SET NULL
    FOR v_rec IN
      SELECT c.conname
      FROM pg_constraint c
      JOIN pg_class cl ON cl.oid = c.conrelid
      JOIN pg_namespace ns ON ns.oid = cl.relnamespace
      JOIN pg_attribute a ON a.attrelid = cl.oid AND a.attnum = ANY(c.conkey)
      WHERE ns.nspname = 'public'
        AND cl.relname = v_tbl
        AND a.attname = v_col
        AND c.contype = 'f'
    LOOP
      EXECUTE format('ALTER TABLE public.%I DROP CONSTRAINT %I', v_tbl, v_rec.conname);
    END LOOP;

    EXECUTE format(
      'ALTER TABLE public.%I ADD CONSTRAINT %I FOREIGN KEY (%I) REFERENCES auth.users(id) ON DELETE SET NULL',
      v_tbl,
      v_tbl || '_' || v_col || '_fkey',
      v_col
    );
  END LOOP;
END $$;

-- ------------------------------------------------------------------------------
-- 5. [CRIT-01] Corrigir purge_user_personal_data(UUID) (audit_logs + question_reports)
-- ------------------------------------------------------------------------------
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

  -- Anonimiza PII residual em reportes de questões antes da exclusão de auth.users
  UPDATE public.question_reports
     SET user_name = NULL,
         user_email = NULL
   WHERE user_id = p_user_id;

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

  -- Registra evento de auditoria de exclusão definitiva usando o schema canônico de public.audit_logs
  INSERT INTO public.audit_logs (
    user_id,
    user_role,
    action,
    entity_type,
    entity_id,
    new_values,
    reason
  )
  VALUES (
    p_user_id,
    'system',
    'LGPD_HARD_DELETE_COMPLETED',
    'user',
    p_user_id::text,
    jsonb_build_object(
      'purged_at', NOW(),
      'original_deleted_at', v_deleted_at,
      'retention_basis', 'lgpd_legal_obligation_and_defense_only'
    ),
    'Purga automática LGPD após encerramento da carência de 30 dias.'
  );

  RETURN jsonb_build_object('purged', TRUE, 'user_id', p_user_id);
END;
$$;

REVOKE ALL ON FUNCTION public.purge_user_personal_data(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.purge_user_personal_data(UUID) TO service_role;

-- ------------------------------------------------------------------------------
-- 6. [LOW-02] Excluir pedidos com estorno em andamento do saldo sacável
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.request_ambassador_withdrawal_atomic(
  p_user_id UUID,
  p_amount NUMERIC,
  p_pix_key TEXT,
  p_pix_key_type TEXT,
  p_min_sales INTEGER DEFAULT 3
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_valid_sales_count INTEGER := 0;
  v_matured_commission NUMERIC(12, 2) := 0;
  v_withdrawn_balance NUMERIC(12, 2) := 0;
  v_available_balance NUMERIC(12, 2) := 0;
  v_inserted RECORD;
BEGIN
  IF p_user_id IS NULL OR p_amount IS NULL OR p_amount <= 0 THEN
    RETURN jsonb_build_object(
      'success', false,
      'message', 'Valor solicitado inválido.'
    );
  END IF;

  -- Lock transacional exclusivo por usuário (serializa requisições concorrentes em múltiplas lambdas)
  PERFORM pg_advisory_xact_lock(hashtext('ambassador_withdraw_' || p_user_id::text));

  SELECT
    COUNT(*)::INTEGER,
    COALESCE(SUM(ar.commission_amount), 0)::NUMERIC(12, 2)
  INTO v_valid_sales_count, v_matured_commission
  FROM public.ambassador_referrals ar
  LEFT JOIN public.orders o ON o.id = ar.order_id
  WHERE ar.referrer_id = p_user_id
    AND ar.status = 'confirmed'
    AND ar.matures_at <= NOW()
    AND (o.id IS NULL OR o.refund_requested_at IS NULL);

  IF v_valid_sales_count < p_min_sales THEN
    RETURN jsonb_build_object(
      'success', false,
      'message', format(
        'Saque bloqueado. Você precisa de pelo menos %s indicações válidas (7+ dias) para liberar saques via PIX.',
        p_min_sales
      )
    );
  END IF;

  SELECT COALESCE(SUM(amount), 0)::NUMERIC(12, 2)
  INTO v_withdrawn_balance
  FROM public.ambassador_withdrawals
  WHERE user_id = p_user_id
    AND status <> 'rejected';

  v_available_balance := GREATEST(0, ROUND(v_matured_commission - v_withdrawn_balance, 2));

  IF ROUND(p_amount, 2) > v_available_balance THEN
    RETURN jsonb_build_object(
      'success', false,
      'message', format(
        'Valor solicitado excede o saldo disponível liberado (R$ %s).',
        replace(to_char(v_available_balance, 'FM999999990.00'), '.', ',')
      )
    );
  END IF;

  INSERT INTO public.ambassador_withdrawals (
    user_id,
    amount,
    pix_key,
    pix_key_type,
    valid_referrals_count,
    status,
    requested_at
  )
  VALUES (
    p_user_id,
    ROUND(p_amount, 2),
    BTRIM(p_pix_key),
    p_pix_key_type,
    v_valid_sales_count,
    'pending',
    NOW()
  )
  RETURNING id, amount, pix_key, pix_key_type, requested_at, status
  INTO v_inserted;

  RETURN jsonb_build_object(
    'success', true,
    'withdrawal', jsonb_build_object(
      'id', v_inserted.id,
      'amount', v_inserted.amount,
      'pixKey', v_inserted.pix_key,
      'pixKeyType', v_inserted.pix_key_type,
      'requestedAt', v_inserted.requested_at,
      'status', v_inserted.status
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.request_ambassador_withdrawal_atomic(UUID, NUMERIC, TEXT, TEXT, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.request_ambassador_withdrawal_atomic(UUID, NUMERIC, TEXT, TEXT, INTEGER) TO service_role;

-- ------------------------------------------------------------------------------
-- 7. [LOW-03] Defesa em profundidade no trigger protect_profile_sensitive_fields
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.protect_profile_sensitive_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  IF current_user IN ('service_role', 'postgres', 'supabase_admin', 'supabase_auth_admin') THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    NEW.role := 'student';
    NEW.subscription_plan := 'free';
    NEW.subscription_status := 'inactive';
    NEW.subscription_duration := NULL;
    NEW.subscription_started_at := NULL;
    NEW.subscription_expires_at := NULL;
    NEW.guarantee_expires_at := NULL;
    NEW.deleted_at := NULL;
    NEW.deletion_scheduled_for := NULL;
    NEW.deletion_cancel_token_hash := NULL;
    RETURN NEW;
  END IF;

  IF NEW.role IS DISTINCT FROM OLD.role
     OR NEW.email IS DISTINCT FROM OLD.email
     OR NEW.subscription_plan IS DISTINCT FROM OLD.subscription_plan
     OR NEW.subscription_status IS DISTINCT FROM OLD.subscription_status
     OR NEW.subscription_duration IS DISTINCT FROM OLD.subscription_duration
     OR NEW.subscription_started_at IS DISTINCT FROM OLD.subscription_started_at
     OR NEW.subscription_expires_at IS DISTINCT FROM OLD.subscription_expires_at
     OR NEW.guarantee_expires_at IS DISTINCT FROM OLD.guarantee_expires_at
     OR NEW.referral_code IS DISTINCT FROM OLD.referral_code
     OR NEW.referred_by_code IS DISTINCT FROM OLD.referred_by_code
     OR NEW.deleted_at IS DISTINCT FROM OLD.deleted_at
     OR NEW.deletion_scheduled_for IS DISTINCT FROM OLD.deletion_scheduled_for
     OR NEW.deletion_cancel_token_hash IS DISTINCT FROM OLD.deletion_cancel_token_hash
     OR NEW.terms_version IS DISTINCT FROM OLD.terms_version
     OR NEW.terms_accepted_at IS DISTINCT FROM OLD.terms_accepted_at
     OR NEW.is_adult_or_supervised IS DISTINCT FROM OLD.is_adult_or_supervised THEN
    RAISE EXCEPTION 'Acesso negado: colunas de privilégios, e-mail, assinatura, indicação e LGPD são exclusivas do servidor.';
  END IF;

  RETURN NEW;
END;
$$;
