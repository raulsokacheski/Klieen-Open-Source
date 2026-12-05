-- Objetivo: serviços exclusivos para links de campanha (preço promocional, sem vínculo obrigatório com profissional)
-- Escopo: business_services.is_campaign_only
-- RLS: ok (coluna na tabela existente)
-- GRANTs: nenhum

ALTER TABLE public.business_services
  ADD COLUMN IF NOT EXISTS is_campaign_only boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.business_services.is_campaign_only IS
  'Quando true: serviço exclusivo para links de campanha; não aparece no catálogo público nem exige vínculo em professional_services.';
