-- Post-consultation return reminders (1/3/6/12 months)

ALTER TABLE public.businesses
  ADD COLUMN IF NOT EXISTS return_reminders_enabled boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS return_reminder_whatsapp_enabled boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS return_reminder_default_interval_months smallint NOT NULL DEFAULT 6,
  ADD COLUMN IF NOT EXISTS return_reminder_intervals smallint[] NOT NULL DEFAULT ARRAY[1, 3, 6, 12]::smallint[];

ALTER TABLE public.businesses
  DROP CONSTRAINT IF EXISTS businesses_return_reminder_default_interval_months_check;

ALTER TABLE public.businesses
  ADD CONSTRAINT businesses_return_reminder_default_interval_months_check
  CHECK (return_reminder_default_interval_months IN (1, 3, 6, 12));

ALTER TABLE public.businesses
  DROP CONSTRAINT IF EXISTS businesses_return_reminder_intervals_check;

ALTER TABLE public.businesses
  ADD CONSTRAINT businesses_return_reminder_intervals_check
  CHECK (
    return_reminder_intervals <@ ARRAY[1, 3, 6, 12]::smallint[]
    AND cardinality(return_reminder_intervals) >= 1
  );

COMMENT ON COLUMN public.businesses.return_reminders_enabled IS
  'Master switch for post-consultation return reminders for this business.';

COMMENT ON COLUMN public.businesses.return_reminder_whatsapp_enabled IS
  'When true, send automatic WhatsApp to patients when return due date is reached.';

COMMENT ON COLUMN public.businesses.return_reminder_default_interval_months IS
  'Default return interval in months (1, 3, 6, or 12) applied at checkout unless overridden.';

COMMENT ON COLUMN public.businesses.return_reminder_intervals IS
  'Allowed return intervals in months available at checkout.';

ALTER TABLE public.business_professionals
  ADD COLUMN IF NOT EXISTS return_reminders_enabled boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS return_reminder_whatsapp_enabled boolean,
  ADD COLUMN IF NOT EXISTS return_reminder_default_interval_months smallint,
  ADD COLUMN IF NOT EXISTS return_reminder_intervals smallint[];

ALTER TABLE public.business_professionals
  DROP CONSTRAINT IF EXISTS business_professionals_return_reminder_default_interval_months_check;

ALTER TABLE public.business_professionals
  ADD CONSTRAINT business_professionals_return_reminder_default_interval_months_check
  CHECK (
    return_reminder_default_interval_months IS NULL
    OR return_reminder_default_interval_months IN (1, 3, 6, 12)
  );

ALTER TABLE public.business_professionals
  DROP CONSTRAINT IF EXISTS business_professionals_return_reminder_intervals_check;

ALTER TABLE public.business_professionals
  ADD CONSTRAINT business_professionals_return_reminder_intervals_check
  CHECK (
    return_reminder_intervals IS NULL
    OR (
      return_reminder_intervals <@ ARRAY[1, 3, 6, 12]::smallint[]
      AND cardinality(return_reminder_intervals) >= 1
    )
  );

COMMENT ON COLUMN public.business_professionals.return_reminders_enabled IS
  'When false, skip return reminders for consultations with this professional.';

COMMENT ON COLUMN public.business_professionals.return_reminder_whatsapp_enabled IS
  'Nullable override: when set, overrides business return_reminder_whatsapp_enabled.';

CREATE TABLE IF NOT EXISTS public.consultation_recalls (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  professional_id uuid REFERENCES public.business_professionals(id) ON DELETE SET NULL,
  source_booking_request_id uuid NOT NULL REFERENCES public.booking_requests(id) ON DELETE CASCADE,
  patient_name text NOT NULL,
  patient_phone text NOT NULL,
  person_profile_id uuid REFERENCES public.user_person_profiles(id) ON DELETE SET NULL,
  interval_months smallint NOT NULL,
  consultation_at timestamptz NOT NULL,
  due_date date NOT NULL,
  status text NOT NULL DEFAULT 'scheduled',
  whatsapp_sent_at timestamptz,
  completed_at timestamptz,
  cancelled_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT consultation_recalls_interval_months_check
    CHECK (interval_months IN (1, 3, 6, 12)),
  CONSTRAINT consultation_recalls_status_check
    CHECK (status IN ('scheduled', 'due', 'notified', 'completed', 'cancelled')),
  CONSTRAINT consultation_recalls_source_booking_unique UNIQUE (source_booking_request_id)
);

CREATE INDEX IF NOT EXISTS consultation_recalls_business_due_idx
  ON public.consultation_recalls (business_id, due_date, status);

CREATE INDEX IF NOT EXISTS consultation_recalls_professional_due_idx
  ON public.consultation_recalls (professional_id, due_date, status)
  WHERE professional_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS consultation_recalls_patient_phone_idx
  ON public.consultation_recalls (business_id, patient_phone, status);

COMMENT ON TABLE public.consultation_recalls IS
  'Post-consultation return reminders: one row per completed consultation with a programmed return interval.';

ALTER TABLE public.consultation_recalls ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Owner: manage consultation recalls" ON public.consultation_recalls;
CREATE POLICY "Owner: manage consultation recalls"
  ON public.consultation_recalls
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.businesses b
      WHERE b.id = consultation_recalls.business_id
        AND b.user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.businesses b
      WHERE b.id = consultation_recalls.business_id
        AND b.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Linked professional: manage own consultation recalls" ON public.consultation_recalls;
CREATE POLICY "Linked professional: manage own consultation recalls"
  ON public.consultation_recalls
  FOR ALL
  USING (
    professional_id IS NOT NULL
    AND EXISTS (
      SELECT 1 FROM public.business_professionals bp
      WHERE bp.id = consultation_recalls.professional_id
        AND bp.linked_user_id = auth.uid()
    )
  )
  WITH CHECK (
    professional_id IS NOT NULL
    AND EXISTS (
      SELECT 1 FROM public.business_professionals bp
      WHERE bp.id = consultation_recalls.professional_id
        AND bp.linked_user_id = auth.uid()
    )
  );

DROP TRIGGER IF EXISTS trg_consultation_recalls_updated_at ON public.consultation_recalls;
CREATE TRIGGER trg_consultation_recalls_updated_at
  BEFORE UPDATE ON public.consultation_recalls
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Extend allowed template events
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
    'professional_agenda_preview'::text,
    'return_reminder_due'::text
  ]));

INSERT INTO public.global_booking_notification_templates (event, audience, body_template)
VALUES
  (
    'return_reminder_due',
    'patient',
    E'🏥 *{{business_name}}*\n\n👋 Olá {{patient_name}}!\n\nJá faz *{{period_label}}* desde seu último atendimento com {{professional_name}}.\n\nQue tal agendar uma nova revisão? Estamos à disposição para cuidar da sua saúde visual.\n\n📅 Agende por aqui: {{public_booking_url}}'
  )
ON CONFLICT (event, audience) DO NOTHING;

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
  WHERE cr.status = 'scheduled'
    AND cr.due_date <= v_today + p_window_days
    AND b.return_reminders_enabled = true
    AND (bp.id IS NULL OR bp.return_reminders_enabled IS DISTINCT FROM false)
    AND (bp.id IS NULL OR bp.booking_notifications_enabled IS DISTINCT FROM false);
END;
$$;

COMMENT ON FUNCTION public.get_consultation_recalls_due IS
  'Returns active consultation recalls whose due date has been reached (America/Sao_Paulo).';

REVOKE EXECUTE ON FUNCTION public.get_consultation_recalls_due(int) FROM anon;
REVOKE EXECUTE ON FUNCTION public.get_consultation_recalls_due(int) FROM authenticated;

-- Plan feature: return_reminders (Pro tier and above)
UPDATE public.subscription_plans
SET features = features || '{"return_reminders": false}'::jsonb
WHERE slug = 'gratis';

UPDATE public.subscription_plans
SET features = features || '{"return_reminders": false}'::jsonb
WHERE slug = 'basico';

UPDATE public.subscription_plans
SET features = features || '{"return_reminders": true}'::jsonb
WHERE slug IN ('pro', 'clinica', 'apoiador', 'enterprise');
