-- Objetivo: permitir registro de pagamento com mais de uma forma (pagamento misto).
-- Escopo: booking_requests.billing_payment_splits (jsonb)
-- RLS: ok (coluna em booking_requests, policies existentes)
-- GRANTs: nenhum

ALTER TABLE public.booking_requests
  ADD COLUMN IF NOT EXISTS billing_payment_splits jsonb;

COMMENT ON COLUMN public.booking_requests.billing_payment_splits IS
  'Array JSON de { method, amountCents, cardInstallments? } quando a cobrança usa mais de uma forma de pagamento.';

ALTER TABLE public.booking_requests
  DROP CONSTRAINT IF EXISTS booking_requests_billing_payment_splits_check;

ALTER TABLE public.booking_requests
  ADD CONSTRAINT booking_requests_billing_payment_splits_check
  CHECK (
    billing_payment_splits IS NULL
    OR (
      jsonb_typeof(billing_payment_splits) = 'array'
      AND jsonb_array_length(billing_payment_splits) >= 1
      AND jsonb_array_length(billing_payment_splits) <= 10
    )
  );
