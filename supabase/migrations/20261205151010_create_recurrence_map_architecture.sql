-- ==============================================================================
-- MIGRAÇÃO ADITIVA: ARQUITETURA DO MOTOR DE RECORRÊNCIA ESTATÍSTICA & /mapas
-- Banco Residência Médica — Supabase PostgreSQL
-- Escopo (100% aditivo — não altera nenhuma tabela ou migração existente):
--   1. public.taxonomy_nodes: árvore canônica de 5 níveis
--      (1=especialidade, 2=tema, 3=foco, 4=subfoco, 5=sub_subfoco)
--   2. public.recurrence_snapshots: versionamento e publicação atômica do censo
--   3. public.recurrence_metrics: métricas determinísticas nos 5 níveis
--      (Geral + por Instituição + por Modalidade + série anual by_year)
--   4. public.institution_recurrence_profiles: resumo consolidado por instituição
--   5. public.institution_recurrence_similarity: matriz de similaridade entre
--      instituições em Nível 2 (Tema) e Nível 3 (Foco)
-- ==============================================================================

BEGIN;

-- ------------------------------------------------------------------------------
-- 1. TAXONOMY NODES (5 Níveis Canônicos)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.taxonomy_nodes (
  node_key         TEXT PRIMARY KEY,
  level            SMALLINT NOT NULL CHECK (level BETWEEN 1 AND 5),
  level_name       TEXT NOT NULL CHECK (level_name IN ('especialidade', 'tema', 'foco', 'subfoco', 'sub_subfoco')),
  parent_key       TEXT REFERENCES public.taxonomy_nodes(node_key) ON DELETE CASCADE,
  especialidade    TEXT NOT NULL,
  tema             TEXT,
  foco             TEXT,
  subfoco          TEXT,
  sub_subfoco      TEXT,
  label            TEXT NOT NULL,
  slug             TEXT NOT NULL,
  material_slug    TEXT,
  order_index      INTEGER NOT NULL DEFAULT 0,
  taxonomy_version TEXT NOT NULL DEFAULT '3.0.0',
  is_active        BOOLEAN NOT NULL DEFAULT TRUE,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_taxonomy_nodes_level_order
  ON public.taxonomy_nodes(level, order_index)
  WHERE is_active = TRUE;

CREATE INDEX IF NOT EXISTS idx_taxonomy_nodes_parent_order
  ON public.taxonomy_nodes(parent_key, order_index)
  WHERE is_active = TRUE;

CREATE INDEX IF NOT EXISTS idx_taxonomy_nodes_material_slug
  ON public.taxonomy_nodes(material_slug)
  WHERE material_slug IS NOT NULL;

-- ------------------------------------------------------------------------------
-- 2. RECURRENCE SNAPSHOTS (Publicação Atômica e Auditoria)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.recurrence_snapshots (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  run_key                  TEXT UNIQUE NOT NULL,
  taxonomy_version         TEXT NOT NULL DEFAULT '3.0.0',
  year_min                 INTEGER,
  year_max                 INTEGER,
  total_questions_scanned  INTEGER NOT NULL DEFAULT 0 CHECK (total_questions_scanned >= 0),
  institutions_count       INTEGER NOT NULL DEFAULT 0 CHECK (institutions_count >= 0),
  status                   TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'certified', 'archived')),
  audit_hash               TEXT,
  notes                    TEXT,
  created_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  certified_at             TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_recurrence_snapshots_status_certified
  ON public.recurrence_snapshots(status, certified_at DESC);

-- ------------------------------------------------------------------------------
-- 3. RECURRENCE METRICS (Fato Multi-Nível: Geral + Instituição + Modalidade)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.recurrence_metrics (
  id                     BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  snapshot_id            UUID NOT NULL REFERENCES public.recurrence_snapshots(id) ON DELETE CASCADE,
  scope_type             TEXT NOT NULL CHECK (scope_type IN ('general', 'institution')),
  institution_key        TEXT NOT NULL DEFAULT '__ALL__',
  modalidade             TEXT NOT NULL DEFAULT 'ALL'
    CHECK (modalidade IN ('ALL', 'Acesso Direto', 'R+', 'Revalida', 'Título de Especialista')),
  node_key               TEXT NOT NULL REFERENCES public.taxonomy_nodes(node_key) ON DELETE RESTRICT,
  level                  SMALLINT NOT NULL CHECK (level BETWEEN 1 AND 5),
  parent_key             TEXT,
  question_count         INTEGER NOT NULL DEFAULT 0 CHECK (question_count >= 0),
  parent_total_questions INTEGER NOT NULL DEFAULT 0 CHECK (parent_total_questions >= 0),
  scope_total_questions  INTEGER NOT NULL DEFAULT 0 CHECK (scope_total_questions >= 0),
  pct_within_parent      NUMERIC(5,2) NOT NULL DEFAULT 0 CHECK (pct_within_parent >= 0 AND pct_within_parent <= 100),
  pct_of_scope           NUMERIC(6,3) NOT NULL DEFAULT 0 CHECK (pct_of_scope >= 0 AND pct_of_scope <= 100),
  weighted_score         NUMERIC(12,3) NOT NULL DEFAULT 0 CHECK (weighted_score >= 0),
  heat_score             NUMERIC(5,2) NOT NULL DEFAULT 0 CHECK (heat_score >= 0 AND heat_score <= 100),
  priority_tier          TEXT NOT NULL DEFAULT 'baixa' CHECK (priority_tier IN ('critica', 'alta', 'media', 'baixa')),
  trend                  TEXT NOT NULL DEFAULT 'insuficiente' CHECK (trend IN ('alta', 'estavel', 'queda', 'insuficiente')),
  is_reliable_sample     BOOLEAN NOT NULL DEFAULT FALSE,
  by_year                JSONB NOT NULL DEFAULT '{}'::jsonb,
  difficulty_breakdown   JSONB NOT NULL DEFAULT '{}'::jsonb,

  CONSTRAINT uq_recurrence_metrics_cell
    UNIQUE (snapshot_id, scope_type, institution_key, modalidade, node_key)
);

CREATE INDEX IF NOT EXISTS idx_rec_metrics_browse
  ON public.recurrence_metrics(snapshot_id, scope_type, institution_key, modalidade, level, question_count DESC);

CREATE INDEX IF NOT EXISTS idx_rec_metrics_drilldown
  ON public.recurrence_metrics(snapshot_id, scope_type, institution_key, modalidade, parent_key, question_count DESC);

CREATE INDEX IF NOT EXISTS idx_rec_metrics_node_compare
  ON public.recurrence_metrics(snapshot_id, node_key, scope_type, modalidade, question_count DESC);

-- ------------------------------------------------------------------------------
-- 4. INSTITUTION RECURRENCE PROFILES (Resumo Consolidado por Instituição)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.institution_recurrence_profiles (
  snapshot_id         UUID NOT NULL REFERENCES public.recurrence_snapshots(id) ON DELETE CASCADE,
  institution_key     TEXT NOT NULL,
  modalidade          TEXT NOT NULL DEFAULT 'ALL'
    CHECK (modalidade IN ('ALL', 'Acesso Direto', 'R+', 'Revalida', 'Título de Especialista')),
  institution_name    TEXT NOT NULL,
  uf                  TEXT,
  macrorregiao        TEXT,
  banca_organizadora  TEXT,
  total_questions     INTEGER NOT NULL DEFAULT 0 CHECK (total_questions >= 0),
  year_min            INTEGER,
  year_max            INTEGER,
  by_year             JSONB NOT NULL DEFAULT '{}'::jsonb,
  top_especialidades  JSONB NOT NULL DEFAULT '[]'::jsonb,
  top_temas           JSONB NOT NULL DEFAULT '[]'::jsonb,
  top_focos           JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_reliable_sample  BOOLEAN NOT NULL DEFAULT FALSE,

  PRIMARY KEY (snapshot_id, institution_key, modalidade)
);

CREATE INDEX IF NOT EXISTS idx_inst_profiles_snapshot_total
  ON public.institution_recurrence_profiles(snapshot_id, modalidade, total_questions DESC);

-- ------------------------------------------------------------------------------
-- 5. INSTITUTION RECURRENCE SIMILARITY (Nível 2 = Tema, Nível 3 = Foco)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.institution_recurrence_similarity (
  id                   BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  snapshot_id          UUID NOT NULL REFERENCES public.recurrence_snapshots(id) ON DELETE CASCADE,
  modalidade           TEXT NOT NULL DEFAULT 'ALL'
    CHECK (modalidade IN ('ALL', 'Acesso Direto', 'R+', 'Revalida', 'Título de Especialista')),
  comparison_level     SMALLINT NOT NULL CHECK (comparison_level IN (2, 3)),
  institution_a        TEXT NOT NULL,
  institution_b        TEXT NOT NULL,
  cosine_similarity    NUMERIC(6,4) NOT NULL CHECK (cosine_similarity >= 0 AND cosine_similarity <= 1),
  js_similarity        NUMERIC(6,4) NOT NULL CHECK (js_similarity >= 0 AND js_similarity <= 1),
  overlap_score        NUMERIC(6,4) NOT NULL CHECK (overlap_score >= 0 AND overlap_score <= 1),
  composite_similarity NUMERIC(6,4) NOT NULL CHECK (composite_similarity >= 0 AND composite_similarity <= 1),
  shared_top_nodes     JSONB NOT NULL DEFAULT '[]'::jsonb,
  divergent_nodes      JSONB NOT NULL DEFAULT '[]'::jsonb,
  sample_size_a        INTEGER NOT NULL CHECK (sample_size_a >= 0),
  sample_size_b        INTEGER NOT NULL CHECK (sample_size_b >= 0),

  CONSTRAINT chk_inst_similarity_order CHECK (institution_a < institution_b),
  CONSTRAINT uq_inst_similarity_pair UNIQUE (snapshot_id, modalidade, comparison_level, institution_a, institution_b)
);

CREATE INDEX IF NOT EXISTS idx_inst_sim_lookup_a
  ON public.institution_recurrence_similarity(snapshot_id, modalidade, comparison_level, institution_a, composite_similarity DESC);

CREATE INDEX IF NOT EXISTS idx_inst_sim_lookup_b
  ON public.institution_recurrence_similarity(snapshot_id, modalidade, comparison_level, institution_b, composite_similarity DESC);

-- ------------------------------------------------------------------------------
-- 6. ROW LEVEL SECURITY (RLS) & PERMISSÕES
-- Leitura: apenas usuários autenticados (e apenas snapshots certificados).
-- Acesso público/anon bloqueado (anti-scraping); controle Pro/Premium aplicado na API.
-- Escrita: exclusiva de service_role.
-- ------------------------------------------------------------------------------
ALTER TABLE public.taxonomy_nodes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recurrence_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recurrence_metrics ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.institution_recurrence_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.institution_recurrence_similarity ENABLE ROW LEVEL SECURITY;

-- taxonomy_nodes
DROP POLICY IF EXISTS "Authenticated select active taxonomy_nodes" ON public.taxonomy_nodes;
CREATE POLICY "Authenticated select active taxonomy_nodes"
  ON public.taxonomy_nodes
  FOR SELECT
  TO authenticated
  USING (is_active = TRUE);

DROP POLICY IF EXISTS "Service role full access taxonomy_nodes" ON public.taxonomy_nodes;
CREATE POLICY "Service role full access taxonomy_nodes"
  ON public.taxonomy_nodes
  FOR ALL
  TO service_role
  USING (TRUE)
  WITH CHECK (TRUE);

-- recurrence_snapshots
DROP POLICY IF EXISTS "Authenticated select certified recurrence_snapshots" ON public.recurrence_snapshots;
CREATE POLICY "Authenticated select certified recurrence_snapshots"
  ON public.recurrence_snapshots
  FOR SELECT
  TO authenticated
  USING (status = 'certified');

DROP POLICY IF EXISTS "Service role full access recurrence_snapshots" ON public.recurrence_snapshots;
CREATE POLICY "Service role full access recurrence_snapshots"
  ON public.recurrence_snapshots
  FOR ALL
  TO service_role
  USING (TRUE)
  WITH CHECK (TRUE);

-- recurrence_metrics
DROP POLICY IF EXISTS "Authenticated select certified recurrence_metrics" ON public.recurrence_metrics;
CREATE POLICY "Authenticated select certified recurrence_metrics"
  ON public.recurrence_metrics
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.recurrence_snapshots s
      WHERE s.id = snapshot_id
        AND s.status = 'certified'
    )
  );

DROP POLICY IF EXISTS "Service role full access recurrence_metrics" ON public.recurrence_metrics;
CREATE POLICY "Service role full access recurrence_metrics"
  ON public.recurrence_metrics
  FOR ALL
  TO service_role
  USING (TRUE)
  WITH CHECK (TRUE);

-- institution_recurrence_profiles
DROP POLICY IF EXISTS "Authenticated select certified institution_recurrence_profiles" ON public.institution_recurrence_profiles;
CREATE POLICY "Authenticated select certified institution_recurrence_profiles"
  ON public.institution_recurrence_profiles
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.recurrence_snapshots s
      WHERE s.id = snapshot_id
        AND s.status = 'certified'
    )
  );

DROP POLICY IF EXISTS "Service role full access institution_recurrence_profiles" ON public.institution_recurrence_profiles;
CREATE POLICY "Service role full access institution_recurrence_profiles"
  ON public.institution_recurrence_profiles
  FOR ALL
  TO service_role
  USING (TRUE)
  WITH CHECK (TRUE);

-- institution_recurrence_similarity
DROP POLICY IF EXISTS "Authenticated select certified institution_recurrence_similarity" ON public.institution_recurrence_similarity;
CREATE POLICY "Authenticated select certified institution_recurrence_similarity"
  ON public.institution_recurrence_similarity
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.recurrence_snapshots s
      WHERE s.id = snapshot_id
        AND s.status = 'certified'
    )
  );

DROP POLICY IF EXISTS "Service role full access institution_recurrence_similarity" ON public.institution_recurrence_similarity;
CREATE POLICY "Service role full access institution_recurrence_similarity"
  ON public.institution_recurrence_similarity
  FOR ALL
  TO service_role
  USING (TRUE)
  WITH CHECK (TRUE);

-- Revogações e Grants explícitos
REVOKE ALL ON public.taxonomy_nodes FROM PUBLIC, anon;
REVOKE ALL ON public.recurrence_snapshots FROM PUBLIC, anon;
REVOKE ALL ON public.recurrence_metrics FROM PUBLIC, anon;
REVOKE ALL ON public.institution_recurrence_profiles FROM PUBLIC, anon;
REVOKE ALL ON public.institution_recurrence_similarity FROM PUBLIC, anon;

GRANT SELECT ON public.taxonomy_nodes TO authenticated;
GRANT SELECT ON public.recurrence_snapshots TO authenticated;
GRANT SELECT ON public.recurrence_metrics TO authenticated;
GRANT SELECT ON public.institution_recurrence_profiles TO authenticated;
GRANT SELECT ON public.institution_recurrence_similarity TO authenticated;

GRANT ALL ON public.taxonomy_nodes TO service_role;
GRANT ALL ON public.recurrence_snapshots TO service_role;
GRANT ALL ON public.recurrence_metrics TO service_role;
GRANT ALL ON public.institution_recurrence_profiles TO service_role;
GRANT ALL ON public.institution_recurrence_similarity TO service_role;

COMMIT;

NOTIFY pgrst, 'reload schema';
