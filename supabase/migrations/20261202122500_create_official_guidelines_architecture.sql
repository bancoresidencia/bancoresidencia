  -- ==============================================================================
  -- MIGRATION: Arquitetura Isolada de Diretrizes Oficiais Vivas (Etapa 1)
  -- Plataforma Banco Residência Médica — Supabase PostgreSQL + Storage
  --
  -- Regras de Governança:
  --   1. 100% aditiva: zero alteração em tabelas de questões, views ou no bucket
  --      legado `medical-knowledge` (341 livros base).
  --   2. Bucket privado dedicado `official-guidelines` para documentos oficiais
  --      (PDF oficial, JSON integral no idioma original, JSON traduzido pt-BR e
  --      imagens/fluxogramas WebP).
  --   3. Cobertura taxonômica explícita 1:N (`guideline_taxonomy_coverage`) para
  --      garantir 100% de cobertura dos 95 temas / 786 focos da Taxonomia v3.
  --   4. Fila de cascata (`guideline_cascade_queue`) criada em estado dormente
  --      (`parked_awaiting_materials`) — não altera materiais nem flashcards até
  --      autorização futura.
  -- ==============================================================================

  BEGIN;

  -- 1. Bucket privado dedicado no Supabase Storage (100% separado de `medical-knowledge`)
  INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  VALUES (
    'official-guidelines',
    'official-guidelines',
    false,
    52428800, -- 50 MB por arquivo (PDFs oficiais extensos + JSONs integrais)
    ARRAY['application/json', 'application/pdf', 'image/webp', 'image/png']
  )
  ON CONFLICT (id) DO UPDATE SET
    public = false,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

  -- Políticas de Storage restritas a service_role e administradores
  DROP POLICY IF EXISTS "Admin read official-guidelines" ON storage.objects;
  CREATE POLICY "Admin read official-guidelines"
    ON storage.objects FOR SELECT
    TO authenticated
    USING (bucket_id = 'official-guidelines' AND public.is_admin());

  DROP POLICY IF EXISTS "Admin write official-guidelines" ON storage.objects;
  CREATE POLICY "Admin write official-guidelines"
    ON storage.objects FOR ALL
    TO service_role
    USING (bucket_id = 'official-guidelines')
    WITH CHECK (bucket_id = 'official-guidelines');

  -- 2. Tabela canônica de Diretrizes Oficiais (`public.official_guidelines`)
  CREATE TABLE IF NOT EXISTS public.official_guidelines (
    id TEXT PRIMARY KEY,
    checklist_id TEXT UNIQUE,
    slug TEXT NOT NULL UNIQUE,
    title TEXT NOT NULL,
    title_ptbr TEXT NOT NULL,
    organization TEXT NOT NULL,
    category TEXT NOT NULL CHECK (category IN ('sociedade_br', 'ministerio_saude', 'sociedade_internacional')),
    priority TEXT NOT NULL DEFAULT 'P1' CHECK (priority IN ('P0', 'P1', 'P2')),
    edition_year TEXT NOT NULL,
    publication_date DATE,
    original_language TEXT NOT NULL DEFAULT 'pt-BR' CHECK (original_language IN ('pt-BR', 'en', 'es')),
    has_ptbr_translation BOOLEAN NOT NULL DEFAULT true,
    official_url TEXT NOT NULL,
    doi TEXT,
    document_sha256 TEXT,
    is_official_verified BOOLEAN NOT NULL DEFAULT true,

    -- Vínculo primário na Taxonomia v3 (5 níveis) + temas/focos cobertos
    especialidade TEXT NOT NULL,
    tema TEXT NOT NULL,
    foco TEXT,
    subfoco TEXT,
    sub_subfoco TEXT,
    covered_temas TEXT[] NOT NULL DEFAULT '{}'::text[],
    covered_focos TEXT[] NOT NULL DEFAULT '{}'::text[],

    -- Caminhos no bucket privado `official-guidelines`
    storage_bucket TEXT NOT NULL DEFAULT 'official-guidelines',
    storage_original_json_path TEXT,
    storage_ptbr_json_path TEXT,
    storage_source_pdf_path TEXT,
    images_manifest JSONB NOT NULL DEFAULT '[]'::jsonb,
    images_count INTEGER NOT NULL DEFAULT 0,
    sections_count INTEGER NOT NULL DEFAULT 0,
    tables_count INTEGER NOT NULL DEFAULT 0,
    recommendations_count INTEGER NOT NULL DEFAULT 0,
    chunks_count INTEGER NOT NULL DEFAULT 0,

    -- Versionamento vivo e diff clínico
    is_current BOOLEAN NOT NULL DEFAULT true,
    supersedes_id TEXT REFERENCES public.official_guidelines(id) ON DELETE SET NULL,
    clinical_diff_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    status TEXT NOT NULL DEFAULT 'vigente' CHECK (status IN ('vigente', 'substituida', 'arquivada')),

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );

  CREATE INDEX IF NOT EXISTS idx_guidelines_tax ON public.official_guidelines (especialidade, tema, foco);
  CREATE INDEX IF NOT EXISTS idx_guidelines_current ON public.official_guidelines (is_current, priority) WHERE is_current = true;
  CREATE INDEX IF NOT EXISTS idx_guidelines_category ON public.official_guidelines (category, organization);
  CREATE INDEX IF NOT EXISTS idx_guidelines_covered_temas ON public.official_guidelines USING GIN (covered_temas);

  ALTER TABLE public.official_guidelines ENABLE ROW LEVEL SECURITY;

  DROP POLICY IF EXISTS "Admin read official_guidelines" ON public.official_guidelines;
  CREATE POLICY "Admin read official_guidelines"
    ON public.official_guidelines FOR SELECT
    TO authenticated
    USING (public.is_admin());

  DROP POLICY IF EXISTS "Service role full official_guidelines" ON public.official_guidelines;
  CREATE POLICY "Service role full official_guidelines"
    ON public.official_guidelines FOR ALL
    TO service_role
    USING (true)
    WITH CHECK (true);

  GRANT SELECT ON public.official_guidelines TO authenticated;
  GRANT ALL ON public.official_guidelines TO service_role;

  -- 3. Matriz de Cobertura Taxonômica 1:N (95 Temas / 786 Focos da Taxonomia v3)
  CREATE TABLE IF NOT EXISTS public.guideline_taxonomy_coverage (
    id BIGSERIAL PRIMARY KEY,
    guideline_id TEXT NOT NULL REFERENCES public.official_guidelines(id) ON DELETE CASCADE,
    especialidade TEXT NOT NULL,
    tema TEXT NOT NULL,
    foco TEXT NOT NULL DEFAULT '',
    coverage_role TEXT NOT NULL DEFAULT 'primary' CHECK (coverage_role IN ('primary', 'secondary')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(guideline_id, especialidade, tema, foco)
  );

  CREATE INDEX IF NOT EXISTS idx_gtc_tax ON public.guideline_taxonomy_coverage (especialidade, tema, foco);

  ALTER TABLE public.guideline_taxonomy_coverage ENABLE ROW LEVEL SECURITY;

  DROP POLICY IF EXISTS "Admin read guideline_taxonomy_coverage" ON public.guideline_taxonomy_coverage;
  CREATE POLICY "Admin read guideline_taxonomy_coverage"
    ON public.guideline_taxonomy_coverage FOR SELECT
    TO authenticated
    USING (public.is_admin());

  DROP POLICY IF EXISTS "Service role full guideline_taxonomy_coverage" ON public.guideline_taxonomy_coverage;
  CREATE POLICY "Service role full guideline_taxonomy_coverage"
    ON public.guideline_taxonomy_coverage FOR ALL
    TO service_role
    USING (true)
    WITH CHECK (true);

  GRANT SELECT ON public.guideline_taxonomy_coverage TO authenticated;
  GRANT ALL ON public.guideline_taxonomy_coverage TO service_role;

  -- 4. Fila Dormente de Cascata Viva (Pausada até materiais e flashcards estarem prontos)
  CREATE TABLE IF NOT EXISTS public.guideline_cascade_queue (
    id BIGSERIAL PRIMARY KEY,
    guideline_id TEXT NOT NULL REFERENCES public.official_guidelines(id) ON DELETE CASCADE,
    previous_guideline_id TEXT REFERENCES public.official_guidelines(id) ON DELETE SET NULL,
    affected_especialidade TEXT NOT NULL,
    affected_tema TEXT NOT NULL,
    affected_focos TEXT[] NOT NULL DEFAULT '{}'::text[],
    summary_of_changes JSONB NOT NULL DEFAULT '[]'::jsonb,
    target_artifacts TEXT[] NOT NULL DEFAULT ARRAY['study_materials', 'flashcards', 'historical_questions'],
    status TEXT NOT NULL DEFAULT 'parked_awaiting_materials' CHECK (
      status IN ('parked_awaiting_materials', 'queued', 'processing', 'applied', 'dismissed')
    ),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    processed_at TIMESTAMPTZ
  );

  CREATE INDEX IF NOT EXISTS idx_gcq_status ON public.guideline_cascade_queue (status, created_at DESC);

  ALTER TABLE public.guideline_cascade_queue ENABLE ROW LEVEL SECURITY;

  DROP POLICY IF EXISTS "Admin read guideline_cascade_queue" ON public.guideline_cascade_queue;
  CREATE POLICY "Admin read guideline_cascade_queue"
    ON public.guideline_cascade_queue FOR SELECT
    TO authenticated
    USING (public.is_admin());

  DROP POLICY IF EXISTS "Service role full guideline_cascade_queue" ON public.guideline_cascade_queue;
  CREATE POLICY "Service role full guideline_cascade_queue"
    ON public.guideline_cascade_queue FOR ALL
    TO service_role
    USING (true)
    WITH CHECK (true);

  GRANT SELECT ON public.guideline_cascade_queue TO authenticated;
  GRANT ALL ON public.guideline_cascade_queue TO service_role;

  NOTIFY pgrst, 'reload schema';

  COMMIT;
