-- Objetivo: registrar tráfego suspeito (bots, varreduras, abuso de API) para o painel admin
-- Escopo: tabela public.platform_security_logs
-- RLS: deny-all; leitura/escrita somente via service_role (createAdminClient)
-- GRANTs: apenas service_role

CREATE TABLE IF NOT EXISTS public.platform_security_logs (
  id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  category        text NOT NULL CHECK (category IN ('bot', 'api')),
  reason          text NOT NULL CHECK (
    reason IN (
      'wp_probe',
      'path_probe',
      'isbot',
      'scanner_ua',
      'api_call',
      'api_auth_fail',
      'api_rate_limited',
      'api_server_error',
      'rate_spike'
    )
  ),
  threat_level    text NOT NULL DEFAULT 'info' CHECK (threat_level IN ('info', 'warn', 'alert')),
  ip              text,
  path            text NOT NULL,
  method          text NOT NULL,
  status_code     int NOT NULL,
  duration_ms     int NOT NULL DEFAULT 0,
  user_agent      text,
  correlation_id  text,
  context         jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at      timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS platform_security_logs_created_at_desc_idx
  ON public.platform_security_logs (created_at DESC);

CREATE INDEX IF NOT EXISTS platform_security_logs_category_idx
  ON public.platform_security_logs (category);

CREATE INDEX IF NOT EXISTS platform_security_logs_threat_level_idx
  ON public.platform_security_logs (threat_level);

CREATE INDEX IF NOT EXISTS platform_security_logs_reason_idx
  ON public.platform_security_logs (reason);

CREATE INDEX IF NOT EXISTS platform_security_logs_ip_idx
  ON public.platform_security_logs (ip)
  WHERE ip IS NOT NULL;

ALTER TABLE public.platform_security_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "platform_security_logs: deny all"
  ON public.platform_security_logs
  FOR ALL
  USING (false)
  WITH CHECK (false);

GRANT SELECT, INSERT, DELETE ON TABLE public.platform_security_logs TO service_role;

GRANT USAGE, SELECT ON SEQUENCE platform_security_logs_id_seq TO service_role;
