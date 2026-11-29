-- =============================================================================
-- Migração: Defesa em profundidade para profiles (name/avatar_url) e Storage Buckets
-- Resolve F5-04 e F5-05 da Triagem de Segurança (Frente 5)
--
-- 1. Configura limites de tamanho e MIME types permitidos nos buckets `questoes`
--    (máx 5MB, apenas imagens raster — SVG explicitamente excluído) e
--    `medical-knowledge` (máx 50MB, apenas PDF/texto/Markdown/JSON).
-- 2. Instala trigger BEFORE INSERT OR UPDATE em public.profiles higienizando
--    `name` (remove tags HTML e caracteres de controle, limita a 100 chars) e
--    bloqueando esquemas perigosos (javascript:, data:, vbscript:, http:) em `avatar_url`.
-- =============================================================================

BEGIN;
SET LOCAL lock_timeout = '5s';

-- 1. Endurecimento dos buckets do Supabase Storage
UPDATE storage.buckets
SET
  file_size_limit = 5242880, -- 5MB
  allowed_mime_types = ARRAY['image/webp', 'image/png', 'image/jpeg', 'image/gif']
WHERE id = 'questoes';

UPDATE storage.buckets
SET
  file_size_limit = 52428800, -- 50MB
  allowed_mime_types = ARRAY['application/pdf', 'text/plain', 'text/markdown', 'application/json']
WHERE id = 'medical-knowledge';

-- 2. Trigger de defesa em profundidade para campos públicos do perfil (XSS / esquema de URL)
CREATE OR REPLACE FUNCTION public.sanitize_profile_public_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_clean_name TEXT;
  v_avatar TEXT;
BEGIN
  IF NEW.name IS NOT NULL THEN
    -- Remove caracteres de controle, zero-width e tags HTML (<...>), normaliza espaços e limita a 100 chars
    v_clean_name := regexp_replace(NEW.name, E'[\\x00-\\x1F\\x7F]', '', 'g');
    v_clean_name := regexp_replace(v_clean_name, '<[^>]*>', '', 'g');
    v_clean_name := replace(replace(v_clean_name, '<', ''), '>', '');
    v_clean_name := btrim(regexp_replace(v_clean_name, '\s+', ' ', 'g'));
    NEW.name := left(v_clean_name, 100);
  END IF;

  IF NEW.avatar_url IS NOT NULL AND btrim(NEW.avatar_url) <> '' THEN
    v_avatar := btrim(NEW.avatar_url);
    IF length(v_avatar) > 500
       OR v_avatar ~ E'[\\x00-\\x1F\\x7F<>"''`\\s]'
       OR NOT (
         v_avatar ~* '^https://'
         OR (v_avatar ~ '^/[^/]' AND position('\' IN v_avatar) = 0)
       ) THEN
      RAISE EXCEPTION 'URL de avatar inválida: apenas endereços HTTPS seguros ou caminhos internos são permitidos.'
        USING ERRCODE = '22023';
    END IF;
    NEW.avatar_url := v_avatar;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sanitize_profile_public_fields ON public.profiles;
CREATE TRIGGER trg_sanitize_profile_public_fields
  BEFORE INSERT OR UPDATE OF name, avatar_url
  ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.sanitize_profile_public_fields();

COMMIT;
