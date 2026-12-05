-- Objetivo: permitir ocultar profissional da página pública sem desativar no painel
-- Escopo: business_professionals.show_on_public_page + policy pública de SELECT
-- RLS: policy "Public: read active professionals" exige também show_on_public_page
-- GRANTs: nenhum

ALTER TABLE public.business_professionals
  ADD COLUMN IF NOT EXISTS show_on_public_page boolean NOT NULL DEFAULT true;

COMMENT ON COLUMN public.business_professionals.show_on_public_page IS
  'Quando false, o profissional permanece ativo no painel/agenda interna, mas não aparece na página pública de agendamento.';

DROP POLICY IF EXISTS "Public: read active professionals" ON public.business_professionals;

CREATE POLICY "Public: read active professionals"
  ON public.business_professionals
  FOR SELECT
  USING (
    is_active = true
    AND show_on_public_page = true
    AND deleted_at IS NULL
  );
