-- Objetivo: prazo de 24h para pagamento no checkout Asaas
-- Escopo: business_subscriptions.asaas_pending_checkout_at
-- RLS: nenhuma alteração (coluna já protegida pelas policies existentes)
-- GRANTs: nenhum

ALTER TABLE public.business_subscriptions
  ADD COLUMN IF NOT EXISTS asaas_pending_checkout_at timestamptz;

COMMENT ON COLUMN public.business_subscriptions.asaas_pending_checkout_at IS
  'Momento em que o usuário iniciou checkout Asaas; cobranças pendentes são canceladas após 24h sem pagamento.';
