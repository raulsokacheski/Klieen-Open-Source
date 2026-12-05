-- Objetivo: identificar pacientes por nome+telefone (não só telefone) em prontuários, notas, arquivos e cadastro manual
-- Escopo: patient_prontuarios, patient_notes, patient_files, manual_patients; RLS de profissional vinculado
-- RLS: policies atualizadas nesta migration
-- GRANTs: nenhum

CREATE OR REPLACE FUNCTION public.normalize_patient_name_for_key(name text)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT lower(trim(regexp_replace(coalesce(name, ''), '\s+', ' ', 'g')));
$$;

-- ── patient_prontuarios ───────────────────────────────────────────────────────

ALTER TABLE public.patient_prontuarios
  ADD COLUMN IF NOT EXISTS patient_name text;

UPDATE public.patient_prontuarios pp
SET patient_name = sub.patient_name
FROM (
  SELECT DISTINCT ON (br.business_id, br.patient_phone)
    br.business_id,
    br.patient_phone,
    br.patient_name
  FROM public.booking_requests br
  ORDER BY br.business_id, br.patient_phone, br.created_at DESC
) sub
WHERE pp.business_id = sub.business_id
  AND pp.patient_phone = sub.patient_phone
  AND (pp.patient_name IS NULL OR trim(pp.patient_name) = '');

UPDATE public.patient_prontuarios
SET patient_name = 'Paciente'
WHERE patient_name IS NULL OR trim(patient_name) = '';

ALTER TABLE public.patient_prontuarios
  ALTER COLUMN patient_name SET NOT NULL;

ALTER TABLE public.patient_prontuarios
  DROP CONSTRAINT IF EXISTS patient_prontuarios_business_id_schema_id_patient_phone_key;

CREATE UNIQUE INDEX IF NOT EXISTS patient_prontuarios_identity_unique
  ON public.patient_prontuarios (
    business_id,
    schema_id,
    patient_phone,
    public.normalize_patient_name_for_key(patient_name)
  );

-- ── patient_notes ─────────────────────────────────────────────────────────────

ALTER TABLE public.patient_notes
  ADD COLUMN IF NOT EXISTS patient_name text;

UPDATE public.patient_notes pn
SET patient_name = sub.patient_name
FROM (
  SELECT DISTINCT ON (br.business_id, br.patient_phone)
    br.business_id,
    br.patient_phone,
    br.patient_name
  FROM public.booking_requests br
  ORDER BY br.business_id, br.patient_phone, br.created_at DESC
) sub
WHERE pn.business_id = sub.business_id
  AND pn.patient_phone = sub.patient_phone
  AND (pn.patient_name IS NULL OR trim(pn.patient_name) = '');

UPDATE public.patient_notes
SET patient_name = 'Paciente'
WHERE patient_name IS NULL OR trim(patient_name) = '';

ALTER TABLE public.patient_notes
  ALTER COLUMN patient_name SET NOT NULL;

CREATE INDEX IF NOT EXISTS patient_notes_business_identity_idx
  ON public.patient_notes (
    business_id,
    patient_phone,
    public.normalize_patient_name_for_key(patient_name)
  );

-- ── patient_files ─────────────────────────────────────────────────────────────

ALTER TABLE public.patient_files
  ADD COLUMN IF NOT EXISTS patient_name text;

UPDATE public.patient_files pf
SET patient_name = sub.patient_name
FROM (
  SELECT DISTINCT ON (br.business_id, br.patient_phone)
    br.business_id,
    br.patient_phone,
    br.patient_name
  FROM public.booking_requests br
  ORDER BY br.business_id, br.patient_phone, br.created_at DESC
) sub
WHERE pf.business_id = sub.business_id
  AND pf.patient_phone = sub.patient_phone
  AND (pf.patient_name IS NULL OR trim(pf.patient_name) = '');

UPDATE public.patient_files
SET patient_name = 'Paciente'
WHERE patient_name IS NULL OR trim(patient_name) = '';

ALTER TABLE public.patient_files
  ALTER COLUMN patient_name SET NOT NULL;

CREATE INDEX IF NOT EXISTS patient_files_business_identity_idx
  ON public.patient_files (
    business_id,
    patient_phone,
    public.normalize_patient_name_for_key(patient_name)
  );

-- ── manual_patients ───────────────────────────────────────────────────────────

DROP INDEX IF EXISTS public.manual_patients_business_phone_unique;

CREATE UNIQUE INDEX IF NOT EXISTS manual_patients_business_identity_unique
  ON public.manual_patients (
    business_id,
    patient_phone,
    public.normalize_patient_name_for_key(patient_name)
  );

-- ── RLS: patient_prontuarios ──────────────────────────────────────────────────

DROP POLICY IF EXISTS "Linked professional: access own patient prontuarios" ON public.patient_prontuarios;
CREATE POLICY "Linked professional: access own patient prontuarios"
  ON public.patient_prontuarios
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.business_professionals bp
      WHERE bp.business_id = patient_prontuarios.business_id
        AND bp.linked_user_id = auth.uid()
        AND (
          EXISTS (
            SELECT 1 FROM public.booking_requests br
            WHERE br.business_id = patient_prontuarios.business_id
              AND br.patient_phone = patient_prontuarios.patient_phone
              AND public.normalize_patient_name_for_key(br.patient_name)
                = public.normalize_patient_name_for_key(patient_prontuarios.patient_name)
              AND br.professional_id = bp.id
          )
          OR EXISTS (
            SELECT 1 FROM public.manual_patients mp
            WHERE mp.business_id = patient_prontuarios.business_id
              AND mp.patient_phone = patient_prontuarios.patient_phone
              AND public.normalize_patient_name_for_key(mp.patient_name)
                = public.normalize_patient_name_for_key(patient_prontuarios.patient_name)
          )
        )
    )
  );

-- ── RLS: prontuario child tables ──────────────────────────────────────────────

DROP POLICY IF EXISTS "Linked professional: access own patient module data" ON public.prontuario_module_data;
CREATE POLICY "Linked professional: access own patient module data"
  ON public.prontuario_module_data
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.patient_prontuarios pp
      JOIN public.business_professionals bp ON bp.business_id = pp.business_id
      WHERE pp.id = prontuario_module_data.prontuario_id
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

DROP POLICY IF EXISTS "Linked professional: access own patient notes" ON public.prontuario_note_entries;
CREATE POLICY "Linked professional: access own patient notes"
  ON public.prontuario_note_entries
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.patient_prontuarios pp
      JOIN public.business_professionals bp ON bp.business_id = pp.business_id
      WHERE pp.id = prontuario_note_entries.prontuario_id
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

DROP POLICY IF EXISTS "Linked professional: access own patient files" ON public.prontuario_file_entries;
CREATE POLICY "Linked professional: access own patient files"
  ON public.prontuario_file_entries
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.patient_prontuarios pp
      JOIN public.business_professionals bp ON bp.business_id = pp.business_id
      WHERE pp.id = prontuario_file_entries.prontuario_id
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

DROP POLICY IF EXISTS "Linked professional: access own patient evolucao" ON public.prontuario_evolucao_entries;
CREATE POLICY "Linked professional: access own patient evolucao"
  ON public.prontuario_evolucao_entries
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.patient_prontuarios pp
      JOIN public.business_professionals bp ON bp.business_id = pp.business_id
      WHERE pp.id = prontuario_evolucao_entries.prontuario_id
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

-- ── RLS: patient_notes / patient_files (legacy) ───────────────────────────────

DROP POLICY IF EXISTS "Linked professional: access patient notes" ON public.patient_notes;
CREATE POLICY "Linked professional: access patient notes"
  ON public.patient_notes
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.business_professionals bp
      WHERE bp.business_id = patient_notes.business_id
        AND bp.linked_user_id = auth.uid()
        AND (
          EXISTS (
            SELECT 1 FROM public.booking_requests br
            WHERE br.business_id = patient_notes.business_id
              AND br.patient_phone = patient_notes.patient_phone
              AND public.normalize_patient_name_for_key(br.patient_name)
                = public.normalize_patient_name_for_key(patient_notes.patient_name)
              AND br.professional_id = bp.id
          )
          OR EXISTS (
            SELECT 1 FROM public.manual_patients mp
            WHERE mp.business_id = patient_notes.business_id
              AND mp.patient_phone = patient_notes.patient_phone
              AND public.normalize_patient_name_for_key(mp.patient_name)
                = public.normalize_patient_name_for_key(patient_notes.patient_name)
          )
        )
    )
  );

DROP POLICY IF EXISTS "Linked professional: access patient files" ON public.patient_files;
CREATE POLICY "Linked professional: access patient files"
  ON public.patient_files
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.business_professionals bp
      WHERE bp.business_id = patient_files.business_id
        AND bp.linked_user_id = auth.uid()
        AND (
          EXISTS (
            SELECT 1 FROM public.booking_requests br
            WHERE br.business_id = patient_files.business_id
              AND br.patient_phone = patient_files.patient_phone
              AND public.normalize_patient_name_for_key(br.patient_name)
                = public.normalize_patient_name_for_key(patient_files.patient_name)
              AND br.professional_id = bp.id
          )
          OR EXISTS (
            SELECT 1 FROM public.manual_patients mp
            WHERE mp.business_id = patient_files.business_id
              AND mp.patient_phone = patient_files.patient_phone
              AND public.normalize_patient_name_for_key(mp.patient_name)
                = public.normalize_patient_name_for_key(patient_files.patient_name)
          )
        )
    )
  );

-- ── RLS: patient_manual_notifications ─────────────────────────────────────────

DROP POLICY IF EXISTS "Linked professional: access manual notifications" ON public.patient_manual_notifications;
CREATE POLICY "Linked professional: access manual notifications"
  ON public.patient_manual_notifications
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.business_professionals bp
      WHERE bp.business_id = patient_manual_notifications.business_id
        AND bp.linked_user_id = auth.uid()
        AND (
          EXISTS (
            SELECT 1 FROM public.booking_requests br
            WHERE br.business_id = patient_manual_notifications.business_id
              AND br.patient_phone = patient_manual_notifications.patient_phone
              AND public.normalize_patient_name_for_key(br.patient_name)
                = public.normalize_patient_name_for_key(patient_manual_notifications.patient_name)
              AND br.professional_id = bp.id
          )
          OR EXISTS (
            SELECT 1 FROM public.manual_patients mp
            WHERE mp.business_id = patient_manual_notifications.business_id
              AND mp.patient_phone = patient_manual_notifications.patient_phone
              AND public.normalize_patient_name_for_key(mp.patient_name)
                = public.normalize_patient_name_for_key(patient_manual_notifications.patient_name)
          )
        )
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.business_professionals bp
      WHERE bp.business_id = patient_manual_notifications.business_id
        AND bp.linked_user_id = auth.uid()
        AND (
          EXISTS (
            SELECT 1 FROM public.booking_requests br
            WHERE br.business_id = patient_manual_notifications.business_id
              AND br.patient_phone = patient_manual_notifications.patient_phone
              AND public.normalize_patient_name_for_key(br.patient_name)
                = public.normalize_patient_name_for_key(patient_manual_notifications.patient_name)
              AND br.professional_id = bp.id
          )
          OR EXISTS (
            SELECT 1 FROM public.manual_patients mp
            WHERE mp.business_id = patient_manual_notifications.business_id
              AND mp.patient_phone = patient_manual_notifications.patient_phone
              AND public.normalize_patient_name_for_key(mp.patient_name)
                = public.normalize_patient_name_for_key(patient_manual_notifications.patient_name)
          )
        )
    )
  );
