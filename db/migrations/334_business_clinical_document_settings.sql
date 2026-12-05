-- Objetivo: configurações de documentos clínicos por negócio (emissor recibo, papel, textos declaração)
-- Escopo: business_clinical_document_settings
-- RLS: owner write; profissionais vinculados e secretariado leitura
-- GRANTs: SELECT/INSERT/UPDATE/DELETE authenticated (RLS aplica escopo)

CREATE TYPE public.clinical_receipt_issuer_mode AS ENUM ('professional', 'clinic');
CREATE TYPE public.clinical_paper_size AS ENUM ('a4', 'a5');

CREATE TABLE IF NOT EXISTS public.business_clinical_document_settings (
  business_id uuid PRIMARY KEY REFERENCES public.businesses(id) ON DELETE CASCADE,
  receipt_issuer_mode public.clinical_receipt_issuer_mode NOT NULL DEFAULT 'professional',
  default_paper_size public.clinical_paper_size NOT NULL DEFAULT 'a4',
  optometria_declaration_title text NOT NULL DEFAULT 'DECLARAÇÃO E COMPARECIMENTO',
  optometria_declaration_body text NOT NULL DEFAULT '',
  optometria_declaration_attendance text NOT NULL DEFAULT '',
  oftalmologia_declaration_title text NOT NULL DEFAULT 'DECLARAÇÃO E COMPARECIMENTO',
  oftalmologia_declaration_body text NOT NULL DEFAULT '',
  oftalmologia_declaration_attendance text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.business_clinical_document_settings IS
  'Configurações de documentos clínicos (1:1 com businesses). Textos de declaração duplicados por especialidade.';

-- Helper: secretariado ativo no negócio (sem exigir unidade específica).
CREATE OR REPLACE FUNCTION public.secretariado_is_active_in_business(p_business_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.business_professionals bp
    WHERE bp.linked_user_id = auth.uid()
      AND bp.business_id = p_business_id
      AND bp.professional_type = 'temp'
      AND bp.is_active = true
      AND (
        bp.temp_access_expires_at IS NULL
        OR bp.temp_access_expires_at > now()
      )
  );
$$;

COMMENT ON FUNCTION public.secretariado_is_active_in_business(uuid) IS
  'True quando o caller é secretariado ativo do negócio.';

ALTER TABLE public.business_clinical_document_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owner: full access clinical document settings"
  ON public.business_clinical_document_settings
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.businesses b
      WHERE b.id = business_clinical_document_settings.business_id
        AND b.user_id = auth.uid()
    )
  );

CREATE POLICY "Linked professional: read clinical document settings"
  ON public.business_clinical_document_settings
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.business_professionals bp
      WHERE bp.business_id = business_clinical_document_settings.business_id
        AND bp.linked_user_id = auth.uid()
        AND bp.is_active = true
    )
  );

CREATE POLICY "Secretariado: read clinical document settings"
  ON public.business_clinical_document_settings
  FOR SELECT
  USING (
    public.secretariado_is_active_in_business(business_clinical_document_settings.business_id)
  );

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.business_clinical_document_settings TO authenticated;
GRANT ALL ON TABLE public.business_clinical_document_settings TO service_role;
