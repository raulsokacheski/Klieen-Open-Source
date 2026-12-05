-- Objetivo: permitir serviço só da agenda interna, oculto no link de agendamento
-- Escopo: business_services.show_on_public_page + policy pública de SELECT
-- RLS: policy "Public: read active services" exige também show_on_public_page
-- GRANTs: nenhum

ALTER TABLE public.business_services
  ADD COLUMN IF NOT EXISTS show_on_public_page boolean NOT NULL DEFAULT true;

COMMENT ON COLUMN public.business_services.show_on_public_page IS
  'Quando false, o serviço permanece na agenda interna, mas não aparece na página pública nem em links de campanha.';

DROP POLICY IF EXISTS "Public: read active services" ON public.business_services;

CREATE POLICY "Public: read active services"
  ON public.business_services
  FOR SELECT
  USING (
    is_active = true
    AND show_on_public_page = true
  );
