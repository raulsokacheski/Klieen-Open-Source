-- Objetivo: Restaurar visibilidade de pacientes manuais legados (professional_id NULL) para o profissional com vínculo de agendamento.
-- Escopo: manual_patients RLS; backfill adicional de professional_id
-- RLS: policy "Linked professional: manage own manual patients" atualizada
-- GRANTs: nenhum

-- Backfill adicional: qualquer agendamento do paciente (não só o primeiro)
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
  ORDER BY mp_inner.id, br.created_at DESC
) sub
WHERE mp.id = sub.manual_id
  AND mp.professional_id IS NULL;

DROP POLICY IF EXISTS "Linked professional: manage own manual patients" ON public.manual_patients;

CREATE POLICY "Linked professional: manage own manual patients"
  ON public.manual_patients
  FOR ALL
  USING (
    EXISTS (
      SELECT 1
      FROM public.business_professionals bp
      WHERE bp.business_id = manual_patients.business_id
        AND bp.linked_user_id = auth.uid()
        AND (
          manual_patients.professional_id = bp.id
          OR (
            manual_patients.professional_id IS NULL
            AND public.linked_professional_has_patient_access(
              manual_patients.business_id,
              bp.id,
              manual_patients.patient_phone,
              manual_patients.patient_name
            )
          )
        )
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.business_professionals bp
      WHERE bp.business_id = manual_patients.business_id
        AND bp.linked_user_id = auth.uid()
        AND (
          manual_patients.professional_id = bp.id
          OR (
            manual_patients.professional_id IS NULL
            AND public.linked_professional_has_patient_access(
              manual_patients.business_id,
              bp.id,
              manual_patients.patient_phone,
              manual_patients.patient_name
            )
          )
        )
    )
  );
