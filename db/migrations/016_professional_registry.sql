-- Registro em conselho profissional (CRM, CROO, COREN, etc.) por profissional da clínica.

ALTER TABLE public.business_professionals
  ADD COLUMN IF NOT EXISTS professional_registry text;

COMMENT ON COLUMN public.business_professionals.professional_registry IS
  'Número de registro no conselho profissional (ex.: CRM/SP 123456, CROO/MG 12.345). Opcional; pode aparecer na página pública de agendamento.';
