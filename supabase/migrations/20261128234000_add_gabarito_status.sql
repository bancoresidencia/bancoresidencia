-- ==============================================================================
-- MIGRATION: Gabarito Status (Preliminar vs. Definitivo) para Banco Vivo
-- Adiciona `gabarito_status` às tabelas canônicas de questões e `official_exams`,
-- permitindo publicar provas recém-aplicadas marcadas como "Gabarito preliminar"
-- e posteriormente retificá-las para "definitivo" com anulações oficiais.
-- ==============================================================================

BEGIN;

DO $$
DECLARE
  tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'questions_direto',
    'questions_rplus',
    'questions_revalida',
    'questions_titulo'
  ] LOOP
    EXECUTE format(
      'ALTER TABLE public.%I ADD COLUMN IF NOT EXISTS gabarito_status TEXT NOT NULL DEFAULT ''definitivo'';',
      tbl
    );
    EXECUTE format(
      'ALTER TABLE public.%I DROP CONSTRAINT IF EXISTS %I;',
      tbl,
      tbl || '_gabarito_status_check'
    );
    EXECUTE format(
      'ALTER TABLE public.%I ADD CONSTRAINT %I CHECK (gabarito_status IN (''definitivo'', ''preliminar'', ''sem_gabarito''));',
      tbl,
      tbl || '_gabarito_status_check'
    );
    EXECUTE format(
      'CREATE INDEX IF NOT EXISTS %I ON public.%I (gabarito_status) WHERE gabarito_status = ''preliminar'';',
      'idx_' || tbl || '_gabarito_preliminar',
      tbl
    );
    EXECUTE format(
      'GRANT SELECT (gabarito_status) ON public.%I TO anon, authenticated;',
      tbl
    );
  END LOOP;
END $$;

ALTER TABLE public.official_exams
  ADD COLUMN IF NOT EXISTS gabarito_status TEXT NOT NULL DEFAULT 'definitivo';

ALTER TABLE public.official_exams
  DROP CONSTRAINT IF EXISTS official_exams_gabarito_status_check;

ALTER TABLE public.official_exams
  ADD CONSTRAINT official_exams_gabarito_status_check
  CHECK (gabarito_status IN ('definitivo', 'preliminar', 'sem_gabarito'));

NOTIFY pgrst, 'reload schema';

COMMIT;
