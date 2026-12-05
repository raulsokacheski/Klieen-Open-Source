-- Manual patient notification log (contacts outside automated WhatsApp flow)

CREATE TABLE IF NOT EXISTS public.patient_manual_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  professional_id uuid REFERENCES public.business_professionals(id) ON DELETE SET NULL,
  patient_phone text NOT NULL,
  patient_name text NOT NULL,
  note text,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT patient_manual_notifications_note_len_check
    CHECK (note IS NULL OR char_length(note) <= 500)
);

CREATE INDEX IF NOT EXISTS patient_manual_notifications_business_phone_idx
  ON public.patient_manual_notifications (business_id, patient_phone, created_at DESC);

COMMENT ON TABLE public.patient_manual_notifications IS
  'Staff-registered manual notifications to patients (phone/WhatsApp outside system send flow).';

ALTER TABLE public.patient_manual_notifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Owner: full access manual notifications" ON public.patient_manual_notifications;
CREATE POLICY "Owner: full access manual notifications"
  ON public.patient_manual_notifications
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.businesses b
      WHERE b.id = patient_manual_notifications.business_id
        AND b.user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.businesses b
      WHERE b.id = patient_manual_notifications.business_id
        AND b.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Linked professional: access manual notifications" ON public.patient_manual_notifications;
CREATE POLICY "Linked professional: access manual notifications"
  ON public.patient_manual_notifications
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.business_professionals bp
      WHERE bp.business_id = patient_manual_notifications.business_id
        AND bp.linked_user_id = auth.uid()
        AND EXISTS (
          SELECT 1 FROM public.booking_requests br
          WHERE br.business_id = patient_manual_notifications.business_id
            AND br.patient_phone = patient_manual_notifications.patient_phone
            AND br.professional_id = bp.id
        )
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.business_professionals bp
      WHERE bp.business_id = patient_manual_notifications.business_id
        AND bp.linked_user_id = auth.uid()
        AND EXISTS (
          SELECT 1 FROM public.booking_requests br
          WHERE br.business_id = patient_manual_notifications.business_id
            AND br.patient_phone = patient_manual_notifications.patient_phone
            AND br.professional_id = bp.id
        )
    )
  );

DROP POLICY IF EXISTS "Temp professional: no manual notification access" ON public.patient_manual_notifications;
CREATE POLICY "Temp professional: no manual notification access"
  ON public.patient_manual_notifications
  AS RESTRICTIVE
  USING (NOT public.caller_is_temp_professional());

GRANT SELECT, INSERT ON TABLE public.patient_manual_notifications TO authenticated;
GRANT ALL ON TABLE public.patient_manual_notifications TO service_role;
