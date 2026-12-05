-- Objetivo: pausar um atendimento e liberar outro no mesmo consultório.
-- Escopo: public.booking_requests.session_paused_at, session_pause_accumulated_seconds, índice de sessão ativa
-- RLS: sem RLS. A action só grava no consultório do usuário da sessão.
-- GRANTs: a tabela já está concedida ao klieen_app

ALTER TABLE public.booking_requests
  ADD COLUMN IF NOT EXISTS session_paused_at timestamptz;

ALTER TABLE public.booking_requests
  ADD COLUMN IF NOT EXISTS session_pause_accumulated_seconds integer NOT NULL DEFAULT 0;

DROP INDEX IF EXISTS public.booking_requests_one_open_session_idx;

CREATE UNIQUE INDEX booking_requests_one_open_session_idx
  ON public.booking_requests (business_id)
  WHERE session_started_at IS NOT NULL
    AND session_ended_at IS NULL
    AND session_paused_at IS NULL
    AND status <> 'done';
