-- Objetivo: changelog in-app de novidades (patch notes) com publicação manual pelo admin
-- Escopo: public.product_changelog_releases, user_profiles.changelog_last_seen_at
-- RLS: SELECT publicado para authenticated; writes somente service_role
-- GRANTs: SELECT authenticated; ALL service_role

CREATE TABLE IF NOT EXISTS public.product_changelog_releases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  version_label text NOT NULL DEFAULT '',
  title text NOT NULL,
  tagline text NOT NULL DEFAULT '',
  intro_markdown text NOT NULL DEFAULT '',
  items jsonb NOT NULL DEFAULT '[]'::jsonb,
  is_published boolean NOT NULL DEFAULT false,
  published_at timestamptz,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.product_changelog_releases OWNER TO postgres;

CREATE INDEX IF NOT EXISTS product_changelog_releases_published_idx
  ON public.product_changelog_releases (is_published, published_at DESC NULLS LAST);

CREATE OR REPLACE TRIGGER trg_product_changelog_releases_updated_at
  BEFORE UPDATE ON public.product_changelog_releases
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.product_changelog_releases ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated: read published changelog releases"
  ON public.product_changelog_releases
  FOR SELECT
  TO authenticated
  USING (is_published = true);

ALTER TABLE public.user_profiles
  ADD COLUMN IF NOT EXISTS changelog_last_seen_at timestamptz;

COMMENT ON COLUMN public.user_profiles.changelog_last_seen_at IS
  'Última vez que o usuário abriu /p/dashboard/novidades (controle de badge Novo).';

COMMENT ON TABLE public.product_changelog_releases IS
  'Releases do changelog in-app. Publicação manual via admin; rascunhos não visíveis aos usuários.';

GRANT SELECT ON TABLE public.product_changelog_releases TO authenticated;
GRANT ALL ON TABLE public.product_changelog_releases TO service_role;
