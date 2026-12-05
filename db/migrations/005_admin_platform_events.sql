-- Objetivo: log interno de eventos de plataforma (novo usuário, novo negócio).
-- Segurança: RLS deny-all; acesso somente via service_role (createAdminClient no servidor).

CREATE TABLE IF NOT EXISTS public.admin_platform_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type text NOT NULL CHECK (event_type IN ('user_signup', 'business_created')),
  entity_id uuid NOT NULL,
  summary text NOT NULL,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT admin_platform_events_type_entity_unique UNIQUE (event_type, entity_id)
);

CREATE INDEX IF NOT EXISTS admin_platform_events_created_at_desc_idx
  ON public.admin_platform_events (created_at DESC);

CREATE INDEX IF NOT EXISTS admin_platform_events_type_created_at_desc_idx
  ON public.admin_platform_events (event_type, created_at DESC);

ALTER TABLE public.admin_platform_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "admin_platform_events: deny all"
  ON public.admin_platform_events
  FOR ALL
  USING (false)
  WITH CHECK (false);

GRANT ALL ON TABLE public.admin_platform_events TO service_role;
