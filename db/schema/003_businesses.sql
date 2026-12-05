-- Objetivo: consultório do usuário local. O id e o user_id aceitam a cópia futura.
-- Escopo: public.businesses
-- RLS: sem RLS. A action filtra por user_id da sessão.
-- GRANTs: klieen_app lê e grava

CREATE TABLE IF NOT EXISTS public.businesses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.app_users (id) ON DELETE CASCADE,
  name text NOT NULL,
  slug text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS businesses_slug_idx ON public.businesses (slug);
CREATE INDEX IF NOT EXISTS businesses_user_id_idx ON public.businesses (user_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.businesses TO klieen_app;
