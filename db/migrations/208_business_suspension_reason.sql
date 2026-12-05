-- Motivo tipado de suspensão exibido ao titular (com orientação de recurso).

ALTER TABLE public.businesses
  ADD COLUMN IF NOT EXISTS account_suspension_reason text;

ALTER TABLE public.businesses
  DROP CONSTRAINT IF EXISTS businesses_account_suspension_reason_check;

ALTER TABLE public.businesses
  ADD CONSTRAINT businesses_account_suspension_reason_check
  CHECK (
    account_suspension_reason IS NULL
    OR account_suspension_reason IN (
      'titularity_not_confirmed',
      'invalid_documents',
      'terms_violation',
      'misuse_or_fraud',
      'duplicate_registration',
      'payment_or_plan',
      'legal_request',
      'other'
    )
  );

COMMENT ON COLUMN public.businesses.account_suspension_reason IS
  'Motivo da suspensão (account_status = suspended). Define o texto e passos de recurso exibidos ao titular. NULL quando ativa ou em verificação.';
