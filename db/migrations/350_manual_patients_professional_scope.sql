-- Objetivo: Isolar pacientes manuais por profissional; corrigir RLS que permitia acesso cruzado entre profissionais vinculados.
-- Escopo: manual_patients.professional_id; função linked_professional_has_patient_access; policies de paciente/prontuário/cadastro canônico
-- RLS: policies reescritas para exigir vínculo booking OU manual_patients.professional_id = bp.id
-- GRANTs: nenhum

-- ── Coluna de escopo ──────────────────────────────────────────────────────────

ALTER TABLE public.manual_patients
  ADD COLUMN IF NOT EXISTS professional_id uuid REFERENCES public.business_professionals(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS manual_patients_business_professional_idx
  ON public.manual_patients (business_id, professional_id)
  WHERE professional_id IS NOT NULL;

-- Backfill: primeiro agendamento do paciente (mesma identidade phone+nome)
UPDATE public.manual_patients mp
SET professional_id = sub.professional_id
FROM (
  SELECT DISTINCT ON (mp_inner.id)
    mp_inner.id AS manual_id,
    br.professional_id
  FROM public.manual_patients mp_inner
  JOIN public.booking_requests br
    ON br.business_id = mp_inner.business_id
   AND br.patient_phone = mp_inner.patient_phone
   AND public.normalize_patient_name_for_key(br.patient_name)
     = public.normalize_patient_name_for_key(mp_inner.patient_name)
   AND br.professional_id IS NOT NULL
  WHERE mp_inner.professional_id IS NULL
  ORDER BY mp_inner.id, br.created_at ASC
) sub
WHERE mp.id = sub.manual_id
  AND mp.professional_id IS NULL;

-- ── Função auxiliar (policies + consistência) ─────────────────────────────────

CREATE OR REPLACE FUNCTION public.linked_professional_has_patient_access(
  p_business_id uuid,
  p_professional_id uuid,
  p_patient_phone text,
  p_patient_name text
) RETURNS boolean
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.booking_requests br
    WHERE br.business_id = p_business_id
      AND br.professional_id = p_professional_id
      AND br.patient_phone = p_patient_phone
      AND public.normalize_patient_name_for_key(br.patient_name)
        = public.normalize_patient_name_for_key(p_patient_name)
  )
  OR EXISTS (
    SELECT 1
    FROM public.manual_patients mp
    WHERE mp.business_id = p_business_id
      AND mp.professional_id = p_professional_id
      AND mp.patient_phone = p_patient_phone
      AND public.normalize_patient_name_for_key(mp.patient_name)
        = public.normalize_patient_name_for_key(p_patient_name)
  );
$$;

CREATE OR REPLACE FUNCTION public.linked_professional_has_business_patient_access(
  p_business_id uuid,
  p_professional_id uuid,
  p_business_patient_id uuid
) RETURNS boolean
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.booking_requests br
    WHERE br.business_id = p_business_id
      AND br.professional_id = p_professional_id
      AND br.business_patient_id = p_business_patient_id
  )
  OR EXISTS (
    SELECT 1
    FROM public.manual_patients mp
    WHERE mp.business_id = p_business_id
      AND mp.professional_id = p_professional_id
      AND mp.business_patient_id = p_business_patient_id
  );
$$;

-- ── manual_patients ───────────────────────────────────────────────────────────

DROP POLICY IF EXISTS "Linked professional: manage manual patients" ON public.manual_patients;

CREATE POLICY "Linked professional: manage own manual patients"
  ON public.manual_patients
  FOR ALL
  USING (
    EXISTS (
      SELECT 1
      FROM public.business_professionals bp
      WHERE bp.business_id = manual_patients.business_id
        AND bp.linked_user_id = auth.uid()
        AND manual_patients.professional_id = bp.id
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.business_professionals bp
      WHERE bp.business_id = manual_patients.business_id
        AND bp.linked_user_id = auth.uid()
        AND manual_patients.professional_id = bp.id
    )
  );

-- ── patient_prontuarios ───────────────────────────────────────────────────────

DROP POLICY IF EXISTS "Linked professional: access own patient prontuarios" ON public.patient_prontuarios;

CREATE POLICY "Linked professional: access own patient prontuarios"
  ON public.patient_prontuarios
  FOR ALL
  USING (
    EXISTS (
      SELECT 1
      FROM public.business_professionals bp
      WHERE bp.business_id = patient_prontuarios.business_id
        AND bp.linked_user_id = auth.uid()
        AND public.linked_professional_has_patient_access(
          patient_prontuarios.business_id,
          bp.id,
          patient_prontuarios.patient_phone,
          patient_prontuarios.patient_name
        )
    )
  );

-- ── prontuario child tables ───────────────────────────────────────────────────

DROP POLICY IF EXISTS "Linked professional: access own patient module data" ON public.prontuario_module_data;
CREATE POLICY "Linked professional: access own patient module data"
  ON public.prontuario_module_data
  FOR ALL
  USING (
    EXISTS (
      SELECT 1
      FROM public.patient_prontuarios pp
      JOIN public.business_professionals bp ON bp.business_id = pp.business_id
      WHERE pp.id = prontuario_module_data.prontuario_id
        AND bp.linked_user_id = auth.uid()
        AND public.linked_professional_has_patient_access(
          pp.business_id,
          bp.id,
          pp.patient_phone,
          pp.patient_name
        )
    )
  );

DROP POLICY IF EXISTS "Linked professional: access own patient notes" ON public.prontuario_note_entries;
CREATE POLICY "Linked professional: access own patient notes"
  ON public.prontuario_note_entries
  FOR ALL
  USING (
    EXISTS (
      SELECT 1
      FROM public.patient_prontuarios pp
      JOIN public.business_professionals bp ON bp.business_id = pp.business_id
      WHERE pp.id = prontuario_note_entries.prontuario_id
        AND bp.linked_user_id = auth.uid()
        AND public.linked_professional_has_patient_access(
          pp.business_id,
          bp.id,
          pp.patient_phone,
          pp.patient_name
        )
    )
  );

DROP POLICY IF EXISTS "Linked professional: access own patient files" ON public.prontuario_file_entries;
CREATE POLICY "Linked professional: access own patient files"
  ON public.prontuario_file_entries
  FOR ALL
  USING (
    EXISTS (
      SELECT 1
      FROM public.patient_prontuarios pp
      JOIN public.business_professionals bp ON bp.business_id = pp.business_id
      WHERE pp.id = prontuario_file_entries.prontuario_id
        AND bp.linked_user_id = auth.uid()
        AND public.linked_professional_has_patient_access(
          pp.business_id,
          bp.id,
          pp.patient_phone,
          pp.patient_name
        )
    )
  );

DROP POLICY IF EXISTS "Linked professional: access own patient evolucao" ON public.prontuario_evolucao_entries;
CREATE POLICY "Linked professional: access own patient evolucao"
  ON public.prontuario_evolucao_entries
  FOR ALL
  USING (
    EXISTS (
      SELECT 1
      FROM public.patient_prontuarios pp
      JOIN public.business_professionals bp ON bp.business_id = pp.business_id
      WHERE pp.id = prontuario_evolucao_entries.prontuario_id
        AND bp.linked_user_id = auth.uid()
        AND public.linked_professional_has_patient_access(
          pp.business_id,
          bp.id,
          pp.patient_phone,
          pp.patient_name
        )
    )
  );

DROP POLICY IF EXISTS "Linked professional: access encounter snapshots" ON public.prontuario_encounter_snapshots;
CREATE POLICY "Linked professional: access encounter snapshots"
  ON public.prontuario_encounter_snapshots
  FOR ALL
  USING (
    EXISTS (
      SELECT 1
      FROM public.patient_prontuarios pp
      JOIN public.business_professionals bp ON bp.business_id = pp.business_id
      WHERE pp.id = prontuario_encounter_snapshots.prontuario_id
        AND bp.linked_user_id = auth.uid()
        AND public.linked_professional_has_patient_access(
          pp.business_id,
          bp.id,
          pp.patient_phone,
          pp.patient_name
        )
    )
  );

-- ── patient_notes / patient_files (legacy) ────────────────────────────────────

DROP POLICY IF EXISTS "Linked professional: access patient notes" ON public.patient_notes;
CREATE POLICY "Linked professional: access patient notes"
  ON public.patient_notes
  FOR ALL
  USING (
    EXISTS (
      SELECT 1
      FROM public.business_professionals bp
      WHERE bp.business_id = patient_notes.business_id
        AND bp.linked_user_id = auth.uid()
        AND public.linked_professional_has_patient_access(
          patient_notes.business_id,
          bp.id,
          patient_notes.patient_phone,
          patient_notes.patient_name
        )
    )
  );

DROP POLICY IF EXISTS "Linked professional: access patient files" ON public.patient_files;
CREATE POLICY "Linked professional: access patient files"
  ON public.patient_files
  FOR ALL
  USING (
    EXISTS (
      SELECT 1
      FROM public.business_professionals bp
      WHERE bp.business_id = patient_files.business_id
        AND bp.linked_user_id = auth.uid()
        AND public.linked_professional_has_patient_access(
          patient_files.business_id,
          bp.id,
          patient_files.patient_phone,
          patient_files.patient_name
        )
    )
  );

-- ── business_patients / patient_identity_aliases ──────────────────────────────

DROP POLICY IF EXISTS "Linked professional: access business_patients" ON public.business_patients;
CREATE POLICY "Linked professional: access business_patients"
  ON public.business_patients
  FOR ALL
  USING (
    EXISTS (
      SELECT 1
      FROM public.business_professionals bp
      WHERE bp.business_id = business_patients.business_id
        AND bp.linked_user_id = auth.uid()
        AND public.linked_professional_has_business_patient_access(
          business_patients.business_id,
          bp.id,
          business_patients.id
        )
    )
  );

DROP POLICY IF EXISTS "Linked professional: access patient_identity_aliases" ON public.patient_identity_aliases;
CREATE POLICY "Linked professional: access patient_identity_aliases"
  ON public.patient_identity_aliases
  FOR ALL
  USING (
    EXISTS (
      SELECT 1
      FROM public.business_professionals bp
      WHERE bp.business_id = patient_identity_aliases.business_id
        AND bp.linked_user_id = auth.uid()
        AND public.linked_professional_has_business_patient_access(
          patient_identity_aliases.business_id,
          bp.id,
          patient_identity_aliases.business_patient_id
        )
    )
  );
