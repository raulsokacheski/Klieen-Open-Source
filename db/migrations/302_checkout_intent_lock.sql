-- Objetivo: rastrear intenção de checkout pendente e lock de concorrência Asaas
-- Escopo: business_subscriptions
-- RLS: ok (sem novas policies)
-- GRANTs: nenhum

ALTER TABLE public.business_subscriptions
  ADD COLUMN IF NOT EXISTS asaas_checkout_plan_slug text,
  ADD COLUMN IF NOT EXISTS asaas_checkout_payment_method text,
  ADD COLUMN IF NOT EXISTS asaas_checkout_locked_at timestamptz;

COMMENT ON COLUMN public.business_subscriptions.asaas_checkout_plan_slug IS
  'Plano alvo do checkout Asaas em andamento (antes do 1º pagamento confirmado).';

COMMENT ON COLUMN public.business_subscriptions.asaas_checkout_payment_method IS
  'Forma de pagamento escolhida no checkout pendente: PIX ou CREDIT_CARD.';

COMMENT ON COLUMN public.business_subscriptions.asaas_checkout_locked_at IS
  'Lock curto (~2 min) para evitar criação duplicada de assinatura em submits paralelos.';
