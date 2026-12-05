-- Objetivo: permitir redirecionamento de agendamento publico por unidade
-- Escopo: business_locations.public_booking_redirect_enabled, public_booking_redirect_url
-- RLS: ok (mesmas policies da tabela)
-- GRANTs: nenhum

ALTER TABLE public.business_locations
  ADD COLUMN IF NOT EXISTS public_booking_redirect_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS public_booking_redirect_url text NULL;

COMMENT ON COLUMN public.business_locations.public_booking_redirect_enabled IS
  'Quando true, o agendamento publico desta unidade redireciona para public_booking_redirect_url em vez do fluxo interno.';

COMMENT ON COLUMN public.business_locations.public_booking_redirect_url IS
  'URL https de agendamento externo (ex.: link de campanha de outro negocio KLIEEN). Validada no servidor.';
