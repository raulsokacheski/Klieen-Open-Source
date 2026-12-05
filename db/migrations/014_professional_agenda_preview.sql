-- Professional agenda preview WhatsApp (day-before summary at 18h BRT)

ALTER TABLE public.businesses
  ADD COLUMN IF NOT EXISTS agenda_preview_enabled boolean NOT NULL DEFAULT true;

COMMENT ON COLUMN public.businesses.agenda_preview_enabled IS
  'Master switch for automatic WhatsApp agenda preview sent to professionals at 18h for next day.';

ALTER TABLE public.business_professionals
  ADD COLUMN IF NOT EXISTS agenda_preview_enabled boolean NOT NULL DEFAULT true;

COMMENT ON COLUMN public.business_professionals.agenda_preview_enabled IS
  'When false, skip automatic day-before agenda preview WhatsApp for this professional.';

CREATE TABLE IF NOT EXISTS public.professional_agenda_preview_sent (
  professional_id uuid NOT NULL REFERENCES public.business_professionals(id) ON DELETE CASCADE,
  target_date date NOT NULL,
  sent_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (professional_id, target_date)
);

COMMENT ON TABLE public.professional_agenda_preview_sent IS
  'Idempotency: one agenda preview per professional per target appointment date.';

ALTER TABLE public.professional_agenda_preview_sent ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "professional_agenda_preview_sent_deny_anon" ON public.professional_agenda_preview_sent;
DROP POLICY IF EXISTS "professional_agenda_preview_sent_deny_authenticated" ON public.professional_agenda_preview_sent;

CREATE POLICY "professional_agenda_preview_sent_deny_anon"
  ON public.professional_agenda_preview_sent FOR ALL TO anon USING (false) WITH CHECK (false);

CREATE POLICY "professional_agenda_preview_sent_deny_authenticated"
  ON public.professional_agenda_preview_sent FOR ALL TO authenticated USING (false) WITH CHECK (false);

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
    'booking_reminder_near'::text,
    'professional_agenda_preview'::text
  ]));

INSERT INTO public.global_booking_notification_templates (event, audience, body_template)
VALUES
  (
    'professional_agenda_preview',
    'professional',
    E'📅 *Sua agenda de amanhã*\n\nOlá {{professional_name}}!\n\nAmanhã ({{target_date_label}}) você tem *{{appointment_count_label}}*, com horários das {{time_ranges_label}}.\n\nBoa preparação! 🙂'
  )
ON CONFLICT (event, audience) DO NOTHING;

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
  WHERE br.status = 'scheduled'
    AND br.preferred_date = v_target
    AND br.professional_id IS NOT NULL
    AND br.preferred_time IS NOT NULL
    AND b.agenda_preview_enabled = true
    AND bp.is_active = true
    AND bp.booking_notifications_enabled IS DISTINCT FROM false
    AND bp.agenda_preview_enabled IS DISTINCT FROM false
    AND NOT EXISTS (
      SELECT 1
      FROM public.professional_agenda_preview_sent s
      WHERE s.professional_id = br.professional_id
        AND s.target_date = v_target
    );
END;
$$;

COMMENT ON FUNCTION public.get_professionals_due_agenda_preview IS
  'Returns professionals due for day-before agenda preview WhatsApp (18h BRT window, or forced).';

REVOKE EXECUTE ON FUNCTION public.get_professionals_due_agenda_preview(int, boolean) FROM anon;
REVOKE EXECUTE ON FUNCTION public.get_professionals_due_agenda_preview(int, boolean) FROM authenticated;
