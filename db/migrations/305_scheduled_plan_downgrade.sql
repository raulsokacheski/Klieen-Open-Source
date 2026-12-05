-- Objetivo: armazenar downgrade agendado entre planos pagos (troca no fim do ciclo).
-- Escopo: business_subscriptions.scheduled_plan_slug, scheduled_plan_change_at
-- RLS: ok (sem novas policies)
-- GRANTs: nenhum (SELECT já concedido a authenticated)

ALTER TABLE public.business_subscriptions
  ADD COLUMN IF NOT EXISTS scheduled_plan_slug text,
  ADD COLUMN IF NOT EXISTS scheduled_plan_change_at timestamptz;

COMMENT ON COLUMN public.business_subscriptions.scheduled_plan_slug IS
  'Slug do plano pago de destino quando o cliente agendou redução de plano (ex.: basico).';

COMMENT ON COLUMN public.business_subscriptions.scheduled_plan_change_at IS
  'Momento em que o cliente solicitou o downgrade agendado.';
