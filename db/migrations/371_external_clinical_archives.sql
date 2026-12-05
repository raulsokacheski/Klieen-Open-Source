-- Objetivo: arquivo clínico só-leitura de sistemas externos (ex.: backup iClic)
-- Escopo: public.external_clinical_archives
-- RLS: owner ALL; profissional vinculado no negócio SELECT; secretariado SELECT
-- GRANTs: authenticated só SELECT (import via service_role); ver supabase-grants-security

CREATE TABLE IF NOT EXISTS public.external_clinical_archives (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  business_patient_id uuid NOT NULL REFERENCES public.business_patients(id) ON DELETE CASCADE,
  booking_id uuid REFERENCES public.booking_requests(id) ON DELETE SET NULL,
  professional_id uuid REFERENCES public.business_professionals(id) ON DELETE SET NULL,
  source text NOT NULL,
  external_id text NOT NULL,
  record_date date NOT NULL,
  start_time time without time zone,
  end_time time without time zone,
  physician_name text,
  procedure_label text,
  title text,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT external_clinical_archives_source_check
    CHECK (source = ANY (ARRAY['iclic'::text])),
  CONSTRAINT external_clinical_archives_source_ext_uidx
    UNIQUE (business_id, source, external_id)
);

CREATE INDEX IF NOT EXISTS external_clinical_archives_business_idx
  ON public.external_clinical_archives (business_id);

CREATE INDEX IF NOT EXISTS external_clinical_archives_patient_idx
  ON public.external_clinical_archives (business_patient_id, record_date DESC);

CREATE INDEX IF NOT EXISTS external_clinical_archives_booking_idx
  ON public.external_clinical_archives (booking_id)
  WHERE booking_id IS NOT NULL;

COMMENT ON TABLE public.external_clinical_archives IS
  'Prontuários históricos importados de sistemas externos (somente consulta).';

ALTER TABLE public.external_clinical_archives ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owner: full access external clinical archives"
  ON public.external_clinical_archives
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.businesses b
      WHERE b.id = external_clinical_archives.business_id
        AND b.user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.businesses b
      WHERE b.id = external_clinical_archives.business_id
        AND b.user_id = auth.uid()
    )
  );

CREATE POLICY "Linked professional: view external clinical archives"
  ON public.external_clinical_archives
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.business_professionals bp
      WHERE bp.business_id = external_clinical_archives.business_id
        AND bp.linked_user_id = auth.uid()
        AND bp.is_active = true
    )
  );

CREATE POLICY "Secretariado: view external clinical archives"
  ON public.external_clinical_archives
  FOR SELECT
  USING (
    public.secretariado_is_active_in_business(external_clinical_archives.business_id)
  );

GRANT SELECT ON TABLE public.external_clinical_archives TO authenticated;
GRANT ALL ON TABLE public.external_clinical_archives TO service_role;
