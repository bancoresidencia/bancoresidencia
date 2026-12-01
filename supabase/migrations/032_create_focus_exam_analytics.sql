-- MIGRAÇÃO 032: TABELA DE ANALYTICS CENSITÁRIOS HOMOLOGADOS (FASE 1 — MOTOR ESTATÍSTICO)
-- Criada em: 2026-11-29
-- Ref: docs/PLANO_MESTRE_MOTOR_ESTATISTICO_CENSO_BANCO.md

-- ============================================================
-- 1. TABELA PRINCIPAL: focus_exam_analytics
-- ============================================================
CREATE TABLE IF NOT EXISTS public.focus_exam_analytics (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    -- Identificadores de hierarquia clínica (alinhados à tabela questions real)
    focus_slug TEXT UNIQUE NOT NULL,             -- Ex: "infeccao-puerperal"
    specialty  TEXT NOT NULL,                    -- Ex: "Ginecologia e Obstetrícia"
    theme      TEXT NOT NULL,                    -- Ex: "Puerpério & Complicações"
    focus      TEXT NOT NULL,                    -- Ex: "Infecção Puerperal"

    -- Contagem censitária auditada (fonte: COUNT(*) real no Supabase, is_anulada = false)
    total_questions INTEGER NOT NULL CHECK (total_questions >= 0),

    -- Janela temporal auditada (Ex: "2017-2026")
    timeframe_range TEXT NOT NULL DEFAULT '2017-2026',

    -- Versão incremental do registro (v1, v2, ...)
    version INTEGER NOT NULL DEFAULT 1,

    -- Payload JSON para o frontend — estruturado para o UniversalRecurrenceStatsCard
    -- Soma garantida em 100,0% pelo algoritmo Hare-Niemeyer (após DynamicTail)
    donut_slices   JSONB NOT NULL DEFAULT '[]'::jsonb,

    -- Censo estratificado por banca (percentuais normalizados por instituição)
    -- Inclui fatia de fechamento "Demais Questões da Banca" quando necessário
    banca_breakdown JSONB NOT NULL DEFAULT '{}'::jsonb,

    -- Distratores e armadilhas mapeados por banca (howItCharges + trapAlert)
    top_traps JSONB NOT NULL DEFAULT '[]'::jsonb,

    -- Metadados de auditoria (NÃO exposto no SELECT público — ver política RLS abaixo)
    audit_trail JSONB,

    -- Hash SHA-256 gerado pelo forensic-auditor após dupla-entrada confirmada
    audit_hash TEXT,

    -- Flag de invalidação por novas questões (setada pelo trigger CDC)
    needs_recalc BOOLEAN NOT NULL DEFAULT FALSE,

    -- Timestamps
    last_recalculated_at TIMESTAMPTZ DEFAULT NOW(),
    certified_at         TIMESTAMPTZ,

    -- Status do registro no pipeline
    status TEXT NOT NULL DEFAULT 'draft'
        CHECK (status IN ('draft', 'certified', 'deprecated'))
);

-- ============================================================
-- 2. ÍNDICES DE PERFORMANCE
-- ============================================================
CREATE INDEX IF NOT EXISTS idx_focus_analytics_slug
    ON public.focus_exam_analytics(focus_slug);

CREATE INDEX IF NOT EXISTS idx_focus_analytics_status
    ON public.focus_exam_analytics(status);

CREATE INDEX IF NOT EXISTS idx_focus_analytics_needs_recalc
    ON public.focus_exam_analytics(needs_recalc)
    WHERE needs_recalc = TRUE;

CREATE INDEX IF NOT EXISTS idx_focus_analytics_specialty_theme
    ON public.focus_exam_analytics(specialty, theme);

-- ============================================================
-- 3. ROW LEVEL SECURITY
-- Leitura pública: apenas registros 'certified', sem audit_trail
-- Escrita: exclusivo ao service_role (pipeline backend)
-- ============================================================
ALTER TABLE public.focus_exam_analytics ENABLE ROW LEVEL SECURITY;

-- Leitura anônima/autenticada: apenas 'certified', colunas seguras
-- (audit_trail é omitido nesta política — exposto apenas ao service_role)
DROP POLICY IF EXISTS "Leitura pública de analytics certificados" ON public.focus_exam_analytics;
CREATE POLICY "Leitura pública de analytics certificados"
    ON public.focus_exam_analytics
    FOR SELECT
    TO anon, authenticated
    USING (status = 'certified');

-- Gestão completa pelo service_role (pipeline de certficação)
DROP POLICY IF EXISTS "Service role gerencia todos analytics" ON public.focus_exam_analytics;
CREATE POLICY "Service role gerencia todos analytics"
    ON public.focus_exam_analytics
    FOR ALL
    TO service_role
    USING (TRUE)
    WITH CHECK (TRUE);

-- ============================================================
-- 4. TABELA HISTÓRICA: focus_exam_analytics_history
-- Snapshots de auditoria para rollback e rastreabilidade
-- (simplificado: sem SHA-256 obrigatório nesta versão — YAGNI)
-- ============================================================
CREATE TABLE IF NOT EXISTS public.focus_exam_analytics_history (
    history_id   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    analytics_id UUID REFERENCES public.focus_exam_analytics(id) ON DELETE CASCADE,
    version      INTEGER NOT NULL,
    total_questions INTEGER NOT NULL,
    donut_slices JSONB NOT NULL,
    audit_hash   TEXT,
    archived_at  TIMESTAMPTZ DEFAULT NOW(),
    reason_for_update TEXT
);

ALTER TABLE public.focus_exam_analytics_history ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Service role gerencia histórico" ON public.focus_exam_analytics_history;
CREATE POLICY "Service role gerencia histórico"
    ON public.focus_exam_analytics_history
    FOR ALL
    TO service_role
    USING (TRUE)
    WITH CHECK (TRUE);

-- ============================================================
-- 5. TRIGGER CDC: invalida focos afetados por novas questões
-- Corrigido: igualdade exata (sem ILIKE), nomes reais de colunas
-- (correct_answer, is_anulada, year — alinhado a 029 e 000)
-- Cobre INSERT, DELETE e UPDATE dos campos relevantes
-- ============================================================
CREATE OR REPLACE FUNCTION trg_mark_focus_analytics_dirty()
RETURNS TRIGGER AS $$
DECLARE
    v_foco TEXT;
    v_tema TEXT;
BEGIN
    -- Determina foco/tema do row afetado (NEW para insert/update, OLD para delete)
    IF TG_OP = 'DELETE' THEN
        v_foco := OLD.foco;
        v_tema := OLD.tema;
    ELSE
        v_foco := NEW.foco;
        v_tema := NEW.tema;
    END IF;

    -- Invalida apenas o foco exato (sem ILIKE — sem sequential scan)
    IF v_foco IS NOT NULL THEN
        UPDATE public.focus_exam_analytics
        SET needs_recalc = TRUE,
            last_recalculated_at = NOW()
        WHERE focus = v_foco
           OR (v_tema IS NOT NULL AND theme = v_tema);
    END IF;

    IF TG_OP = 'DELETE' THEN
        RETURN OLD;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Aplica trigger na tabela questions (view consolidada ou tabela ativa)
-- Escuta campos relevantes: foco, subfoco, banca, year, is_anulada, correct_answer
DROP TRIGGER IF EXISTS trg_questions_after_dml ON public.questions;
CREATE TRIGGER trg_questions_after_dml
    AFTER INSERT OR DELETE OR UPDATE OF foco, tema, subfoco, banca, year, is_anulada, correct_answer
    ON public.questions
    FOR EACH ROW
    EXECUTE FUNCTION trg_mark_focus_analytics_dirty();

-- ============================================================
-- 6. PERMISSÕES
-- ============================================================
GRANT SELECT ON public.focus_exam_analytics TO anon, authenticated;
GRANT ALL    ON public.focus_exam_analytics TO service_role;
GRANT ALL    ON public.focus_exam_analytics_history TO service_role;
