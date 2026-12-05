-- Advance WhatsApp reminders (24h + configurable near window)

ALTER TABLE public.businesses
  ADD COLUMN IF NOT EXISTS advance_reminders_enabled boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS advance_reminder_near_minutes smallint NOT NULL DEFAULT 60;

ALTER TABLE public.businesses
  DROP CONSTRAINT IF EXISTS businesses_advance_reminder_near_minutes_check;

ALTER TABLE public.businesses
  ADD CONSTRAINT businesses_advance_reminder_near_minutes_check
  CHECK (advance_reminder_near_minutes IN (15, 30, 45, 60));

COMMENT ON COLUMN public.businesses.advance_reminders_enabled IS
  'Master switch for automatic WhatsApp reminders (24h + near) for this business.';

COMMENT ON COLUMN public.businesses.advance_reminder_near_minutes IS
  'Minutes before appointment for the near reminder (15, 30, 45, or 60).';

ALTER TABLE public.business_professionals
  ADD COLUMN IF NOT EXISTS advance_reminders_enabled boolean NOT NULL DEFAULT true;

COMMENT ON COLUMN public.business_professionals.advance_reminders_enabled IS
  'When false, skip automatic advance reminders for this professional (manual reminder still allowed unless general lock).';

ALTER TABLE public.booking_requests
  ADD COLUMN IF NOT EXISTS advance_reminder_24h_sent_for text,
  ADD COLUMN IF NOT EXISTS advance_reminder_near_sent_for text;

COMMENT ON COLUMN public.booking_requests.advance_reminder_24h_sent_for IS
  'Schedule fingerprint (YYYY-MM-DD|HH:MM:SS) for which the 24h reminder was sent.';

COMMENT ON COLUMN public.booking_requests.advance_reminder_near_sent_for IS
  'Schedule fingerprint for which the near reminder was sent.';

-- Extend allowed template events (global templates)
ALTER TABLE public.global_booking_notification_templates
  DROP CONSTRAINT IF EXISTS global_booking_notification_templates_event_check;

ALTER TABLE public.global_booking_notification_templates
  ADD CONSTRAINT global_booking_notification_templates_event_check
  CHECK (event = ANY (ARRAY[
    'booking_submitted'::text,
    'booking_accepted'::text,
    'booking_cancelled'::text,
    'booking_rescheduled'::text,
    'booking_reminder'::text,
    'booking_reminder_24h'::text,
    'booking_reminder_near'::text
  ]));

INSERT INTO public.global_booking_notification_templates (event, audience, body_template)
VALUES
  (
    'booking_reminder_24h',
    'patient',
    E'🏥 *{{business_name}}*\n\n📅 *Sua consulta é amanhã*\n\nOlá {{patient_name}}! 👋\n\nPassando para lembrar do seu horário:\n🩺 {{service_name}}\n👤 {{professional_name}}\n📅 {{preferred_date}} · 🕐 {{preferred_time}}\n📍 {{location_name}}\n{{location_address_formatted}}\n\n*Contamos com você amanhã.* Sua presença faz toda a diferença no seu cuidado.\n\nPor favor, *responda esta mensagem* confirmando que virá — e chegue com alguns minutos de antecedência. Estamos te esperando! 🙂'
  ),
  (
    'booking_reminder_near',
    'patient',
    E'🏥 *{{business_name}}*\n\n⏰ *Faltam {{minutes_before_label}} para sua consulta*\n\nOlá {{patient_name}}!\n\nJá estamos te esperando:\n🩺 {{service_name}}\n👤 {{professional_name}}\n📅 {{preferred_date}} · 🕐 {{preferred_time}}\n📍 {{location_name}}\n{{location_address_formatted}}\n\n*Confirme que está a caminho* respondendo esta mensagem.\n\nAté já — vamos cuidar de você com carinho! 💙'
  )
ON CONFLICT (event, audience) DO NOTHING;

-- Update manual reminder default (patient only)
UPDATE public.global_booking_notification_templates
SET body_template = E'🏥 *{{business_name}}*\n\n🔔 *Lembrete do seu horário*\n\nOlá {{patient_name}}!\n\nSó reforçando seu agendamento:\n🩺 {{service_name}}\n👤 {{professional_name}}\n📅 {{preferred_date}} · 🕐 {{preferred_time}}\n📍 {{location_name}}\n{{location_address_formatted}}\n\n*Vai conseguir comparecer?* Responda confirmando — sua resposta nos ajuda a organizar o atendimento.\n\nTe esperamos! 🙂'
WHERE event = 'booking_reminder' AND audience = 'patient';

CREATE OR REPLACE FUNCTION public.booking_schedule_fingerprint(p_date date, p_time time)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT to_char(p_date, 'YYYY-MM-DD') || '|' || to_char(p_time, 'HH24:MI:SS');
$$;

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
    AND ((br.preferred_date + br.preferred_time) AT TIME ZONE 'America/Sao_Paulo')
        >= (now() + (b.advance_reminder_near_minutes || ' minutes')::interval)
    AND ((br.preferred_date + br.preferred_time) AT TIME ZONE 'America/Sao_Paulo')
        < (now() + (b.advance_reminder_near_minutes || ' minutes')::interval + (p_window_minutes || ' minutes')::interval);
END;
$$;

COMMENT ON FUNCTION public.get_bookings_due_advance_reminder IS
  'Returns scheduled bookings due for automatic WhatsApp advance reminders within the cron window.';
