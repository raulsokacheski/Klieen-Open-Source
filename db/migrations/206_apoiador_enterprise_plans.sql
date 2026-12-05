-- Apoiador: limites 20/20 + plano Enterprise (sob consulta, escopo personalizado).

ALTER TABLE public.subscription_plans
  DROP CONSTRAINT IF EXISTS subscription_plans_slug_check;

ALTER TABLE public.subscription_plans
  ADD CONSTRAINT subscription_plans_slug_check CHECK (
    slug IN ('gratis', 'basico', 'pro', 'clinica', 'apoiador', 'enterprise')
  );

UPDATE public.subscription_plans
SET
  limits = '{"max_professionals":20,"max_locations":20}'::jsonb,
  description = 'Acesso direto ao grupo Dev para influenciar e melhorar o KLIEEN.',
  updated_at = now()
WHERE slug = 'apoiador';

INSERT INTO public.subscription_plans (slug, name, description, price_cents, sort_order, limits, features)
VALUES (
  'enterprise',
  'Enterprise',
  'Plano sob medida para operações com escopo e condições comerciais personalizadas.',
  0,
  6,
  '{"max_professionals":null,"max_locations":null}'::jsonb,
  '{
    "prontuario": true,
    "professional_invite": true,
    "advance_reminders": true,
    "whatsapp_transactional_submitted": true,
    "whatsapp_transactional_accepted": true,
    "whatsapp_transactional_cancelled": true,
    "whatsapp_transactional_rescheduled": true,
    "whatsapp_agenda_preview": true,
    "whatsapp_templates_edit": true,
    "whatsapp_evolution_own": true,
    "landing_customization": true,
    "financeiro_basico": true,
    "financeiro_avancado": true,
    "relatorios": true,
    "multiconsultorio": true
  }'::jsonb
)
ON CONFLICT (slug) DO UPDATE SET
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  price_cents = EXCLUDED.price_cents,
  sort_order = EXCLUDED.sort_order,
  limits = EXCLUDED.limits,
  features = EXCLUDED.features,
  updated_at = now();
