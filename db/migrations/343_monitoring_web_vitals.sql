-- Objetivo: permitir tipos web_vital e page_load em platform_monitoring_logs
-- Escopo: CHECK constraint da coluna type
-- RLS: inalterado (deny-all)
-- GRANTs: nenhum

ALTER TABLE public.platform_monitoring_logs
  DROP CONSTRAINT IF EXISTS platform_monitoring_logs_type_check;

ALTER TABLE public.platform_monitoring_logs
  ADD CONSTRAINT platform_monitoring_logs_type_check
  CHECK (
    type IN (
      'server_error',
      'client_error',
      'db_error',
      'slow_request',
      'slow_query',
      'action_failure',
      'server_lifecycle',
      'unhandled_rejection',
      'request',
      'web_vital',
      'page_load'
    )
  );

CREATE INDEX IF NOT EXISTS platform_monitoring_logs_duration_ms_idx
  ON public.platform_monitoring_logs (duration_ms DESC NULLS LAST)
  WHERE duration_ms IS NOT NULL;

CREATE INDEX IF NOT EXISTS platform_monitoring_logs_slow_types_idx
  ON public.platform_monitoring_logs (type, created_at DESC)
  WHERE type IN ('slow_request', 'slow_query', 'web_vital', 'page_load');
