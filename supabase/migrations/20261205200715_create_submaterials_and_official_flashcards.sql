-- ==============================================================================
-- MIGRAÇÃO ADITIVA: SUBMATERIAIS POR SUBFOCO & FLASHCARDS OFICIAIS
-- Banco Residência Médica — Supabase PostgreSQL
-- Escopo (100% aditivo — não altera study_materials nem tabelas de recorrência):
--   1. public.study_submaterials: 1 capítulo modular por Subfoco (Nível 4)
--      ligado ao Foco (Nível 3), ordenado por lógica didática.
--   2. public.official_flashcards: acervo oficial Frente/Verso classificado em
--      'essential' (Essencial) e 'standard' (Não Essencial).
-- ==============================================================================

BEGIN;

-- ------------------------------------------------------------------------------
-- 1. STUDY SUBMATERIALS (1 por Subfoco dentro do Foco)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.study_submaterials (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  material_id      TEXT REFERENCES public.study_materials(id) ON DELETE SET NULL,
  focus_key        TEXT NOT NULL,
  node_key         TEXT NOT NULL REFERENCES public.taxonomy_nodes(node_key) ON DELETE RESTRICT,
  chapter_order    INTEGER NOT NULL DEFAULT 1 CHECK (chapter_order >= 1),
  title            TEXT NOT NULL,
  markdown_content TEXT NOT NULL,
  heat_score       NUMERIC(5,2) NOT NULL DEFAULT 0 CHECK (heat_score >= 0 AND heat_score <= 100),
  inline_questions JSONB NOT NULL DEFAULT '[]'::jsonb,
  guideline_ids    TEXT[] NOT NULL DEFAULT '{}',
  status           TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT uq_study_submaterials_focus_node UNIQUE (focus_key, node_key)
);

CREATE INDEX IF NOT EXISTS idx_study_submaterials_focus_order
  ON public.study_submaterials(focus_key, chapter_order ASC)
  WHERE status = 'published';

CREATE INDEX IF NOT EXISTS idx_study_submaterials_material_id
  ON public.study_submaterials(material_id)
  WHERE material_id IS NOT NULL;

-- ------------------------------------------------------------------------------
-- 2. OFFICIAL FLASHCARDS (Essenciais vs Não Essenciais)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.official_flashcards (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  node_key            TEXT NOT NULL REFERENCES public.taxonomy_nodes(node_key) ON DELETE RESTRICT,
  focus_key           TEXT NOT NULL,
  especialidade       TEXT NOT NULL,
  tema                TEXT NOT NULL,
  foco                TEXT NOT NULL,
  subfoco             TEXT,
  sub_subfoco         TEXT,
  front               TEXT NOT NULL,
  back                TEXT NOT NULL,
  commentary          TEXT,
  priority            TEXT NOT NULL DEFAULT 'essential' CHECK (priority IN ('essential', 'standard')),
  guideline_ref       TEXT,
  source_question_ids TEXT[] NOT NULL DEFAULT '{}',
  status              TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_official_flashcards_focus_priority
  ON public.official_flashcards(focus_key, priority)
  WHERE status = 'published';

CREATE INDEX IF NOT EXISTS idx_official_flashcards_node
  ON public.official_flashcards(node_key)
  WHERE status = 'published';

-- ------------------------------------------------------------------------------
-- 3. ROW LEVEL SECURITY (RLS) & PERMISSÕES
-- ------------------------------------------------------------------------------
ALTER TABLE public.study_submaterials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.official_flashcards ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated select published study_submaterials" ON public.study_submaterials;
CREATE POLICY "Authenticated select published study_submaterials"
  ON public.study_submaterials
  FOR SELECT
  TO authenticated
  USING (status = 'published');

DROP POLICY IF EXISTS "Service role full access study_submaterials" ON public.study_submaterials;
CREATE POLICY "Service role full access study_submaterials"
  ON public.study_submaterials
  FOR ALL
  TO service_role
  USING (TRUE)
  WITH CHECK (TRUE);

DROP POLICY IF EXISTS "Authenticated select published official_flashcards" ON public.official_flashcards;
CREATE POLICY "Authenticated select published official_flashcards"
  ON public.official_flashcards
  FOR SELECT
  TO authenticated
  USING (status = 'published');

DROP POLICY IF EXISTS "Service role full access official_flashcards" ON public.official_flashcards;
CREATE POLICY "Service role full access official_flashcards"
  ON public.official_flashcards
  FOR ALL
  TO service_role
  USING (TRUE)
  WITH CHECK (TRUE);

REVOKE ALL ON public.study_submaterials FROM PUBLIC, anon;
REVOKE ALL ON public.official_flashcards FROM PUBLIC, anon;

GRANT SELECT ON public.study_submaterials TO authenticated;
GRANT SELECT ON public.official_flashcards TO authenticated;
GRANT ALL ON public.study_submaterials TO service_role;
GRANT ALL ON public.official_flashcards TO service_role;

COMMIT;

NOTIFY pgrst, 'reload schema';
