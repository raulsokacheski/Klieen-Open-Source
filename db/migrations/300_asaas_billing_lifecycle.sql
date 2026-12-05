-- Objetivo: ciclo de inadimplência/cancelamento Asaas (grace period + downgrade)
-- Escopo: business_subscriptions
-- RLS: ok (sem novas policies; admin client no webhook)
-- GRANTs: nenhum

ALTER TABLE public.business_subscriptions
  ADD COLUMN IF NOT EXISTS asaas_overdue_at timestamptz,
  ADD COLUMN IF NOT EXISTS asaas_billing_cancelled_at timestamptz;

COMMENT ON COLUMN public.business_subscriptions.asaas_overdue_at IS
  'Preenchido no webhook PAYMENT_OVERDUE; expires_at = fim do prazo de regularização.';

COMMENT ON COLUMN public.business_subscriptions.asaas_billing_cancelled_at IS
  'Preenchido quando assinatura Asaas é cancelada/inativada; expires_at = fim do grace antes do downgrade.';
