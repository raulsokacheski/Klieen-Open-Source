-- Objetivo: lembrete "perto" dispara ao entrar no prazo (advance_reminder_near_minutes) e tolera cron atrasado até o horário da consulta
-- Escopo: public.get_bookings_due_advance_reminder (kind near)
-- RLS: ok (função STABLE, sem alteração de policies)
-- GRANTs: nenhum

CREATE OR REPLACE FUNCTION public.get_bookings_due_advance_reminder(
  p_kind text,
  p_window_minutes int DEFAULT 15
)
RETURNS TABLE (
  booking_request_id uuid,
  business_id uuid,
  near_minutes int
)
LANGUAGE plpgsql
STABLE
AS $$
BEGIN
  IF p_kind NOT IN ('24h', 'near') THEN
    RAISE EXCEPTION 'Invalid reminder kind: %', p_kind;
  END IF;

  IF p_kind = '24h' THEN
    RETURN QUERY
    SELECT
      br.id AS booking_request_id,
      br.business_id,
      b.advance_reminder_near_minutes::int AS near_minutes
    FROM public.booking_requests br
    INNER JOIN public.businesses b ON b.id = br.business_id
    LEFT JOIN public.business_professionals bp ON bp.id = br.professional_id
    WHERE br.status = 'scheduled'
      AND b.advance_reminders_enabled = true
      AND br.preferred_date IS NOT NULL
      AND br.preferred_time IS NOT NULL
      AND (bp.id IS NULL OR bp.booking_notifications_enabled IS DISTINCT FROM false)
      AND (bp.id IS NULL OR bp.advance_reminders_enabled IS DISTINCT FROM false)
      AND (
        br.advance_reminder_24h_sent_for IS NULL
        OR br.advance_reminder_24h_sent_for <> public.booking_schedule_fingerprint(br.preferred_date, br.preferred_time)
      )
      AND ((br.preferred_date + br.preferred_time) AT TIME ZONE 'America/Sao_Paulo')
          >= (now() + interval '24 hours')
      AND ((br.preferred_date + br.preferred_time) AT TIME ZONE 'America/Sao_Paulo')
          < (now() + interval '24 hours' + (p_window_minutes || ' minutes')::interval);
    RETURN;
  END IF;

  -- Near: due from (appointment - near_minutes) until appointment start; idempotency column prevents duplicates
  RETURN QUERY
  SELECT
    br.id AS booking_request_id,
    br.business_id,
    b.advance_reminder_near_minutes::int AS near_minutes
  FROM public.booking_requests br
  INNER JOIN public.businesses b ON b.id = br.business_id
  LEFT JOIN public.business_professionals bp ON bp.id = br.professional_id
  WHERE br.status = 'scheduled'
    AND b.advance_reminders_enabled = true
    AND br.preferred_date IS NOT NULL
    AND br.preferred_time IS NOT NULL
    AND (bp.id IS NULL OR bp.booking_notifications_enabled IS DISTINCT FROM false)
    AND (bp.id IS NULL OR bp.advance_reminders_enabled IS DISTINCT FROM false)
    AND (
      br.advance_reminder_near_sent_for IS NULL
      OR br.advance_reminder_near_sent_for <> public.booking_schedule_fingerprint(br.preferred_date, br.preferred_time)
    )
    AND ((br.preferred_date + br.preferred_time) AT TIME ZONE 'America/Sao_Paulo') > now()
    AND now() >= ((br.preferred_date + br.preferred_time) AT TIME ZONE 'America/Sao_Paulo')
        - (b.advance_reminder_near_minutes || ' minutes')::interval;
END;
$$;

COMMENT ON FUNCTION public.get_bookings_due_advance_reminder IS
  'Returns scheduled bookings due for automatic WhatsApp advance reminders. Near kind: from configured minutes before appointment until start (catch-up if cron delayed).';
