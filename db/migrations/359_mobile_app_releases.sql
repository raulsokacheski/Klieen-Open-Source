-- Objetivo: bucket privado e metadados do APK Android publicado em /app
-- Escopo: storage.buckets app-releases, public.mobile_app_release_current
-- RLS: deny anon/authenticated (somente service_role via createAdminClient)
-- GRANTs: service_role apenas; ver supabase-grants-security

-- Bucket privado para o APK atual (máx. 50 MB)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'app-releases',
  'app-releases',
  false,
  52428800,
  ARRAY[
    'application/vnd.android.package-archive',
    'application/octet-stream'
  ]::text[]
)
ON CONFLICT (id) DO NOTHING;

-- Singleton: sempre no máximo uma release “atual”
CREATE TABLE IF NOT EXISTS public.mobile_app_release_current (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  version text NOT NULL,
  notes text,
  storage_path text NOT NULL,
  file_name text NOT NULL,
  file_size_bytes bigint NOT NULL
    CHECK (file_size_bytes > 0 AND file_size_bytes <= 52428800),
  uploaded_by uuid REFERENCES auth.users (id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.mobile_app_release_current IS
  'Metadados do APK Android atual servido em /app (singleton).';

ALTER TABLE public.mobile_app_release_current ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "mobile_app_release_current_deny_anon" ON public.mobile_app_release_current;
DROP POLICY IF EXISTS "mobile_app_release_current_deny_authenticated" ON public.mobile_app_release_current;

CREATE POLICY "mobile_app_release_current_deny_anon"
  ON public.mobile_app_release_current
  FOR ALL
  TO anon
  USING (false)
  WITH CHECK (false);

CREATE POLICY "mobile_app_release_current_deny_authenticated"
  ON public.mobile_app_release_current
  FOR ALL
  TO authenticated
  USING (false)
  WITH CHECK (false);

REVOKE ALL ON TABLE public.mobile_app_release_current FROM PUBLIC;
REVOKE ALL ON TABLE public.mobile_app_release_current FROM anon;
REVOKE ALL ON TABLE public.mobile_app_release_current FROM authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.mobile_app_release_current TO service_role;

-- Storage: bucket privado sem policies para anon/authenticated.
-- Sem policy permissiva, a API Storage nega listagem/leitura/escrita;
-- o app acessa só via service_role (createAdminClient) + URL assinada.
