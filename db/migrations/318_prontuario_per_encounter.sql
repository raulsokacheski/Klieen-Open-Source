-- Objetivo: vincular registros clínicos ao atendimento e snapshots por consulta
-- Escopo: prontuario_note_entries, prontuario_file_entries, prontuario_encounter_snapshots
-- RLS: policies para snapshots
-- GRANTs: authenticated com RLS

-- ── booking_id em notas e arquivos ────────────────────────────────────────────

ALTER TABLE public.prontuario_note_entries
  ADD COLUMN IF NOT EXISTS booking_id uuid
  REFERENCES public.booking_requests(id) ON DELETE SET NULL;

ALTER TABLE public.prontuario_file_entries
  ADD COLUMN IF NOT EXISTS booking_id uuid
  REFERENCES public.booking_requests(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS prontuario_note_entries_booking_idx
  ON public.prontuario_note_entries (booking_id)
  WHERE booking_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS prontuario_file_entries_booking_idx
  ON public.prontuario_file_entries (booking_id)
  WHERE booking_id IS NOT NULL;

-- ── snapshots por atendimento ─────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.prontuario_encounter_snapshots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  prontuario_id uuid NOT NULL REFERENCES public.patient_prontuarios(id) ON DELETE CASCADE,
  module_id uuid NOT NULL REFERENCES public.prontuario_schema_modules(id) ON DELETE CASCADE,
  booking_id uuid NOT NULL REFERENCES public.booking_requests(id) ON DELETE CASCADE,
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  finalized_at timestamptz,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS prontuario_encounter_snapshots_unique
  ON public.prontuario_encounter_snapshots (prontuario_id, module_id, booking_id);

CREATE INDEX IF NOT EXISTS prontuario_encounter_snapshots_booking_idx
  ON public.prontuario_encounter_snapshots (booking_id);

ALTER TABLE public.prontuario_encounter_snapshots ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owner: full access encounter snapshots"
  ON public.prontuario_encounter_snapshots
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.patient_prontuarios pp
      JOIN public.businesses b ON b.id = pp.business_id
      WHERE pp.id = prontuario_encounter_snapshots.prontuario_id
        AND b.user_id = auth.uid()
    )
  );

CREATE POLICY "Linked professional: access encounter snapshots"
  ON public.prontuario_encounter_snapshots
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.patient_prontuarios pp
      JOIN public.business_professionals bp ON bp.business_id = pp.business_id
      WHERE pp.id = prontuario_encounter_snapshots.prontuario_id
        AND bp.linked_user_id = auth.uid()
        AND (
          EXISTS (
            SELECT 1 FROM public.booking_requests br
            WHERE br.business_id = pp.business_id
              AND br.patient_phone = pp.patient_phone
              AND public.normalize_patient_name_for_key(br.patient_name)
                = public.normalize_patient_name_for_key(pp.patient_name)
              AND br.professional_id = bp.id
          )
          OR EXISTS (
            SELECT 1 FROM public.manual_patients mp
            WHERE mp.business_id = pp.business_id
              AND mp.patient_phone = pp.patient_phone
              AND public.normalize_patient_name_for_key(mp.patient_name)
                = public.normalize_patient_name_for_key(pp.patient_name)
          )
        )
    )
  );

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.prontuario_encounter_snapshots TO authenticated;
GRANT ALL ON TABLE public.prontuario_encounter_snapshots TO service_role;
