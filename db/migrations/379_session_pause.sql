-- Objetivo: permitir pausar atendimento e iniciar outro (multi-sessão), retomar depois
-- Escopo: booking_requests.session_paused_at, session_pause_accumulated_seconds; índice walk-in ativo
-- RLS: ok (colunas adicionais; policies existentes em booking_requests)
-- GRANTs: nenhum

ALTER TABLE public.booking_requests
  ADD COLUMN IF NOT EXISTS session_paused_at timestamptz;

ALTER TABLE public.booking_requests
  ADD COLUMN IF NOT EXISTS session_pause_accumulated_seconds integer NOT NULL DEFAULT 0;

COMMENT ON COLUMN public.booking_requests.session_paused_at IS
  'Quando preenchido, a sessão está pausada (não conta como ativa; libera início de outro atendimento).';

COMMENT ON COLUMN public.booking_requests.session_pause_accumulated_seconds IS
  'Segundos acumulados em pausa (somados a cada resume); usado no relógio de tempo útil.';

-- Recria índice de walk-in ativo excluindo sessões pausadas
DROP INDEX IF EXISTS public.booking_requests_walk_in_active_idx;

CREATE INDEX IF NOT EXISTS booking_requests_walk_in_active_idx
  ON public.booking_requests (business_id, professional_id)
  WHERE preferred_date IS NULL
    AND preferred_time IS NULL
    AND session_started_at IS NOT NULL
    AND session_ended_at IS NULL
    AND session_paused_at IS NULL
    AND status <> 'done';
