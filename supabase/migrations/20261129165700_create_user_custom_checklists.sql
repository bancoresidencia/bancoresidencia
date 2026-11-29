-- ==============================================================================
-- MIGRAÇÃO: CHECKLISTS PERSONALIZADOS E PREFERÊNCIA DE MODO DE CHECKLIST
-- Módulo: Cronograma de Estudos — Banco Residência Médica
-- Tabelas Criadas:
--   1. public.user_custom_checklists (Checklists personalizados do aluno)
--   2. public.user_checklist_preferences (Escolha entre checklist do site ou personalizado)
-- ==============================================================================

BEGIN;

-- ------------------------------------------------------------------------------
-- 1. TABELA: user_custom_checklists
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.user_custom_checklists (
  id TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL DEFAULT 'Meu Checklist',
  description TEXT,
  items JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

ALTER TABLE public.user_custom_checklists ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Usuário gerencia seus próprios checklists personalizados" ON public.user_custom_checklists;
CREATE POLICY "Usuário gerencia seus próprios checklists personalizados"
  ON public.user_custom_checklists
  FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_user_custom_checklists_user_updated
  ON public.user_custom_checklists(user_id, updated_at DESC);

-- ------------------------------------------------------------------------------
-- 2. TABELA: user_checklist_preferences
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.user_checklist_preferences (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  checklist_mode TEXT NOT NULL DEFAULT 'official' CHECK (checklist_mode IN ('official', 'custom')),
  active_custom_checklist_id TEXT REFERENCES public.user_custom_checklists(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

ALTER TABLE public.user_checklist_preferences ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Usuário gerencia sua preferência de checklist" ON public.user_checklist_preferences;
CREATE POLICY "Usuário gerencia sua preferência de checklist"
  ON public.user_checklist_preferences
  FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- ------------------------------------------------------------------------------
-- 3. CONCESSÃO DE PERMISSÕES
-- ------------------------------------------------------------------------------
GRANT ALL ON public.user_custom_checklists TO authenticated, service_role;
GRANT ALL ON public.user_checklist_preferences TO authenticated, service_role;

COMMIT;

NOTIFY pgrst, 'reload schema';

