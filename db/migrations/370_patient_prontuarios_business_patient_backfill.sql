-- Objetivo: vincular prontuários órfãos (business_patient_id null) ao cadastro canônico do paciente
-- Escopo: patient_prontuarios.business_patient_id
-- RLS: ok (UPDATE de FK apenas)
-- GRANTs: nenhum

-- Pacientes com telefone: match via aliases
UPDATE public.patient_prontuarios pp
SET business_patient_id = a.business_patient_id
FROM public.patient_identity_aliases a
WHERE pp.business_patient_id IS NULL
  AND pp.business_id = a.business_id
  AND trim(coalesce(pp.patient_phone, '')) <> ''
  AND public.normalize_phone_digits(pp.patient_phone) = a.phone_digits
  AND public.normalize_patient_name_for_key(pp.patient_name) = a.normalized_name;

-- Pacientes sem telefone: match via business_patients (contact_phone_available = false)
UPDATE public.patient_prontuarios pp
SET business_patient_id = bp.id
FROM public.business_patients bp
WHERE pp.business_patient_id IS NULL
  AND pp.business_id = bp.business_id
  AND trim(coalesce(pp.patient_phone, '')) = ''
  AND bp.contact_phone_available = false
  AND public.normalize_patient_name_for_key(pp.patient_name)
    = public.normalize_patient_name_for_key(bp.canonical_name);
