-- ==============================================================================
-- MIGRAÇÃO: EVOLUÇÃO DO SCHEMA PARA A NOVA ABA /materiais (ETAPA 0)
-- Banco Residência Médica — Supabase PostgreSQL
-- Escopo:
--   1. public.study_materials: suporte a slug, focus_key, order_index, versões
--      Resumo (summary_markdown) e Livro (book_markdown), blocos inline,
--      questões vinculadas, recurrence_stats e flags geradas has_summary/has_book.
--   2. public.user_study_progress: separação semântica de checklist explícito
--      de leitura de material (material_completed) vs telemetria de leitura.
--   3. public.user_study_highlights: escopo por versão (summary | book) e seção.
--   4. public.student_question_ink: índice de prefixo para hidratação em lote.
-- ==============================================================================

BEGIN;

-- ------------------------------------------------------------------------------
-- 1. EVOLUÇÃO DE public.study_materials
-- ------------------------------------------------------------------------------
ALTER TABLE public.study_materials
  ADD COLUMN IF NOT EXISTS slug TEXT,
  ADD COLUMN IF NOT EXISTS focus_key TEXT,
  ADD COLUMN IF NOT EXISTS order_index INTEGER,
  ADD COLUMN IF NOT EXISTS summary_markdown TEXT,
  ADD COLUMN IF NOT EXISTS book_markdown TEXT,
  ADD COLUMN IF NOT EXISTS inline_blocks JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS linked_question_ids TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS recurrence_stats JSONB;

-- Backfill retrocompatível: materiais existentes passam a popular summary_markdown
UPDATE public.study_materials
SET summary_markdown = markdown_content
WHERE summary_markdown IS NULL
  AND markdown_content IS NOT NULL
  AND length(trim(markdown_content)) > 0;

-- Colunas geradas para permitir listagem leve no catálogo sem trafegar Markdown
ALTER TABLE public.study_materials
  ADD COLUMN IF NOT EXISTS has_summary BOOLEAN
    GENERATED ALWAYS AS (
      coalesce(length(trim(coalesce(summary_markdown, markdown_content, ''))), 0) > 0
    ) STORED,
  ADD COLUMN IF NOT EXISTS has_book BOOLEAN
    GENERATED ALWAYS AS (
      coalesce(length(trim(coalesce(book_markdown, ''))), 0) > 0
    ) STORED;

CREATE UNIQUE INDEX IF NOT EXISTS idx_study_materials_slug_unique
  ON public.study_materials(slug)
  WHERE slug IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_study_materials_focus_key
  ON public.study_materials(focus_key);

CREATE INDEX IF NOT EXISTS idx_study_materials_order_index
  ON public.study_materials(order_index);

-- ------------------------------------------------------------------------------
-- 2. EVOLUÇÃO DE public.user_study_progress (Checklist de Materiais + Telemetria)
-- ------------------------------------------------------------------------------
ALTER TABLE public.user_study_progress
  ADD COLUMN IF NOT EXISTS focus_key TEXT,
  ADD COLUMN IF NOT EXISTS material_completed BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS material_completed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS last_mode TEXT NOT NULL DEFAULT 'summary',
  ADD COLUMN IF NOT EXISTS last_section_id TEXT,
  ADD COLUMN IF NOT EXISTS read_progress_pct INTEGER NOT NULL DEFAULT 0;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'user_study_progress_last_mode_check'
  ) THEN
    ALTER TABLE public.user_study_progress
      ADD CONSTRAINT user_study_progress_last_mode_check
      CHECK (last_mode IN ('summary', 'book'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'user_study_progress_read_progress_pct_check'
  ) THEN
    ALTER TABLE public.user_study_progress
      ADD CONSTRAINT user_study_progress_read_progress_pct_check
      CHECK (read_progress_pct >= 0 AND read_progress_pct <= 100);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_user_study_progress_user_focus_key
  ON public.user_study_progress(user_id, focus_key);

-- ------------------------------------------------------------------------------
-- 3. EVOLUÇÃO DE public.user_study_highlights (Escopo Resumo vs Livro + Seção)
-- ------------------------------------------------------------------------------
ALTER TABLE public.user_study_highlights
  ADD COLUMN IF NOT EXISTS material_mode TEXT NOT NULL DEFAULT 'summary',
  ADD COLUMN IF NOT EXISTS section_id TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'user_study_highlights_material_mode_check'
  ) THEN
    ALTER TABLE public.user_study_highlights
      ADD CONSTRAINT user_study_highlights_material_mode_check
      CHECK (material_mode IN ('summary', 'book'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_user_study_highlights_user_mat_mode
  ON public.user_study_highlights(user_id, material_id, material_mode);

-- ------------------------------------------------------------------------------
-- 4. ÍNDICE DE PREFIXO PARA public.student_question_ink (Hidratação em Lote)
-- ------------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_student_question_ink_user_doc_prefix
  ON public.student_question_ink(user_id, document_id text_pattern_ops);

COMMIT;
