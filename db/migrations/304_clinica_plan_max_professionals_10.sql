-- Objetivo: reduzir limite de profissionais do plano Clínica de 15 para 10
-- Escopo: subscription_plans (slug clinica)
-- RLS: ok (sem alteração)
-- GRANTs: nenhum

UPDATE public.subscription_plans
SET
  limits = jsonb_set(limits, '{max_professionals}', '10'::jsonb),
  updated_at = now()
WHERE slug = 'clinica'
  AND (limits->>'max_professionals')::int = 15;
