-- Objetivo: histórico append-only do paciente (cadastro, edição, agendamentos, status)
-- Escopo: tabela patient_activity_events
-- RLS: owner + profissional vinculado (mesmo padrão de business_patients)
-- GRANTs: SELECT para authenticated; INSERT via service_role (helper admin)

CREATE TABLE IF NOT EXISTS public.patient_activity_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  business_patient_id uuid NOT NULL REFERENCES public.business_patients(id) ON DELETE CASCADE,
  event_type text NOT NULL,
  actor_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  actor_kind text NOT NULL,
  booking_request_id uuid,
  summary text NOT NULL,
  metadata jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT patient_activity_events_event_type_check
    CHECK (
      event_type = ANY (
        ARRAY[
          'patient_registered'::text,
          'patient_edited'::text,
          'patient_merged'::text,
          'booking_created'::text,
          'booking_status_changed'::text,
          'booking_checked_in'::text
        ]
      )
    ),
  CONSTRAINT patient_activity_events_actor_kind_check
    CHECK (
      actor_kind = ANY (
        ARRAY['user'::text, 'system'::text, 'public_patient'::text]
      )
    ),
  CONSTRAINT patient_activity_events_summary_len_check
    CHECK (char_length(summary) > 0 AND char_length(summary) <= 500)
);

CREATE INDEX IF NOT EXISTS patient_activity_events_patient_created_idx
  ON public.patient_activity_events (business_id, business_patient_id, created_at DESC);

CREATE INDEX IF NOT EXISTS patient_activity_events_booking_idx
  ON public.patient_activity_events (booking_request_id)
  WHERE booking_request_id IS NOT NULL;

COMMENT ON TABLE public.patient_activity_events IS
  'Linha do tempo operacional do paciente (cadastro, edição, origem de agendamento, status). Sem backfill legado.';

ALTER TABLE public.patient_activity_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Owner: select patient activity events" ON public.patient_activity_events;
CREATE POLICY "Owner: select patient activity events"
  ON public.patient_activity_events
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.businesses b
      WHERE b.id = patient_activity_events.business_id
        AND b.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Linked professional: select patient activity events" ON public.patient_activity_events;
CREATE POLICY "Linked professional: select patient activity events"
  ON public.patient_activity_events
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.business_professionals bp
      WHERE bp.business_id = patient_activity_events.business_id
        AND bp.linked_user_id = auth.uid()
        AND (
          EXISTS (
            SELECT 1 FROM public.booking_requests br
            WHERE br.business_patient_id = patient_activity_events.business_patient_id
              AND br.professional_id = bp.id
          )
          OR EXISTS (
            SELECT 1 FROM public.manual_patients mp
            WHERE mp.business_patient_id = patient_activity_events.business_patient_id
          )
        )
    )
  );

DROP POLICY IF EXISTS "Temp professional: no patient activity access" ON public.patient_activity_events;
CREATE POLICY "Temp professional: no patient activity access"
  ON public.patient_activity_events
  AS RESTRICTIVE
  USING (NOT public.caller_is_temp_professional());

GRANT SELECT ON TABLE public.patient_activity_events TO authenticated;
GRANT ALL ON TABLE public.patient_activity_events TO service_role;
