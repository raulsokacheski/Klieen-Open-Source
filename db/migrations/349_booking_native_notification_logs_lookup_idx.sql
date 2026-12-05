-- Objetivo: acelerar lookup do último log booking_accepted por solicitação.
-- Escopo: booking_native_notification_logs
-- RLS: ok (índice apenas)
-- GRANTs: nenhum

CREATE INDEX IF NOT EXISTS booking_native_notification_logs_lookup_idx
  ON public.booking_native_notification_logs (
    business_id,
    booking_request_id,
    webhook_event,
    audience,
    created_at DESC
  )
  WHERE booking_request_id IS NOT NULL;
