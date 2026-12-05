-- Objetivo: persistir resultado da verificação de segurança ao parear WhatsApp próprio
-- Escopo: business_evolution_integrations
-- RLS: ok (policies existentes permanecem)
-- GRANTs: nenhum

ALTER TABLE public.business_evolution_integrations
  ADD COLUMN IF NOT EXISTS wa_security_status text
    CHECK (wa_security_status IN ('pending', 'approved', 'rejected')),
  ADD COLUMN IF NOT EXISTS wa_security_rejected_reason text
    CHECK (
      wa_security_rejected_reason IN (
        'duplicate_number',
        'low_history',
        'check_unavailable'
      )
    ),
  ADD COLUMN IF NOT EXISTS wa_security_checked_at timestamptz,
  ADD COLUMN IF NOT EXISTS wa_security_snapshot jsonb;

COMMENT ON COLUMN public.business_evolution_integrations.wa_security_status IS
  'Estado da verificação de segurança pós-pareamento (pending, approved, rejected).';

COMMENT ON COLUMN public.business_evolution_integrations.wa_security_rejected_reason IS
  'Motivo do bloqueio: duplicate_number, low_history ou check_unavailable.';

COMMENT ON COLUMN public.business_evolution_integrations.wa_security_snapshot IS
  'Auditoria da verificação (chat_count, oldest_chat_at, etc.).';

CREATE INDEX IF NOT EXISTS business_evolution_integrations_connected_digits_idx
  ON public.business_evolution_integrations (connected_whatsapp_digits)
  WHERE connected_whatsapp_digits IS NOT NULL;
