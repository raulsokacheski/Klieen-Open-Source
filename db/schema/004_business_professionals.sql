-- Objetivo: profissional do consultório local, no mesmo desenho mínimo do painel.
-- Escopo: public.business_professionals
-- RLS: sem RLS. A action só grava no consultório do usuário da sessão.
-- GRANTs: klieen_app lê e grava

CREATE TABLE IF NOT EXISTS public.business_professionals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses (id) ON DELETE CASCADE,
  name text NOT NULL,
  specialty text,
  is_active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  linked_user_id uuid REFERENCES public.app_users (id) ON DELETE SET NULL,
  linked_user_email text,
  professional_type text NOT NULL DEFAULT 'local',
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT business_professionals_professional_type_check
    CHECK (professional_type IN ('local', 'linked'))
);

CREATE INDEX IF NOT EXISTS business_professionals_business_id_idx
  ON public.business_professionals (business_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.business_professionals TO klieen_app;
