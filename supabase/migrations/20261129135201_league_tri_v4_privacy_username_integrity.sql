-- ==============================================================================
-- MIGRAÇÃO: LIGA TRI v4.1 (Op2), USERNAME ÚNICO, PRIVACIDADE E ANTIFRAUDE ADMIN
-- ==============================================================================
BEGIN;
SET LOCAL lock_timeout = '5s';

-- ------------------------------------------------------------------------------
-- 1. PERFIS: USERNAME ÚNICO E CONTROLES DE PRIVACIDADE DO RANKING
-- ------------------------------------------------------------------------------
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS username TEXT,
  ADD COLUMN IF NOT EXISTS ranking_opt_out BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS public_profile_enabled BOOLEAN NOT NULL DEFAULT true;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'profiles_username_format_check'
      AND conrelid = 'public.profiles'::regclass
  ) THEN
    ALTER TABLE public.profiles
      ADD CONSTRAINT profiles_username_format_check
      CHECK (username IS NULL OR username ~ '^[a-zA-Z0-9._-]{3,24}$');
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS idx_profiles_username_lower_unique
  ON public.profiles (LOWER(username))
  WHERE username IS NOT NULL AND btrim(username) <> '';

CREATE INDEX IF NOT EXISTS idx_profiles_ranking_opt_out
  ON public.profiles (ranking_opt_out);

-- ------------------------------------------------------------------------------
-- 2. RESPOSTAS: PRESERVAÇÃO IMUTÁVEL DA 1ª TENTATIVA (PARA LIGA TRI E ANTIFRAUDE)
-- ------------------------------------------------------------------------------
ALTER TABLE public.user_answers
  ADD COLUMN IF NOT EXISTS first_answered_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS first_is_correct BOOLEAN;

UPDATE public.user_answers
SET
  first_answered_at = COALESCE(
    first_answered_at,
    CASE
      WHEN jsonb_typeof(attempts) = 'array'
        AND jsonb_array_length(attempts) > 0
        AND (attempts->0->>'timestamp') ~ '^[0-9]+(\.[0-9]+)?$'
      THEN to_timestamp(((attempts->0->>'timestamp')::double precision) / 1000.0)
      ELSE answered_at
    END
  ),
  first_is_correct = COALESCE(
    first_is_correct,
    CASE
      WHEN jsonb_typeof(attempts) = 'array'
        AND jsonb_array_length(attempts) > 0
        AND attempts->0 ? 'isCorrect'
      THEN (attempts->0->>'isCorrect')::boolean
      ELSE is_correct
    END
  )
WHERE first_answered_at IS NULL OR first_is_correct IS NULL;

CREATE INDEX IF NOT EXISTS idx_user_answers_first_answered_at
  ON public.user_answers (first_answered_at DESC)
  WHERE written_answer IS NULL;

-- Atualiza persist_study_answer preservando first_answered_at e first_is_correct imutáveis
CREATE OR REPLACE FUNCTION public.persist_study_answer(
  p_student_id uuid,
  p_question_id text,
  p_attempt_id uuid,
  p_answer jsonb,
  p_daily_limit int DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  previous_submission public.study_answer_submissions%ROWTYPE;
  answered_at timestamptz;
  day_start timestamptz;
  answer_letter text := p_answer->>'selected_option';
  written_answer text := p_answer->>'written_answer';
  correct boolean := COALESCE((p_answer->>'is_correct')::boolean, false);
  reviewed boolean := COALESCE((p_answer->>'reviewed')::boolean, false);
  attempt jsonb;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('ua_quota_guard_' || p_student_id::text));

  SELECT * INTO previous_submission FROM public.study_answer_submissions s
  WHERE s.user_id = p_student_id AND s.attempt_id = p_attempt_id;
  IF FOUND THEN
    IF previous_submission.question_id <> p_question_id THEN
      RAISE EXCEPTION 'Identificador de tentativa pertence a outra questão' USING ERRCODE = '22023';
    END IF;
    RETURN jsonb_build_object('answered_at', previous_submission.answered_at, 'accepted', true);
  END IF;

  answered_at := clock_timestamp();
  day_start := date_trunc('day', answered_at, 'UTC');
  IF p_daily_limit IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.user_answers a
    WHERE a.user_id = p_student_id AND a.question_id = p_question_id AND a.answered_at >= day_start
  ) AND (
    SELECT count(*) FROM public.user_answers a
    WHERE a.user_id = p_student_id AND a.answered_at >= day_start
  ) >= p_daily_limit THEN
    RETURN jsonb_build_object('accepted', false);
  END IF;

  attempt := CASE WHEN written_answer IS NULL THEN jsonb_build_array(jsonb_build_object(
    'letter', answer_letter, 'isCorrect', correct, 'timestamp', FLOOR(EXTRACT(epoch FROM answered_at) * 1000)
  )) ELSE '[]'::jsonb END;

  INSERT INTO public.user_answers AS a (
    user_id, question_id, selected_option, is_correct, answered_at,
    first_answered_at, first_is_correct,
    specialty, tema, foco, subfoco, difficulty, banca, year,
    status_retrial, attempts, student_notes, error_reason, reviewed_at, written_answer
  ) VALUES (
    p_student_id, p_question_id, COALESCE(answer_letter, ''), correct, answered_at,
    answered_at, correct,
    p_answer->>'specialty', p_answer->>'tema', p_answer->>'foco', p_answer->>'subfoco',
    p_answer->>'difficulty', p_answer->>'banca', (p_answer->>'year')::int,
    CASE WHEN written_answer IS NOT NULL THEN NULL WHEN NOT correct THEN 'pendente' END,
    attempt, p_answer->>'student_notes', p_answer->>'error_reason',
    CASE WHEN reviewed THEN answered_at END, written_answer
  )
  ON CONFLICT (user_id, question_id) DO UPDATE SET
    selected_option = EXCLUDED.selected_option,
    is_correct = EXCLUDED.is_correct,
    answered_at = EXCLUDED.answered_at,
    first_answered_at = COALESCE(a.first_answered_at, EXCLUDED.first_answered_at),
    first_is_correct = COALESCE(a.first_is_correct, EXCLUDED.first_is_correct),
    specialty = EXCLUDED.specialty,
    tema = EXCLUDED.tema,
    foco = EXCLUDED.foco,
    subfoco = EXCLUDED.subfoco,
    difficulty = EXCLUDED.difficulty,
    banca = EXCLUDED.banca,
    year = EXCLUDED.year,
    student_notes = COALESCE(EXCLUDED.student_notes, a.student_notes),
    error_reason = COALESCE(EXCLUDED.error_reason, a.error_reason),
    reviewed_at = COALESCE(EXCLUDED.reviewed_at, a.reviewed_at),
    written_answer = EXCLUDED.written_answer,
    status_retrial = CASE
      WHEN EXCLUDED.written_answer IS NOT NULL THEN NULL
      WHEN NOT EXCLUDED.is_correct THEN 'pendente'
      WHEN a.status_retrial IN ('pendente', 'recuperado') AND a.written_answer IS NULL THEN 'recuperado'
    END,
    attempts = (
      SELECT COALESCE(jsonb_agg(item.value ORDER BY item.position), '[]'::jsonb)
      FROM (
        SELECT value, position
        FROM jsonb_array_elements(CASE WHEN jsonb_typeof(a.attempts) = 'array' THEN a.attempts ELSE '[]'::jsonb END
          || EXCLUDED.attempts) WITH ORDINALITY AS entries(value, position)
        ORDER BY position DESC LIMIT 30
      ) item
    );

  INSERT INTO public.study_answer_submissions (user_id, attempt_id, question_id, answered_at)
  VALUES (p_student_id, p_attempt_id, p_question_id, answered_at);
  RETURN jsonb_build_object('answered_at', answered_at, 'accepted', true);
END;
$$;

REVOKE ALL ON FUNCTION public.persist_study_answer(uuid, text, uuid, jsonb, int) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.persist_study_answer(uuid, text, uuid, jsonb, int) TO service_role;

-- ------------------------------------------------------------------------------
-- 3. SNAPSHOTS MENSAIS IMUTÁVEIS DE MEDALHAS DA LIGA
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.league_monthly_snapshots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  league_month TEXT NOT NULL CHECK (league_month ~ '^[0-9]{4}-[0-9]{2}$'),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  league_score NUMERIC(5,2) NOT NULL DEFAULT 0.00,
  percentile NUMERIC(4,1) NOT NULL DEFAULT 0.0,
  league_tier TEXT NOT NULL CHECK (
    league_tier IN ('ferro', 'bronze', 'prata', 'ouro', 'esmeralda', 'diamante', 'rubi', 'ametista')
  ),
  rank_position INTEGER NOT NULL CHECK (rank_position >= 1),
  total_eligible INTEGER NOT NULL CHECK (total_eligible >= 1),
  valid_month_answers INTEGER NOT NULL DEFAULT 0,
  component_p NUMERIC(5,4) NOT NULL DEFAULT 0.0000,
  component_b NUMERIC(5,4) NOT NULL DEFAULT 0.0000,
  component_c NUMERIC(5,4) NOT NULL DEFAULT 0.0000,
  closed_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  UNIQUE (league_month, user_id)
);

CREATE INDEX IF NOT EXISTS idx_league_snapshots_user_month
  ON public.league_monthly_snapshots (user_id, league_month DESC);
CREATE INDEX IF NOT EXISTS idx_league_snapshots_month_rank
  ON public.league_monthly_snapshots (league_month, rank_position ASC);

ALTER TABLE public.league_monthly_snapshots ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Leitura de medalhas proprias ou de perfis publicos" ON public.league_monthly_snapshots;
CREATE POLICY "Leitura de medalhas proprias ou de perfis publicos"
  ON public.league_monthly_snapshots
  FOR SELECT
  TO authenticated
  USING (
    auth.uid() = user_id
    OR public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = league_monthly_snapshots.user_id
        AND p.ranking_opt_out = false
        AND p.public_profile_enabled = true
    )
  );

-- Escrita apenas por service_role / admin
DROP POLICY IF EXISTS "Escrita de snapshots restrita a admins" ON public.league_monthly_snapshots;
CREATE POLICY "Escrita de snapshots restrita a admins"
  ON public.league_monthly_snapshots
  FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- ------------------------------------------------------------------------------
-- 4. INTEGRIDADE & QUARENTENA ANTIFRAUDE (EXCLUSIVO ADMIN / SERVICE ROLE)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.league_integrity_flags (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  league_month TEXT NOT NULL CHECK (league_month ~ '^[0-9]{4}-[0-9]{2}$'),
  status TEXT NOT NULL DEFAULT 'quarantined' CHECK (
    status IN ('quarantined', 'cleared', 'suspended_month', 'suspended_permanent')
  ),
  risk_score INTEGER NOT NULL DEFAULT 0 CHECK (risk_score BETWEEN 0 AND 100),
  reasons JSONB NOT NULL DEFAULT '[]'::jsonb,
  evidence JSONB NOT NULL DEFAULT '{}'::jsonb,
  auto_quarantined BOOLEAN NOT NULL DEFAULT true,
  detected_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  reviewed_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  admin_notes TEXT,
  cooldown_until TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  UNIQUE (user_id, league_month)
);

CREATE INDEX IF NOT EXISTS idx_league_integrity_status_risk
  ON public.league_integrity_flags (status, risk_score DESC, detected_at DESC);
CREATE INDEX IF NOT EXISTS idx_league_integrity_user
  ON public.league_integrity_flags (user_id, league_month DESC);

ALTER TABLE public.league_integrity_flags ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Acesso estrito a admins em league_integrity_flags" ON public.league_integrity_flags;
CREATE POLICY "Acesso estrito a admins em league_integrity_flags"
  ON public.league_integrity_flags
  FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE TABLE IF NOT EXISTS public.league_integrity_audit_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  flag_id UUID NOT NULL REFERENCES public.league_integrity_flags(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  admin_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  previous_status TEXT,
  new_status TEXT NOT NULL,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_league_integrity_audit_flag
  ON public.league_integrity_audit_log (flag_id, created_at DESC);

ALTER TABLE public.league_integrity_audit_log ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Acesso estrito a admins em league_integrity_audit_log" ON public.league_integrity_audit_log;
CREATE POLICY "Acesso estrito a admins em league_integrity_audit_log"
  ON public.league_integrity_audit_log
  FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

COMMIT;
