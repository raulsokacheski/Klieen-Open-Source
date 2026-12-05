-- Chamados de revisão de titularidade quando CPF/CNPJ já está cadastrado em outro negócio.

ALTER TABLE public.support_tickets
  ADD COLUMN IF NOT EXISTS ticket_category text NOT NULL DEFAULT 'general',
  ADD COLUMN IF NOT EXISTS related_business_id uuid REFERENCES public.businesses(id) ON DELETE SET NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'support_tickets_ticket_category_check'
  ) THEN
    ALTER TABLE public.support_tickets
      ADD CONSTRAINT support_tickets_ticket_category_check
      CHECK (ticket_category IN ('general', 'tax_id_ownership_review'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_support_tickets_category
  ON public.support_tickets (ticket_category)
  WHERE ticket_category <> 'general';

CREATE INDEX IF NOT EXISTS idx_support_tickets_related_business
  ON public.support_tickets (related_business_id)
  WHERE related_business_id IS NOT NULL;

COMMENT ON COLUMN public.support_tickets.ticket_category IS
  'general: suporte padrão; tax_id_ownership_review: disputa/revisão de titularidade CPF/CNPJ.';

COMMENT ON COLUMN public.support_tickets.related_business_id IS
  'Negócio relacionado ao chamado (ex.: conta que já possui o CPF/CNPJ disputado).';

ALTER TABLE public.admin_platform_events
  DROP CONSTRAINT IF EXISTS admin_platform_events_event_type_check;

ALTER TABLE public.admin_platform_events
  ADD CONSTRAINT admin_platform_events_event_type_check
  CHECK (event_type IN ('user_signup', 'business_created', 'tax_id_ownership_review'));
