-- Objetivo: aceite automático de novos agendamentos ativo por padrão em todos os profissionais.
-- Escopo: business_professionals.auto_accept_requests
-- RLS: ok (sem alteração de policies)
-- GRANTs: nenhum

ALTER TABLE public.business_professionals
  ALTER COLUMN auto_accept_requests SET DEFAULT true;

UPDATE public.business_professionals
SET auto_accept_requests = true
WHERE auto_accept_requests IS NOT TRUE;

COMMENT ON COLUMN public.business_professionals.auto_accept_requests IS
  'Quando true (padrão), novos pedidos deste profissional entram como Agendado sem aprovação manual.';
