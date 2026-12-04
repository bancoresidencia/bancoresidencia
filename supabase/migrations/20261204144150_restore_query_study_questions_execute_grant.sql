-- Restaura a permissão EXECUTE na RPC pública de catálogo/contagens/listagem de questões
-- (mantendo REVOKE FROM PUBLIC e concedendo explicitamente apenas a anon e authenticated).
BEGIN;

REVOKE ALL ON FUNCTION public.query_study_questions(jsonb, text, int, int) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.query_study_questions(jsonb, text, int, int) TO anon, authenticated;

NOTIFY pgrst, 'reload schema';

COMMIT;
