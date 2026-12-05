-- Objetivo: secretariado pode gravar ficha clínica de profissionais assistidos; auditoria de pré-atendimento
-- Escopo: clinical_ficha_records (RLS write secretariado); booking_requests.pre_attendance_ready_by
-- RLS: policy INSERT/UPDATE para secretariado assistido; SELECT já existia
-- GRANTs: nenhum

ALTER TABLE public.booking_requests
  ADD COLUMN IF NOT EXISTS pre_attendance_ready_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;

COMMENT ON COLUMN public.booking_requests.pre_attendance_ready_by IS
  'Auth user que concluiu o pré-atendimento (auditoria).';

-- Secretariado: gravar ficha só de profissionais assistidos (não receita — ficha é clinical_ficha_records)
DROP POLICY IF EXISTS "Secretariado: write clinical ficha for assisted" ON public.clinical_ficha_records;

CREATE POLICY "Secretariado: write clinical ficha for assisted"
  ON public.clinical_ficha_records
  FOR INSERT
  WITH CHECK (
    public.secretariado_is_active_in_business(clinical_ficha_records.business_id)
    AND public.secretariado_can_manage_assisted_professional(
      clinical_ficha_records.business_id,
      clinical_ficha_records.professional_id
    )
  );

CREATE POLICY "Secretariado: update clinical ficha for assisted"
  ON public.clinical_ficha_records
  FOR UPDATE
  USING (
    public.secretariado_is_active_in_business(clinical_ficha_records.business_id)
    AND public.secretariado_can_manage_assisted_professional(
      clinical_ficha_records.business_id,
      clinical_ficha_records.professional_id
    )
  )
  WITH CHECK (
    public.secretariado_is_active_in_business(clinical_ficha_records.business_id)
    AND public.secretariado_can_manage_assisted_professional(
      clinical_ficha_records.business_id,
      clinical_ficha_records.professional_id
    )
  );
