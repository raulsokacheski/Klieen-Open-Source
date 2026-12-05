-- Subscription plans (manual assignment by super admin).
-- RLS is the authorization layer; authenticated users get SELECT only on own subscription.

CREATE TABLE IF NOT EXISTS public.subscription_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  price_cents integer NOT NULL DEFAULT 0 CHECK (price_cents >= 0),
  sort_order smallint NOT NULL DEFAULT 0,
  limits jsonb NOT NULL DEFAULT '{}'::jsonb,
  features jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT subscription_plans_slug_check CHECK (
    slug IN ('gratis', 'basico', 'pro', 'clinica', 'apoiador')
  )
);

CREATE TABLE IF NOT EXISTS public.user_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES auth.users (id) ON DELETE CASCADE,
  plan_id uuid NOT NULL REFERENCES public.subscription_plans (id),
  starts_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz,
  assigned_by uuid REFERENCES public.admin_users (id) ON DELETE SET NULL,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS user_subscriptions_plan_id_idx ON public.user_subscriptions (plan_id);
CREATE INDEX IF NOT EXISTS user_subscriptions_expires_at_idx ON public.user_subscriptions (expires_at)
  WHERE expires_at IS NOT NULL;

ALTER TABLE public.subscription_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_subscriptions ENABLE ROW LEVEL SECURITY;

-- Catalog: readable by any authenticated user (for /settings/plano).
CREATE POLICY subscription_plans_select_authenticated ON public.subscription_plans
  FOR SELECT TO authenticated
  USING (is_active = true);

-- Own subscription only; no client writes.
CREATE POLICY user_subscriptions_select_own ON public.user_subscriptions
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

-- Seed 5 plans
INSERT INTO public.subscription_plans (slug, name, description, price_cents, sort_order, limits, features)
VALUES
  (
    'gratis',
    'Grátis',
    'Agenda e agendamento online para começar.',
    0,
    1,
    '{"max_owned_businesses":1,"max_professionals":1,"max_locations":1}'::jsonb,
    '{
      "prontuario": false,
      "professional_invite": false,
      "advance_reminders": false,
      "whatsapp_transactional_submitted": false,
      "whatsapp_transactional_accepted": false,
      "whatsapp_transactional_cancelled": false,
      "whatsapp_transactional_rescheduled": false,
      "whatsapp_agenda_preview": false,
      "whatsapp_templates_edit": false,
      "whatsapp_evolution_own": false,
      "landing_customization": false,
      "financeiro_basico": false,
      "financeiro_avancado": false,
      "relatorios": false,
      "multiconsultorio": false
    }'::jsonb
  ),
  (
    'basico',
    'Básico',
    'Ficha clínica e avisos WhatsApp com textos padrão.',
    3990,
    2,
    '{"max_owned_businesses":1,"max_professionals":2,"max_locations":2}'::jsonb,
    '{
      "prontuario": true,
      "professional_invite": true,
      "advance_reminders": true,
      "whatsapp_transactional_submitted": true,
      "whatsapp_transactional_accepted": true,
      "whatsapp_transactional_cancelled": true,
      "whatsapp_transactional_rescheduled": true,
      "whatsapp_agenda_preview": false,
      "whatsapp_templates_edit": false,
      "whatsapp_evolution_own": false,
      "landing_customization": false,
      "financeiro_basico": true,
      "financeiro_avancado": false,
      "relatorios": false,
      "multiconsultorio": false
    }'::jsonb
  ),
  (
    'pro',
    'Pro',
    'Personalize tudo — landing, mensagens e relatórios. Recomendado.',
    5990,
    3,
    '{"max_owned_businesses":2,"max_professionals":5,"max_locations":5}'::jsonb,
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
  ),
  (
    'clinica',
    'Clínica',
    'Tudo do Pro para clínicas com equipe maior.',
    9990,
    4,
    '{"max_owned_businesses":5,"max_professionals":15,"max_locations":10}'::jsonb,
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
  ),
  (
    'apoiador',
    'Apoiador',
    'Apoie o KLIEEN e tenha acesso direto à equipe de desenvolvimento.',
    25990,
    5,
    '{"max_owned_businesses":null,"max_professionals":null,"max_locations":null}'::jsonb,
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
ON CONFLICT (slug) DO NOTHING;

-- Backfill: every user_profile gets gratis subscription
INSERT INTO public.user_subscriptions (user_id, plan_id)
SELECT up.user_id, sp.id
FROM public.user_profiles up
CROSS JOIN public.subscription_plans sp
WHERE sp.slug = 'gratis'
  AND NOT EXISTS (
    SELECT 1 FROM public.user_subscriptions us WHERE us.user_id = up.user_id
  );
