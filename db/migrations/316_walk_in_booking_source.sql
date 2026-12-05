-- Objetivo: identificar atendimentos avulsos (sem data/hora) vs agendamentos com origem conhecida
-- Escopo: booking_requests.booking_source + índice para sessões avulsas ativas
-- RLS: ok (coluna adicional; policies existentes em booking_requests)
-- GRANTs: nenhum

ALTER TABLE public.booking_requests
  ADD COLUMN IF NOT EXISTS booking_source text;

ALTER TABLE public.booking_requests
  DROP CONSTRAINT IF EXISTS booking_requests_booking_source_check;

ALTER TABLE public.booking_requests
  ADD CONSTRAINT booking_requests_booking_source_check
  CHECK (
    booking_source IS NULL
    OR booking_source = ANY (
      ARRAY['public'::text, 'dashboard_scheduled'::text, 'walk_in'::text]
    )
  );

COMMENT ON COLUMN public.booking_requests.booking_source IS
  'Origem: public (página), dashboard_scheduled (agenda manual), walk_in (atendimento avulso). NULL = legado.';

CREATE INDEX IF NOT EXISTS booking_requests_walk_in_active_idx
  ON public.booking_requests (business_id, professional_id)
  WHERE preferred_date IS NULL
    AND preferred_time IS NULL
    AND session_started_at IS NOT NULL
    AND session_ended_at IS NULL
    AND status <> 'done';
