-- =============================================================
-- SISTEMA DE GALERIAS FOTOGRÁFICAS (estilo Pixieset)
-- -------------------------------------------------------------
-- Entidades:
--   galleries            -> álbuns entregues ao cliente
--   gallery_photos       -> fotografias de cada álbum
--   gallery_favorites    -> favoritos por visitante (sem login)
--   gallery_access_attempts -> proteção contra força bruta
--   gallery_settings     -> configuração global da marca
--
-- Segurança:
--   * RLS em todas as tabelas (admin/editor gerenciam, anon só via RPC)
--   * Senha de álbum com hash (pgcrypto), validada no servidor
--   * Rate limit de tentativas por IP + álbum
--   * Bucket privado "gallery-media" (URLs assinadas via Edge Function)
-- =============================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- -------------------------------------------------------------
-- 1) GALERIAS (ÁLBUNS)
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.galleries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid REFERENCES public.clients(id) ON DELETE SET NULL,
  title text NOT NULL,
  slug text NOT NULL UNIQUE,
  event_name text,
  event_date date,
  cover_photo_id uuid,
  welcome_message text,
  description text,
  status text NOT NULL DEFAULT 'draft',
  visibility text NOT NULL DEFAULT 'public',
  password_hash text,
  watermark_enabled boolean NOT NULL DEFAULT false,
  download_enabled boolean NOT NULL DEFAULT true,
  download_original_enabled boolean NOT NULL DEFAULT true,
  favorites_enabled boolean NOT NULL DEFAULT true,
  max_favorites integer,
  presentation_style text NOT NULL DEFAULT 'masonry',
  photo_order text NOT NULL DEFAULT 'manual',
  expires_at timestamptz,
  published_at timestamptz,
  view_count integer NOT NULL DEFAULT 0,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'galleries_status_check') THEN
    ALTER TABLE public.galleries
      ADD CONSTRAINT galleries_status_check
      CHECK (status IN ('draft', 'published', 'expired'));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'galleries_visibility_check') THEN
    ALTER TABLE public.galleries
      ADD CONSTRAINT galleries_visibility_check
      CHECK (visibility IN ('public', 'private'));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'galleries_style_check') THEN
    ALTER TABLE public.galleries
      ADD CONSTRAINT galleries_style_check
      CHECK (presentation_style IN ('masonry', 'grid', 'cinematic'));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'galleries_order_check') THEN
    ALTER TABLE public.galleries
      ADD CONSTRAINT galleries_order_check
      CHECK (photo_order IN ('manual', 'newest', 'oldest', 'name'));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'galleries_max_favorites_check') THEN
    ALTER TABLE public.galleries
      ADD CONSTRAINT galleries_max_favorites_check
      CHECK (max_favorites IS NULL OR max_favorites >= 0);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_galleries_client ON public.galleries(client_id);
CREATE INDEX IF NOT EXISTS idx_galleries_status ON public.galleries(status);
CREATE INDEX IF NOT EXISTS idx_galleries_slug ON public.galleries(slug);

DROP TRIGGER IF EXISTS trg_galleries_updated_at ON public.galleries;
CREATE TRIGGER trg_galleries_updated_at
BEFORE UPDATE ON public.galleries
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- -------------------------------------------------------------
-- 2) FOTOGRAFIAS
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.gallery_photos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  gallery_id uuid NOT NULL REFERENCES public.galleries(id) ON DELETE CASCADE,
  original_key text NOT NULL,
  web_key text,
  thumb_key text,
  filename text NOT NULL,
  mime_type text,
  width integer,
  height integer,
  size_bytes bigint NOT NULL DEFAULT 0,
  display_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_gallery_photos_gallery ON public.gallery_photos(gallery_id, display_order);
CREATE INDEX IF NOT EXISTS idx_gallery_photos_created ON public.gallery_photos(gallery_id, created_at);

-- FK da capa (criada após a tabela de fotos existir)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'galleries_cover_photo_fk') THEN
    ALTER TABLE public.galleries
      ADD CONSTRAINT galleries_cover_photo_fk
      FOREIGN KEY (cover_photo_id) REFERENCES public.gallery_photos(id) ON DELETE SET NULL;
  END IF;
END $$;

-- -------------------------------------------------------------
-- 3) FAVORITOS (por visitante, sem criação de conta)
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.gallery_favorites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  gallery_id uuid NOT NULL REFERENCES public.galleries(id) ON DELETE CASCADE,
  photo_id uuid NOT NULL REFERENCES public.gallery_photos(id) ON DELETE CASCADE,
  visitor_token text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (gallery_id, photo_id, visitor_token)
);

CREATE INDEX IF NOT EXISTS idx_gallery_favorites_gallery ON public.gallery_favorites(gallery_id);
CREATE INDEX IF NOT EXISTS idx_gallery_favorites_photo ON public.gallery_favorites(photo_id);

-- -------------------------------------------------------------
-- 4) TENTATIVAS DE ACESSO (rate limit / LGPD)
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.gallery_access_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  gallery_id uuid NOT NULL REFERENCES public.galleries(id) ON DELETE CASCADE,
  ip_hash text,
  success boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_gallery_attempts_lookup
  ON public.gallery_access_attempts(gallery_id, ip_hash, created_at DESC);

-- -------------------------------------------------------------
-- 5) CONFIGURAÇÃO GLOBAL DA GALERIA
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.gallery_settings (
  id boolean PRIMARY KEY DEFAULT true,
  brand_name text NOT NULL DEFAULT 'Blackboy Films',
  logo_url text,
  whatsapp_number text,
  default_download_enabled boolean NOT NULL DEFAULT true,
  default_favorites_enabled boolean NOT NULL DEFAULT true,
  default_max_favorites integer,
  default_watermark boolean NOT NULL DEFAULT false,
  storage_quota_bytes bigint NOT NULL DEFAULT 107374182400,
  default_expiry_days integer,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT gallery_settings_singleton CHECK (id = true)
);

INSERT INTO public.gallery_settings (id) VALUES (true) ON CONFLICT (id) DO NOTHING;

DROP TRIGGER IF EXISTS trg_gallery_settings_updated_at ON public.gallery_settings;
CREATE TRIGGER trg_gallery_settings_updated_at
BEFORE UPDATE ON public.gallery_settings
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- -------------------------------------------------------------
-- 6) RLS
-- -------------------------------------------------------------
ALTER TABLE public.galleries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gallery_photos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gallery_favorites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gallery_access_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gallery_settings ENABLE ROW LEVEL SECURITY;

-- galleries
DROP POLICY IF EXISTS "Admin and editor can view galleries" ON public.galleries;
CREATE POLICY "Admin and editor can view galleries"
  ON public.galleries FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'editor'));

DROP POLICY IF EXISTS "Admin and editor can insert galleries" ON public.galleries;
CREATE POLICY "Admin and editor can insert galleries"
  ON public.galleries FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'editor'));

DROP POLICY IF EXISTS "Admin and editor can update galleries" ON public.galleries;
CREATE POLICY "Admin and editor can update galleries"
  ON public.galleries FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'editor'))
  WITH CHECK (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'editor'));

DROP POLICY IF EXISTS "Only admin can delete galleries" ON public.galleries;
CREATE POLICY "Only admin can delete galleries"
  ON public.galleries FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

-- gallery_photos
DROP POLICY IF EXISTS "Admin and editor can view gallery photos" ON public.gallery_photos;
CREATE POLICY "Admin and editor can view gallery photos"
  ON public.gallery_photos FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'editor'));

DROP POLICY IF EXISTS "Admin and editor can insert gallery photos" ON public.gallery_photos;
CREATE POLICY "Admin and editor can insert gallery photos"
  ON public.gallery_photos FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'editor'));

DROP POLICY IF EXISTS "Admin and editor can update gallery photos" ON public.gallery_photos;
CREATE POLICY "Admin and editor can update gallery photos"
  ON public.gallery_photos FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'editor'))
  WITH CHECK (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'editor'));

DROP POLICY IF EXISTS "Admin and editor can delete gallery photos" ON public.gallery_photos;
CREATE POLICY "Admin and editor can delete gallery photos"
  ON public.gallery_photos FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'editor'));

-- gallery_favorites: leitura administrativa; escrita apenas por RPC
DROP POLICY IF EXISTS "Admin and editor can view gallery favorites" ON public.gallery_favorites;
CREATE POLICY "Admin and editor can view gallery favorites"
  ON public.gallery_favorites FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'editor'));

-- gallery_access_attempts: somente leitura administrativa
DROP POLICY IF EXISTS "Admin can view gallery access attempts" ON public.gallery_access_attempts;
CREATE POLICY "Admin can view gallery access attempts"
  ON public.gallery_access_attempts FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

-- gallery_settings
DROP POLICY IF EXISTS "Admin and editor can view gallery settings" ON public.gallery_settings;
CREATE POLICY "Admin and editor can view gallery settings"
  ON public.gallery_settings FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'editor'));

DROP POLICY IF EXISTS "Only admin can update gallery settings" ON public.gallery_settings;
CREATE POLICY "Only admin can update gallery settings"
  ON public.gallery_settings FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- -------------------------------------------------------------
-- 7) RPCs PÚBLICAS E ADMINISTRATIVAS
-- -------------------------------------------------------------

-- IP do visitante (hash) para rate limit. Best-effort via headers.
CREATE OR REPLACE FUNCTION public.gallery_client_ip_hash()
RETURNS text
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
  v_headers text;
  v_ip text;
BEGIN
  v_headers := current_setting('request.headers', true);
  IF v_headers IS NULL OR v_headers = '' THEN
    RETURN NULL;
  END IF;
  BEGIN
    v_ip := (v_headers::jsonb ->> 'x-forwarded-for');
  EXCEPTION WHEN others THEN
    RETURN NULL;
  END;
  IF v_ip IS NULL THEN
    RETURN NULL;
  END IF;
  v_ip := split_part(v_ip, ',', 1);
  RETURN md5(trim(v_ip));
END;
$$;

-- Define/limpa a senha do álbum (admin/editor). Senha nunca é lida pelo cliente.
CREATE OR REPLACE FUNCTION public.gallery_set_password(_gallery_id uuid, _password text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  IF NOT (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'editor')) THEN
    RAISE EXCEPTION 'not_authorized';
  END IF;

  IF _password IS NULL OR length(trim(_password)) = 0 THEN
    UPDATE public.galleries SET password_hash = NULL WHERE id = _gallery_id;
  ELSE
    UPDATE public.galleries
    SET password_hash = crypt(_password, gen_salt('bf', 10))
    WHERE id = _gallery_id;
  END IF;
END;
$$;

-- Resolve acesso público: valida senha (servidor), rate limit e devolve o álbum + fotos.
CREATE OR REPLACE FUNCTION public.gallery_public_data(_slug text, _password text DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_gallery public.galleries;
  v_photos jsonb;
  v_ip text;
  v_failures integer;
  v_cover_key text;
  v_status text;
  v_client_name text;
BEGIN
  IF _slug IS NULL OR length(_slug) < 2 OR length(_slug) > 120 THEN
    RETURN jsonb_build_object('error', 'not_found');
  END IF;

  SELECT * INTO v_gallery FROM public.galleries WHERE slug = _slug LIMIT 1;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('error', 'not_found');
  END IF;

  v_status := v_gallery.status;
  IF v_status = 'published'
     AND v_gallery.expires_at IS NOT NULL
     AND v_gallery.expires_at < now() THEN
    v_status := 'expired';
  END IF;

  IF v_status = 'draft' THEN
    RETURN jsonb_build_object('error', 'not_found');
  END IF;
  IF v_status = 'expired' THEN
    RETURN jsonb_build_object('error', 'expired');
  END IF;

  v_ip := public.gallery_client_ip_hash();

  IF v_gallery.visibility = 'private' THEN
    IF _password IS NULL OR length(_password) = 0 THEN
      RETURN jsonb_build_object('error', 'password_required');
    END IF;

    SELECT count(*) INTO v_failures
    FROM public.gallery_access_attempts
    WHERE gallery_id = v_gallery.id
      AND success = false
      AND created_at > now() - interval '15 minutes'
      AND (v_ip IS NULL OR ip_hash = v_ip);

    IF v_failures >= 12 THEN
      RETURN jsonb_build_object('error', 'rate_limited');
    END IF;

    IF v_gallery.password_hash IS NULL
       OR crypt(_password, v_gallery.password_hash) <> v_gallery.password_hash THEN
      INSERT INTO public.gallery_access_attempts (gallery_id, ip_hash, success)
      VALUES (v_gallery.id, v_ip, false);
      RETURN jsonb_build_object('error', 'invalid_password');
    END IF;

    INSERT INTO public.gallery_access_attempts (gallery_id, ip_hash, success)
    VALUES (v_gallery.id, v_ip, true);
  END IF;

  SELECT jsonb_agg(
           jsonb_build_object(
             'id', p.id,
             'original_key', p.original_key,
             'web_key', p.web_key,
             'thumb_key', p.thumb_key,
             'filename', p.filename,
             'mime_type', p.mime_type,
             'width', p.width,
             'height', p.height,
             'size_bytes', p.size_bytes,
             'display_order', p.display_order,
             'created_at', p.created_at
           )
           ORDER BY
             CASE WHEN v_gallery.photo_order = 'newest' THEN p.created_at END DESC,
             CASE WHEN v_gallery.photo_order = 'oldest' THEN p.created_at END ASC,
             CASE WHEN v_gallery.photo_order = 'name' THEN p.filename END ASC,
             p.display_order ASC
         )
    INTO v_photos
    FROM public.gallery_photos p
   WHERE p.gallery_id = v_gallery.id;

  SELECT thumb_key INTO v_cover_key
  FROM public.gallery_photos
  WHERE id = v_gallery.cover_photo_id;

  SELECT name INTO v_client_name
  FROM public.clients
  WHERE id = v_gallery.client_id;

  RETURN jsonb_build_object(
    'gallery', jsonb_build_object(
      'id', v_gallery.id,
      'title', v_gallery.title,
      'slug', v_gallery.slug,
      'client_name', v_client_name,
      'event_name', v_gallery.event_name,
      'event_date', v_gallery.event_date,
      'welcome_message', v_gallery.welcome_message,
      'description', v_gallery.description,
      'visibility', v_gallery.visibility,
      'watermark_enabled', v_gallery.watermark_enabled,
      'download_enabled', v_gallery.download_enabled,
      'download_original_enabled', v_gallery.download_original_enabled,
      'favorites_enabled', v_gallery.favorites_enabled,
      'max_favorites', v_gallery.max_favorites,
      'presentation_style', v_gallery.presentation_style,
      'photo_order', v_gallery.photo_order,
      'expires_at', v_gallery.expires_at,
      'cover_key', v_cover_key
    ),
    'photos', COALESCE(v_photos, '[]'::jsonb)
  );
END;
$$;

-- Contador de visualizações (best effort)
CREATE OR REPLACE FUNCTION public.gallery_register_view(_slug text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.galleries
  SET view_count = view_count + 1
  WHERE slug = _slug AND status = 'published';
END;
$$;

-- Favoritos: alterna e respeita limite configurado
CREATE OR REPLACE FUNCTION public.gallery_toggle_favorite(
  _gallery_id uuid,
  _photo_id uuid,
  _visitor_token text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_gallery public.galleries;
  v_count integer;
  v_exists boolean;
BEGIN
  IF _visitor_token IS NULL OR length(_visitor_token) < 8 OR length(_visitor_token) > 120 THEN
    RAISE EXCEPTION 'invalid_visitor';
  END IF;

  SELECT * INTO v_gallery FROM public.galleries WHERE id = _gallery_id;
  IF NOT FOUND OR v_gallery.status <> 'published' THEN
    RAISE EXCEPTION 'gallery_unavailable';
  END IF;
  IF v_gallery.expires_at IS NOT NULL AND v_gallery.expires_at < now() THEN
    RAISE EXCEPTION 'gallery_expired';
  END IF;
  IF v_gallery.favorites_enabled IS NOT TRUE THEN
    RAISE EXCEPTION 'favorites_disabled';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.gallery_photos
    WHERE id = _photo_id AND gallery_id = _gallery_id
  ) THEN
    RAISE EXCEPTION 'photo_not_found';
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.gallery_favorites
    WHERE gallery_id = _gallery_id
      AND photo_id = _photo_id
      AND visitor_token = _visitor_token
  ) INTO v_exists;

  IF v_exists THEN
    DELETE FROM public.gallery_favorites
    WHERE gallery_id = _gallery_id
      AND photo_id = _photo_id
      AND visitor_token = _visitor_token;
    RETURN false;
  END IF;

  IF v_gallery.max_favorites IS NOT NULL THEN
    SELECT count(*) INTO v_count
    FROM public.gallery_favorites
    WHERE gallery_id = _gallery_id AND visitor_token = _visitor_token;

    IF v_count >= v_gallery.max_favorites THEN
      RAISE EXCEPTION 'favorite_limit';
    END IF;
  END IF;

  INSERT INTO public.gallery_favorites (gallery_id, photo_id, visitor_token)
  VALUES (_gallery_id, _photo_id, _visitor_token)
  ON CONFLICT (gallery_id, photo_id, visitor_token) DO NOTHING;

  RETURN true;
END;
$$;

-- Lista de favoritos do visitante
CREATE OR REPLACE FUNCTION public.gallery_my_favorites(_gallery_id uuid, _visitor_token text)
RETURNS uuid[]
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_ids uuid[];
BEGIN
  SELECT COALESCE(array_agg(photo_id), ARRAY[]::uuid[]) INTO v_ids
  FROM public.gallery_favorites
  WHERE gallery_id = _gallery_id AND visitor_token = _visitor_token;
  RETURN v_ids;
END;
$$;

-- Lista pública de álbuns sem senha (para a landing /galeria)
CREATE OR REPLACE FUNCTION public.gallery_list_public()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_result jsonb;
BEGIN
  SELECT jsonb_agg(
           jsonb_build_object(
             'id', g.id,
             'slug', g.slug,
             'title', g.title,
             'event_name', g.event_name,
             'event_date', g.event_date,
             'cover_key', (SELECT thumb_key FROM public.gallery_photos WHERE id = g.cover_photo_id),
             'photo_count', (SELECT count(*) FROM public.gallery_photos WHERE gallery_id = g.id)
           ) ORDER BY g.published_at DESC NULLS LAST, g.created_at DESC
         )
    INTO v_result
    FROM public.galleries g
   WHERE g.status = 'published'
     AND g.visibility = 'public'
     AND (g.expires_at IS NULL OR g.expires_at > now());

  RETURN COALESCE(v_result, '[]'::jsonb);
END;
$$;

-- Duplicar álbum (configurações + fotos apontando para os mesmos arquivos)
CREATE OR REPLACE FUNCTION public.gallery_duplicate(_gallery_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_src public.galleries;
  v_new_id uuid;
  v_new_slug text;
  v_suffix integer := 1;
BEGIN
  IF NOT (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'editor')) THEN
    RAISE EXCEPTION 'not_authorized';
  END IF;

  SELECT * INTO v_src FROM public.galleries WHERE id = _gallery_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'not_found';
  END IF;

  v_new_slug := v_src.slug || '-copia';
  WHILE EXISTS (SELECT 1 FROM public.galleries WHERE slug = v_new_slug) LOOP
    v_suffix := v_suffix + 1;
    v_new_slug := v_src.slug || '-copia-' || v_suffix;
  END LOOP;

  INSERT INTO public.galleries (
    client_id, title, slug, event_name, event_date, welcome_message, description,
    status, visibility, watermark_enabled, download_enabled,
    download_original_enabled, favorites_enabled, max_favorites,
    presentation_style, photo_order, expires_at, created_by
  ) VALUES (
    v_src.client_id, v_src.title || ' (cópia)', v_new_slug, v_src.event_name,
    v_src.event_date, v_src.welcome_message, v_src.description,
    'draft', v_src.visibility, v_src.watermark_enabled, v_src.download_enabled,
    v_src.download_original_enabled, v_src.favorites_enabled, v_src.max_favorites,
    v_src.presentation_style, v_src.photo_order, v_src.expires_at, auth.uid()
  )
  RETURNING id INTO v_new_id;

  INSERT INTO public.gallery_photos (
    gallery_id, original_key, web_key, thumb_key, filename, mime_type,
    width, height, size_bytes, display_order
  )
  SELECT v_new_id, original_key, web_key, thumb_key, filename, mime_type,
         width, height, size_bytes, display_order
  FROM public.gallery_photos
  WHERE gallery_id = _gallery_id
  ORDER BY display_order;

  RETURN v_new_id;
END;
$$;

-- Estatísticas para o dashboard administrativo
CREATE OR REPLACE FUNCTION public.gallery_admin_stats()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_total integer;
  v_published integer;
  v_draft integer;
  v_expired integer;
  v_photos integer;
  v_favorites integer;
  v_bytes bigint;
  v_clients integer;
BEGIN
  IF NOT (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'editor')) THEN
    RAISE EXCEPTION 'not_authorized';
  END IF;

  SELECT count(*) INTO v_total FROM public.galleries;
  SELECT count(*) INTO v_published FROM public.galleries WHERE status = 'published';
  SELECT count(*) INTO v_draft FROM public.galleries WHERE status = 'draft';
  SELECT count(*) INTO v_expired FROM public.galleries WHERE status = 'expired';
  SELECT count(*) INTO v_photos FROM public.gallery_photos;
  SELECT count(*) INTO v_favorites FROM public.gallery_favorites;
  SELECT COALESCE(sum(size_bytes), 0) INTO v_bytes FROM public.gallery_photos;
  SELECT count(*) INTO v_clients FROM public.clients;

  RETURN jsonb_build_object(
    'galleries_total', v_total,
    'galleries_published', v_published,
    'galleries_draft', v_draft,
    'galleries_expired', v_expired,
    'photos_total', v_photos,
    'favorites_total', v_favorites,
    'storage_bytes', v_bytes,
    'clients_total', v_clients
  );
END;
$$;

-- Marca como expirados os álbuns cujo prazo passou (chamada administrativa)
CREATE OR REPLACE FUNCTION public.gallery_refresh_expired()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count integer;
BEGIN
  IF NOT (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'editor')) THEN
    RAISE EXCEPTION 'not_authorized';
  END IF;

  UPDATE public.galleries
  SET status = 'expired'
  WHERE status = 'published'
    AND expires_at IS NOT NULL
    AND expires_at < now();
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

-- Permissões de execução
REVOKE ALL ON FUNCTION public.gallery_set_password(uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.gallery_public_data(text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.gallery_register_view(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.gallery_toggle_favorite(uuid, uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.gallery_my_favorites(uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.gallery_list_public() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.gallery_duplicate(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.gallery_admin_stats() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.gallery_refresh_expired() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.gallery_client_ip_hash() FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.gallery_set_password(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.gallery_public_data(text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.gallery_register_view(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.gallery_toggle_favorite(uuid, uuid, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.gallery_my_favorites(uuid, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.gallery_list_public() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.gallery_duplicate(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.gallery_admin_stats() TO authenticated;
GRANT EXECUTE ON FUNCTION public.gallery_refresh_expired() TO authenticated;

-- -------------------------------------------------------------
-- 8) BUCKET PRIVADO DE FOTOGRAFIAS
--    (URLs temporárias assinadas por Edge Function; ver gallery-media)
-- -------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'gallery-media',
  'gallery-media',
  false,
  209715200,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/avif']
)
ON CONFLICT (id) DO UPDATE
  SET public = false,
      file_size_limit = EXCLUDED.file_size_limit,
      allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "Admin and editor can read gallery media" ON storage.objects;
CREATE POLICY "Admin and editor can read gallery media"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'gallery-media'
    AND (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'editor'))
  );

DROP POLICY IF EXISTS "Admin and editor can upload gallery media" ON storage.objects;
CREATE POLICY "Admin and editor can upload gallery media"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'gallery-media'
    AND (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'editor'))
  );

DROP POLICY IF EXISTS "Admin and editor can update gallery media" ON storage.objects;
CREATE POLICY "Admin and editor can update gallery media"
  ON storage.objects FOR UPDATE TO authenticated
  USING (
    bucket_id = 'gallery-media'
    AND (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'editor'))
  );

DROP POLICY IF EXISTS "Admin and editor can delete gallery media" ON storage.objects;
CREATE POLICY "Admin and editor can delete gallery media"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'gallery-media'
    AND (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'editor'))
  );

-- -------------------------------------------------------------
-- 9) DOCUMENTAÇÃO
-- -------------------------------------------------------------
COMMENT ON TABLE public.galleries IS 'Álbuns de entrega fotográfica. Link exclusivo por slug, senha opcional e prazo de disponibilidade.';
COMMENT ON TABLE public.gallery_photos IS 'Fotografias dos álbuns. Arquivos ficam em bucket privado (Supabase Storage ou Cloudflare R2).';
COMMENT ON TABLE public.gallery_favorites IS 'Favoritos dos clientes, identificados por token anônimo (sem conta).';
COMMENT ON TABLE public.gallery_access_attempts IS 'Tentativas de acesso para rate limit e auditoria de privacidade (LGPD).';
COMMENT ON COLUMN public.galleries.password_hash IS 'Hash bcrypt da senha do álbum. Nunca exposto ao cliente.';
COMMENT ON COLUMN public.galleries.presentation_style IS 'masonry | grid | cinematic';
COMMENT ON COLUMN public.galleries.photo_order IS 'manual | newest | oldest | name';
