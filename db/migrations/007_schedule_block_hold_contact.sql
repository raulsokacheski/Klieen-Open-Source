-- Objetivo: dados opcionais de contato na pré-reserva interna (hold).
-- Segurança: RLS existente em business_schedule_blocks continua como camada de autorização.

ALTER TABLE public.business_schedule_blocks
  ADD COLUMN IF NOT EXISTS hold_contact_name text,
  ADD COLUMN IF NOT EXISTS hold_contact_phone text,
  ADD COLUMN IF NOT EXISTS hold_convenio text;

COMMENT ON COLUMN public.business_schedule_blocks.hold_contact_name IS
  'Nome do paciente/interessado na pré-reserva (opcional; só quando block_kind = hold).';

COMMENT ON COLUMN public.business_schedule_blocks.hold_contact_phone IS
  'Telefone na pré-reserva (opcional; dígitos normalizados com DDI 55).';

COMMENT ON COLUMN public.business_schedule_blocks.hold_convenio IS
  'Convênio informado na pré-reserva (opcional).';

COMMENT ON COLUMN public.business_schedule_blocks.reason IS
  'Observação do bloqueio ou notas adicionais da pré-reserva.';
