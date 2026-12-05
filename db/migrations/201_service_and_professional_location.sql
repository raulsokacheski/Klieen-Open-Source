-- Serviços por unidade: catálogo e vínculos profissional–serviço com location_id opcional.

-- ── business_services: variante por unidade ──────────────────────────────────

ALTER TABLE public.business_services
  ADD COLUMN IF NOT EXISTS location_id uuid REFERENCES public.business_locations(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS business_services_business_location_idx
  ON public.business_services (business_id, location_id);

COMMENT ON COLUMN public.business_services.location_id IS
  'Quando preenchido, serviço específico desta unidade. NULL = disponível em todas as unidades.';

-- ── professional_services: vínculo por unidade ───────────────────────────────

ALTER TABLE public.professional_services
  ADD COLUMN IF NOT EXISTS location_id uuid REFERENCES public.business_locations(id) ON DELETE CASCADE;

ALTER TABLE public.professional_services
  DROP CONSTRAINT IF EXISTS professional_services_pkey;

CREATE UNIQUE INDEX IF NOT EXISTS professional_services_global_unique
  ON public.professional_services (professional_id, service_id)
  WHERE location_id IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS professional_services_location_unique
  ON public.professional_services (professional_id, service_id, location_id)
  WHERE location_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS professional_services_location_idx
  ON public.professional_services (professional_id, location_id)
  WHERE location_id IS NOT NULL;

COMMENT ON COLUMN public.professional_services.location_id IS
  'Quando preenchido, vínculo válido apenas nesta unidade. NULL = todas as unidades (retrocompat).';
