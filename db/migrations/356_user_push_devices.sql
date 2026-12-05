-- Objetivo: Registrar tokens FCM/APNs por usuário logado (app Capacitor pro/dono).
-- Escopo: public.user_push_devices
-- RLS: usuário autenticado só CRUD nos próprios tokens
-- GRANTs: SELECT/INSERT/UPDATE/DELETE para authenticated (não ALL TABLES)

CREATE TABLE IF NOT EXISTS public.user_push_devices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  fcm_token text NOT NULL,
  platform text NOT NULL CHECK (platform IN ('android', 'ios', 'web')),
  app_variant text NOT NULL DEFAULT 'prod'
    CHECK (app_variant IN ('local', 'internal', 'prod')),
  device_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT user_push_devices_user_token_uidx UNIQUE (user_id, fcm_token)
);

CREATE INDEX IF NOT EXISTS user_push_devices_user_id_idx
  ON public.user_push_devices (user_id);

CREATE INDEX IF NOT EXISTS user_push_devices_token_idx
  ON public.user_push_devices (fcm_token);

ALTER TABLE public.user_push_devices ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS user_push_devices_select_own ON public.user_push_devices;
CREATE POLICY user_push_devices_select_own
  ON public.user_push_devices
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS user_push_devices_insert_own ON public.user_push_devices;
CREATE POLICY user_push_devices_insert_own
  ON public.user_push_devices
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS user_push_devices_update_own ON public.user_push_devices;
CREATE POLICY user_push_devices_update_own
  ON public.user_push_devices
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS user_push_devices_delete_own ON public.user_push_devices;
CREATE POLICY user_push_devices_delete_own
  ON public.user_push_devices
  FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_push_devices TO authenticated;
GRANT ALL ON public.user_push_devices TO service_role;

COMMENT ON TABLE public.user_push_devices IS
  'Tokens FCM/APNs do app Capacitor; envio server-side via service_role.';
