-- Objetivo: ancorar início/fim do ciclo de cobrança para proration, downgrade e upgrades encadeados.
-- Escopo: business_subscriptions.billing_cycle_start, billing_cycle_end
-- RLS: ok (sem novas policies)
-- GRANTs: nenhum (SELECT já concedido a authenticated)

ALTER TABLE public.business_subscriptions
  ADD COLUMN IF NOT EXISTS billing_cycle_start date,
  ADD COLUMN IF NOT EXISTS billing_cycle_end date;

COMMENT ON COLUMN public.business_subscriptions.billing_cycle_start IS
  'Início do ciclo de cobrança pago atual (America/Sao_Paulo, date).';

COMMENT ON COLUMN public.business_subscriptions.billing_cycle_end IS
  'Fim do ciclo / próxima renovação (America/Sao_Paulo, date).';
