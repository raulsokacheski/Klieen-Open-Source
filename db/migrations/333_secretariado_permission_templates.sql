-- Objetivo: templates de permissão (Recepção/Master/Admin) e overrides por secretário
-- Escopo: business_professionals.secretariado_template, secretariado_module_overrides
-- RLS: ok (gates no app; colunas só mutáveis pelo dono via server actions)
-- GRANTs: nenhum

ALTER TABLE public.business_professionals
  ADD COLUMN IF NOT EXISTS secretariado_template text NOT NULL DEFAULT 'recepcao',
  ADD COLUMN IF NOT EXISTS secretariado_module_overrides jsonb NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE public.business_professionals
  DROP CONSTRAINT IF EXISTS business_professionals_secretariado_template_check;

ALTER TABLE public.business_professionals
  ADD CONSTRAINT business_professionals_secretariado_template_check
  CHECK (secretariado_template IN ('recepcao', 'master', 'admin'));

COMMENT ON COLUMN public.business_professionals.secretariado_template IS
  'Perfil pré-configurado do secretariado: recepcao | master | admin.';

COMMENT ON COLUMN public.business_professionals.secretariado_module_overrides IS
  'Overrides JSON { module_key: boolean } sobre o preset do template. Hard deny: p_patients, b_danger_zone, b_billing, b_invite_secretary.';

UPDATE public.business_professionals
SET
  secretariado_template = 'recepcao',
  secretariado_module_overrides = '{}'::jsonb
WHERE professional_type = 'temp';
