-- Objetivo: trava geral de WhatsApp automático por unidade
-- Escopo: business_locations.booking_notifications_enabled;
--         get_bookings_due_advance_reminder, get_professionals_due_agenda_preview,
--         get_consultation_recalls_due
-- RLS: ok (coluna na tabela já protegida; funções STABLE sem policy nova)
-- GRANTs: nenhum

ALTER TABLE public.business_locations
  ADD COLUMN IF NOT EXISTS booking_notifications_enabled boolean NOT NULL DEFAULT true;

COMMENT ON COLUMN public.business_locations.booking_notifications_enabled IS
  'Quando false, agendamentos desta unidade não disparam WhatsApp automático (paciente e profissional). Lembrete manual pelo painel continua permitido.';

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
    LEFT JOIN public.business_locations bl ON bl.id = br.location_id
    WHERE br.status = 'scheduled'
      AND b.advance_reminders_enabled = true
      AND br.preferred_date IS NOT NULL
      AND br.preferred_time IS NOT NULL
      AND (bp.id IS NULL OR bp.booking_notifications_enabled IS DISTINCT FROM false)
      AND (bp.id IS NULL OR bp.advance_reminders_enabled IS DISTINCT FROM false)
      AND (br.location_id IS NULL OR bl.booking_notifications_enabled IS DISTINCT FROM false)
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

  RETURN QUERY
  SELECT
    br.id AS booking_request_id,
    br.business_id,
    b.advance_reminder_near_minutes::int AS near_minutes
  FROM public.booking_requests br
  INNER JOIN public.businesses b ON b.id = br.business_id
  LEFT JOIN public.business_professionals bp ON bp.id = br.professional_id
  LEFT JOIN public.business_locations bl ON bl.id = br.location_id
  WHERE br.status = 'scheduled'
    AND b.advance_reminders_enabled = true
    AND br.preferred_date IS NOT NULL
    AND br.preferred_time IS NOT NULL
    AND (bp.id IS NULL OR bp.booking_notifications_enabled IS DISTINCT FROM false)
    AND (bp.id IS NULL OR bp.advance_reminders_enabled IS DISTINCT FROM false)
    AND (br.location_id IS NULL OR bl.booking_notifications_enabled IS DISTINCT FROM false)
    AND (
      br.advance_reminder_near_sent_for IS NULL
      OR br.advance_reminder_near_sent_for <> public.booking_schedule_fingerprint(br.preferred_date, br.preferred_time)
    )
    AND ((br.preferred_date + br.preferred_time) AT TIME ZONE 'America/Sao_Paulo') > now()
    AND now() >= ((br.preferred_date + br.preferred_time) AT TIME ZONE 'America/Sao_Paulo')
        - (b.advance_reminder_near_minutes || ' minutes')::interval;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_professionals_due_agenda_preview(
  p_window_minutes int DEFAULT 15,
  p_ignore_time_window boolean DEFAULT false
)
RETURNS TABLE (
  professional_id uuid,
  business_id uuid,
  target_date date
)
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
  v_now_brt timestamp;
  v_today date;
  v_target date;
  v_time time;
  v_window_end time;
BEGIN
  v_now_brt := now() AT TIME ZONE 'America/Sao_Paulo';
  v_today := v_now_brt::date;
  v_target := v_today + 1;
  v_time := v_now_brt::time;
  v_window_end := time '18:00' + (p_window_minutes || ' minutes')::interval;

  IF NOT p_ignore_time_window THEN
    IF v_time < time '18:00' OR v_time >= v_window_end THEN
      RETURN;
    END IF;
  END IF;

  RETURN QUERY
  SELECT DISTINCT
    br.professional_id,
    br.business_id,
    v_target AS target_date
  FROM public.booking_requests br
  INNER JOIN public.businesses b ON b.id = br.business_id
  INNER JOIN public.business_professionals bp ON bp.id = br.professional_id
  LEFT JOIN public.business_locations bl ON bl.id = br.location_id
  WHERE br.status = 'scheduled'
    AND br.preferred_date = v_target
    AND br.professional_id IS NOT NULL
    AND br.preferred_time IS NOT NULL
    AND b.agenda_preview_enabled = true
    AND bp.is_active = true
    AND bp.booking_notifications_enabled IS DISTINCT FROM false
    AND bp.agenda_preview_enabled IS DISTINCT FROM false
    AND (br.location_id IS NULL OR bl.booking_notifications_enabled IS DISTINCT FROM false)
    AND NOT EXISTS (
      SELECT 1
      FROM public.professional_agenda_preview_sent s
      WHERE s.professional_id = br.professional_id
        AND s.target_date = v_target
    );
END;
$$;

CREATE OR REPLACE FUNCTION public.get_consultation_recalls_due(
  p_window_days int DEFAULT 0
)
RETURNS TABLE (
  recall_id uuid,
  business_id uuid,
  professional_id uuid
)
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
  v_today date;
BEGIN
  v_today := (now() AT TIME ZONE 'America/Sao_Paulo')::date;

  RETURN QUERY
  SELECT
    cr.id AS recall_id,
    cr.business_id,
    cr.professional_id
  FROM public.consultation_recalls cr
  INNER JOIN public.businesses b ON b.id = cr.business_id
  LEFT JOIN public.business_professionals bp ON bp.id = cr.professional_id
  LEFT JOIN public.booking_requests br ON br.id = cr.source_booking_request_id
  LEFT JOIN public.business_locations bl ON bl.id = br.location_id
  WHERE cr.status = 'scheduled'
    AND cr.due_date <= v_today + p_window_days
    AND b.return_reminders_enabled = true
    AND (bp.id IS NULL OR bp.return_reminders_enabled IS DISTINCT FROM false)
    AND (bp.id IS NULL OR bp.booking_notifications_enabled IS DISTINCT FROM false)
    AND (br.location_id IS NULL OR bl.booking_notifications_enabled IS DISTINCT FROM false);
END;
$$;
