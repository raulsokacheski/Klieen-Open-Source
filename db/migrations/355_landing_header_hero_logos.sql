-- Objetivo: logos separados para cabeçalho e início (hero) da LP, com flags de exibição
-- Escopo: business_landing_settings
-- RLS: ok (sem alteração de policies)
-- GRANTs: nenhum

ALTER TABLE public.business_landing_settings
  ADD COLUMN IF NOT EXISTS landing_header_logo_url text,
  ADD COLUMN IF NOT EXISTS landing_header_logo_layout text DEFAULT 'square'::text NOT NULL,
  ADD COLUMN IF NOT EXISTS landing_header_logo_enabled boolean DEFAULT true NOT NULL,
  ADD COLUMN IF NOT EXISTS landing_hero_logo_url text,
  ADD COLUMN IF NOT EXISTS landing_hero_logo_layout text DEFAULT 'square'::text NOT NULL,
  ADD COLUMN IF NOT EXISTS landing_hero_logo_enabled boolean DEFAULT true NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'business_landing_settings_landing_header_logo_layout_check'
  ) THEN
    ALTER TABLE public.business_landing_settings
      ADD CONSTRAINT business_landing_settings_landing_header_logo_layout_check
      CHECK (landing_header_logo_layout = ANY (ARRAY['square'::text, 'horizontal'::text]));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'business_landing_settings_landing_hero_logo_layout_check'
  ) THEN
    ALTER TABLE public.business_landing_settings
      ADD CONSTRAINT business_landing_settings_landing_hero_logo_layout_check
      CHECK (landing_hero_logo_layout = ANY (ARRAY['square'::text, 'horizontal'::text]));
  END IF;
END $$;

-- Retrocompat: copia logo único legado para os dois slots
UPDATE public.business_landing_settings
SET
  landing_header_logo_url = landing_logo_url,
  landing_header_logo_layout = landing_logo_layout,
  landing_header_logo_enabled = landing_logo_url IS NOT NULL,
  landing_hero_logo_url = landing_logo_url,
  landing_hero_logo_layout = landing_logo_layout,
  landing_hero_logo_enabled = landing_logo_url IS NOT NULL
WHERE landing_logo_url IS NOT NULL
  AND landing_header_logo_url IS NULL
  AND landing_hero_logo_url IS NULL;

COMMENT ON COLUMN public.business_landing_settings.landing_header_logo_url IS 'Logo do cabeçalho da LP (PNG/SVG).';
COMMENT ON COLUMN public.business_landing_settings.landing_header_logo_layout IS 'Formato do logo do cabeçalho: square | horizontal.';
COMMENT ON COLUMN public.business_landing_settings.landing_header_logo_enabled IS 'Exibir logo no cabeçalho da LP.';
COMMENT ON COLUMN public.business_landing_settings.landing_hero_logo_url IS 'Logo do início (hero) da LP (PNG/SVG).';
COMMENT ON COLUMN public.business_landing_settings.landing_hero_logo_layout IS 'Formato do logo do hero: square | horizontal.';
COMMENT ON COLUMN public.business_landing_settings.landing_hero_logo_enabled IS 'Exibir logo no início (hero) da LP.';
