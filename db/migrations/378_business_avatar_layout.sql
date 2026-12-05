-- Objetivo: permitir logo quadrado ou retangular (horizontal) na Agenda simplificada
-- Escopo: businesses.avatar_layout
-- RLS: ok (coluna nova; policies existentes de businesses)
-- GRANTs: nenhum

ALTER TABLE public.businesses
  ADD COLUMN IF NOT EXISTS avatar_layout text DEFAULT 'square'::text NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'businesses_avatar_layout_check'
  ) THEN
    ALTER TABLE public.businesses
      ADD CONSTRAINT businesses_avatar_layout_check
      CHECK (avatar_layout = ANY (ARRAY['square'::text, 'horizontal'::text]));
  END IF;
END $$;

COMMENT ON COLUMN public.businesses.avatar_layout IS
  'Formato da logo/foto do negócio na Agenda simplificada: square | horizontal.';
