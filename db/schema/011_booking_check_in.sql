-- Objetivo: check-in do horário antes de iniciar o atendimento.
-- Escopo: public.booking_requests.checked_in_at
-- RLS: sem RLS. A action só grava no consultório do usuário da sessão.
-- GRANTs: a tabela já está concedida ao klieen_app

ALTER TABLE public.booking_requests
  ADD COLUMN IF NOT EXISTS checked_in_at timestamptz;
