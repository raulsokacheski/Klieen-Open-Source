-- Objetivo: documentos clínicos genéricos (receita, declaração, recibo) com HTML persistido
-- Escopo: clinical_documents; enum clinical_document_type
-- RLS: owner; profissional vinculado; secretariado operacional em declaração/recibo
-- GRANTs: SELECT/INSERT/UPDATE/DELETE authenticated (RLS aplica escopo)

CREATE TYPE public.clinical_document_type AS ENUM ('prescription', 'declaration', 'receipt');

CREATE TABLE IF NOT EXISTS public.clinical_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  business_patient_id uuid NOT NULL REFERENCES public.business_patients(id) ON DELETE CASCADE,
  professional_id uuid NOT NULL REFERENCES public.business_professionals(id) ON DELETE RESTRICT,
  booking_id uuid REFERENCES public.booking_requests(id) ON DELETE SET NULL,
  document_type public.clinical_document_type NOT NULL,
  source_ficha_id uuid REFERENCES public.clinical_ficha_records(id) ON DELETE SET NULL,
  payload_enc jsonb NOT NULL DEFAULT '{}'::jsonb,
  rendered_html_enc text,
  finalized_at timestamptz,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS clinical_documents_business_idx
  ON public.clinical_documents (business_id);

CREATE INDEX IF NOT EXISTS clinical_documents_patient_idx
  ON public.clinical_documents (business_id, business_patient_id);

CREATE INDEX IF NOT EXISTS clinical_documents_type_idx
  ON public.clinical_documents (business_id, document_type);

CREATE INDEX IF NOT EXISTS clinical_documents_source_ficha_idx
  ON public.clinical_documents (source_ficha_id)
  WHERE source_ficha_id IS NOT NULL;

ALTER TABLE public.clinical_documents ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owner: full access clinical documents"
  ON public.clinical_documents
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.businesses b
      WHERE b.id = clinical_documents.business_id
        AND b.user_id = auth.uid()
    )
  );

CREATE POLICY "Linked professional: access clinical documents"
  ON public.clinical_documents
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.business_professionals bp
      WHERE bp.business_id = clinical_documents.business_id
        AND bp.linked_user_id = auth.uid()
        AND bp.id = clinical_documents.professional_id
        AND bp.is_active = true
    )
  );

CREATE POLICY "Secretariado: manage declaration and receipt documents"
  ON public.clinical_documents
  FOR ALL
  USING (
    clinical_documents.document_type IN ('declaration', 'receipt')
    AND public.secretariado_is_active_in_business(clinical_documents.business_id)
  )
  WITH CHECK (
    clinical_documents.document_type IN ('declaration', 'receipt')
    AND public.secretariado_is_active_in_business(clinical_documents.business_id)
  );

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.clinical_documents TO authenticated;
GRANT ALL ON TABLE public.clinical_documents TO service_role;
