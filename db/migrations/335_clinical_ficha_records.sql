-- Objetivo: ficha clínica optometria/oftalmologia com payload e HTML criptografados
-- Escopo: clinical_ficha_records; enum clinical_specialty_context
-- RLS: owner; profissional vinculado; secretariado leitura operacional
-- GRANTs: SELECT/INSERT/UPDATE/DELETE authenticated (RLS aplica escopo)

CREATE TYPE public.clinical_specialty_context AS ENUM ('optometria', 'oftalmologia');

CREATE TABLE IF NOT EXISTS public.clinical_ficha_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  business_patient_id uuid NOT NULL REFERENCES public.business_patients(id) ON DELETE CASCADE,
  professional_id uuid NOT NULL REFERENCES public.business_professionals(id) ON DELETE RESTRICT,
  booking_id uuid REFERENCES public.booking_requests(id) ON DELETE SET NULL,
  specialty_context public.clinical_specialty_context NOT NULL,
  payload_enc jsonb NOT NULL DEFAULT '{}'::jsonb,
  rendered_html_enc text,
  finalized_at timestamptz,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS clinical_ficha_records_business_idx
  ON public.clinical_ficha_records (business_id);

CREATE INDEX IF NOT EXISTS clinical_ficha_records_patient_idx
  ON public.clinical_ficha_records (business_patient_id);

CREATE INDEX IF NOT EXISTS clinical_ficha_records_professional_idx
  ON public.clinical_ficha_records (professional_id);

CREATE INDEX IF NOT EXISTS clinical_ficha_records_booking_idx
  ON public.clinical_ficha_records (booking_id)
  WHERE booking_id IS NOT NULL;

ALTER TABLE public.clinical_ficha_records ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owner: full access clinical ficha records"
  ON public.clinical_ficha_records
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.businesses b
      WHERE b.id = clinical_ficha_records.business_id
        AND b.user_id = auth.uid()
    )
  );

CREATE POLICY "Linked professional: access clinical ficha records"
  ON public.clinical_ficha_records
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.business_professionals bp
      WHERE bp.business_id = clinical_ficha_records.business_id
        AND bp.linked_user_id = auth.uid()
        AND bp.id = clinical_ficha_records.professional_id
        AND bp.is_active = true
    )
  );

CREATE POLICY "Secretariado: view clinical ficha records"
  ON public.clinical_ficha_records
  FOR SELECT
  USING (
    public.secretariado_is_active_in_business(clinical_ficha_records.business_id)
  );

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.clinical_ficha_records TO authenticated;
GRANT ALL ON TABLE public.clinical_ficha_records TO service_role;
