-- Objetivo: acelerar busca de pacientes por nome/telefone/CPF no escopo do profissional
-- Escopo: índices em patient_identity_aliases, business_patients, booking_requests, manual_patients
-- RLS: ok (só índices; policies inalteradas)
-- GRANTs: nenhum

-- Alias: telefone (busca parcial por dígitos)
CREATE INDEX IF NOT EXISTS patient_identity_aliases_business_phone_idx
  ON public.patient_identity_aliases (business_id, phone_digits);

-- Alias: nome normalizado (ILIKE / prefix via text_pattern_ops em buscas prefixadas)
CREATE INDEX IF NOT EXISTS patient_identity_aliases_business_normalized_name_idx
  ON public.patient_identity_aliases (business_id, normalized_name text_pattern_ops);

-- Pacientes: nome canônico por negócio (filtro + ilike dentro do business)
CREATE INDEX IF NOT EXISTS business_patients_business_canonical_name_idx
  ON public.business_patients (business_id, canonical_name text_pattern_ops);

-- Escopo profissional: checar vínculo booking ↔ paciente sem varrer a tabela
CREATE INDEX IF NOT EXISTS booking_requests_business_prof_patient_idx
  ON public.booking_requests (business_id, professional_id, business_patient_id)
  WHERE business_patient_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS manual_patients_business_prof_patient_idx
  ON public.manual_patients (business_id, professional_id, business_patient_id)
  WHERE business_patient_id IS NOT NULL;
