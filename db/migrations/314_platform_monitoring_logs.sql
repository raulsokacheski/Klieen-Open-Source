-- Objetivo: registrar erros de cliente (e futuros eventos técnicos) para diagnóstico no painel admin
-- Escopo: tabela public.platform_monitoring_logs
-- RLS: deny-all; leitura/escrita somente via service_role (createAdminClient)
-- GRANTs: apenas service_role

CREATE TABLE IF NOT EXISTS public.platform_monitoring_logs (
  id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  level           text NOT NULL CHECK (level IN ('debug', 'info', 'warn', 'error', 'fatal')),
  type            text NOT NULL CHECK (
    type IN (
      'server_error',
      'client_error',
      'db_error',
      'slow_request',
      'slow_query',
      'action_failure',
      'server_lifecycle',
      'unhandled_rejection',
      'request'
    )
  ),
  message         text NOT NULL,
  summary         text,
  stack           text,
  correlation_id  text,
  session_id      text,
  user_id         uuid REFERENCES auth.users (id) ON DELETE SET NULL,
  actor_email     text,
  path            text,
  method          text,
  status_code     int,
  duration_ms     int,
  user_agent      text,
  device_type     text,
  screen_size     text,
  connection_type text,
  context         jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at      timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS platform_monitoring_logs_created_at_desc_idx
  ON public.platform_monitoring_logs (created_at DESC);

CREATE INDEX IF NOT EXISTS platform_monitoring_logs_level_created_at_desc_idx
  ON public.platform_monitoring_logs (level, created_at DESC);

CREATE INDEX IF NOT EXISTS platform_monitoring_logs_type_created_at_desc_idx
  ON public.platform_monitoring_logs (type, created_at DESC);

CREATE INDEX IF NOT EXISTS platform_monitoring_logs_session_id_idx
  ON public.platform_monitoring_logs (session_id)
  WHERE session_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS platform_monitoring_logs_correlation_id_idx
  ON public.platform_monitoring_logs (correlation_id)
  WHERE correlation_id IS NOT NULL;

ALTER TABLE public.platform_monitoring_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "platform_monitoring_logs: deny all"
  ON public.platform_monitoring_logs
  FOR ALL
  USING (false)
  WITH CHECK (false);

GRANT SELECT, INSERT, DELETE ON TABLE public.platform_monitoring_logs TO service_role;

GRANT USAGE, SELECT ON SEQUENCE platform_monitoring_logs_id_seq TO service_role;
