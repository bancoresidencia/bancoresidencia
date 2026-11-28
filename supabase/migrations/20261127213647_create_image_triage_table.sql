-- ==============================================================================
-- MIGRAÇÃO: TABELA DE TRIAGEM E HOMOLOGAÇÃO DE IMAGENS (image_triage)
-- Plataforma Banco Residência Médica — Supabase PostgreSQL
-- ==============================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS public.image_triage (
  source_table TEXT NOT NULL,
  question_id TEXT NOT NULL,
  code TEXT,
  status TEXT NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente', 'aprovada', 'para_correcao')),
  original_images JSONB NOT NULL DEFAULT '[]'::jsonb,
  approved_images JSONB NOT NULL DEFAULT '[]'::jsonb,
  notes TEXT,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (source_table, question_id)
);

CREATE INDEX IF NOT EXISTS idx_image_triage_status
  ON public.image_triage (status);

CREATE INDEX IF NOT EXISTS idx_image_triage_question_id
  ON public.image_triage (question_id);

CREATE INDEX IF NOT EXISTS idx_image_triage_code
  ON public.image_triage (code);

ALTER TABLE public.image_triage ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Apenas service_role gerencia image_triage" ON public.image_triage;
CREATE POLICY "Apenas service_role gerencia image_triage"
  ON public.image_triage
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

COMMIT;
