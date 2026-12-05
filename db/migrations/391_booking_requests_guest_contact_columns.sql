-- Objetivo: alinhar booking_requests ao código pós-restore (e-mail e nascimento do guest)
-- Escopo: booking_requests.patient_email, booking_requests.patient_birth_date
-- RLS: ok (colunas nullable; policies existentes cobrem a tabela)
-- GRANTs: nenhum (tabela já concedida a authenticated via bootstrap)

ALTER TABLE public.booking_requests
  ADD COLUMN IF NOT EXISTS patient_email text;

ALTER TABLE public.booking_requests
  ADD COLUMN IF NOT EXISTS patient_birth_date date;

COMMENT ON COLUMN public.booking_requests.patient_email IS
  'E-mail opcional informado no agendamento público/guest; usado em notificações.';

COMMENT ON COLUMN public.booking_requests.patient_birth_date IS
  'Data de nascimento opcional informada no agendamento público/guest.';
