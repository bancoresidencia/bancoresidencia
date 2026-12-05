-- ==============================================================================
-- MIGRAÇÃO ADITIVA: INSIGHTS QUALITATIVOS DO MAPA DE RECORRÊNCIA NOS MATERIAIS
-- Banco Residência Médica — Supabase PostgreSQL
-- Escopo:
--   Armazena explicação clínica do subfoco (focus_explanation), padrão de
--   cobrança da banca (how_it_charges) e principal armadilha (trap_alert),
--   ancorados nos nós da tabela public.taxonomy_nodes e rastreados por IDs.
-- ==============================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS public.focus_recurrence_insights (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  node_key            TEXT NOT NULL REFERENCES public.taxonomy_nodes(node_key) ON DELETE CASCADE,
  institution_key     TEXT NOT NULL DEFAULT '__ALL__',
  focus_explanation   TEXT NOT NULL,
  how_it_charges      TEXT NOT NULL,
  trap_alert          TEXT,
  source_question_ids TEXT[] NOT NULL DEFAULT '{}',
  model_version       TEXT NOT NULL DEFAULT 'gemini-grounded-v1',
  status              TEXT NOT NULL DEFAULT 'certified'
    CHECK (status IN ('draft', 'certified', 'archived')),
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT uq_focus_recurrence_insights_node_inst
    UNIQUE (node_key, institution_key)
);

CREATE INDEX IF NOT EXISTS idx_focus_recurrence_insights_node
  ON public.focus_recurrence_insights(node_key)
  WHERE status = 'certified';

CREATE INDEX IF NOT EXISTS idx_focus_recurrence_insights_inst
  ON public.focus_recurrence_insights(institution_key, node_key)
  WHERE status = 'certified';

ALTER TABLE public.focus_recurrence_insights ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated select certified focus_recurrence_insights" ON public.focus_recurrence_insights;
CREATE POLICY "Authenticated select certified focus_recurrence_insights"
  ON public.focus_recurrence_insights
  FOR SELECT
  TO authenticated
  USING (status = 'certified');

DROP POLICY IF EXISTS "Service role full access focus_recurrence_insights" ON public.focus_recurrence_insights;
CREATE POLICY "Service role full access focus_recurrence_insights"
  ON public.focus_recurrence_insights
  FOR ALL
  TO service_role
  USING (TRUE)
  WITH CHECK (TRUE);

REVOKE ALL ON public.focus_recurrence_insights FROM PUBLIC, anon;
GRANT SELECT ON public.focus_recurrence_insights TO authenticated;
GRANT ALL ON public.focus_recurrence_insights TO service_role;

COMMIT;

NOTIFY pgrst, 'reload schema';
