-- Objetivo: adicionar limite max_secretaries em subscription_plans (separado de profissionais)
-- Escopo: subscription_plans.limits (jsonb)
-- RLS: ok (sem alteração)
-- GRANTs: nenhum

-- Grátis: 0 | Básico: 1 | Pro: 2 | Clínica: 3 | Apoiador: 4 | Enterprise: null (ilimitado)

UPDATE public.subscription_plans
SET
  limits = jsonb_set(limits, '{max_secretaries}', '0'::jsonb),
  updated_at = now()
WHERE slug = 'gratis';

UPDATE public.subscription_plans
SET
  limits = jsonb_set(limits, '{max_secretaries}', '1'::jsonb),
  updated_at = now()
WHERE slug = 'basico';

UPDATE public.subscription_plans
SET
  limits = jsonb_set(limits, '{max_secretaries}', '2'::jsonb),
  updated_at = now()
WHERE slug = 'pro';

UPDATE public.subscription_plans
SET
  limits = jsonb_set(limits, '{max_secretaries}', '3'::jsonb),
  updated_at = now()
WHERE slug = 'clinica';

UPDATE public.subscription_plans
SET
  limits = jsonb_set(limits, '{max_secretaries}', '4'::jsonb),
  updated_at = now()
WHERE slug = 'apoiador';

UPDATE public.subscription_plans
SET
  limits = jsonb_set(limits, '{max_secretaries}', 'null'::jsonb),
  updated_at = now()
WHERE slug = 'enterprise';
