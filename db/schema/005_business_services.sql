-- Objetivo: serviço do consultório local. Duração em minutos, passos de 5.
-- Escopo: public.business_services
-- RLS: sem RLS. A action só grava no consultório do usuário da sessão.
-- GRANTs: klieen_app lê e grava

CREATE TABLE IF NOT EXISTS public.business_services (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses (id) ON DELETE CASCADE,
  name text NOT NULL,
  duration_min integer NOT NULL DEFAULT 30,
  price_cents integer,
  is_active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT business_services_duration_min_check CHECK (duration_min >= 5 AND duration_min % 5 = 0)
);

CREATE INDEX IF NOT EXISTS business_services_business_id_idx
  ON public.business_services (business_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.business_services TO klieen_app;
