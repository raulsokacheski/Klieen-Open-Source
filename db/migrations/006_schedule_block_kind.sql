-- Objetivo: distinguir bloqueio de horário vs pré-reserva interna na agenda.
-- Segurança: RLS existente em business_schedule_blocks continua como camada de autorização.

ALTER TABLE public.business_schedule_blocks
  ADD COLUMN IF NOT EXISTS block_kind text NOT NULL DEFAULT 'block'
  CHECK (block_kind IN ('block', 'hold'));

COMMENT ON COLUMN public.business_schedule_blocks.block_kind IS
  'block = intervalo bloqueado; hold = pré-reserva interna (anotação, sem notificações).';

COMMENT ON COLUMN public.business_schedule_blocks.reason IS
  'Observação do bloqueio ou anotação da pré-reserva (ex.: nome do paciente em negociação).';
