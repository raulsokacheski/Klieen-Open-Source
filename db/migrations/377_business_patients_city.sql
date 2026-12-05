-- Objetivo: cidade do paciente no cadastro canônico (business_patients)
-- Escopo: business_patients.city
-- RLS: ok (coluna em tabela com RLS já ativa; sem mudança de policy)
-- GRANTs: nenhum

ALTER TABLE public.business_patients
  ADD COLUMN IF NOT EXISTS city text;

COMMENT ON COLUMN public.business_patients.city IS
  'Cidade de residência/referência do paciente (opcional; usada em cadastro e ficha clínica).';
