-- Business account status for titularity verification (CPF/CNPJ) and admin suspension.

ALTER TABLE public.businesses
  ADD COLUMN IF NOT EXISTS account_status text NOT NULL DEFAULT 'active',
  ADD COLUMN IF NOT EXISTS verification_note text,
  ADD COLUMN IF NOT EXISTS verification_submitted_at timestamptz,
  ADD COLUMN IF NOT EXISTS verification_status_changed_at timestamptz;

ALTER TABLE public.businesses
  DROP CONSTRAINT IF EXISTS businesses_account_status_check;

ALTER TABLE public.businesses
  ADD CONSTRAINT businesses_account_status_check
  CHECK (account_status IN ('active', 'pending_verification', 'suspended'));

COMMENT ON COLUMN public.businesses.account_status IS
  'active: operação normal; pending_verification: aguardando comprovação de titularidade CPF/CNPJ; suspended: acesso restrito por decisão administrativa.';

COMMENT ON COLUMN public.businesses.verification_note IS
  'Mensagem opcional do admin exibida ao titular durante verificação ou suspensão.';

COMMENT ON COLUMN public.businesses.verification_submitted_at IS
  'Data/hora do último envio de documentos de verificação pelo titular.';

CREATE INDEX IF NOT EXISTS businesses_account_status_idx
  ON public.businesses (account_status);

CREATE TABLE IF NOT EXISTS public.business_verification_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses (id) ON DELETE CASCADE,
  uploaded_by_user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  doc_kind text NOT NULL,
  file_name text NOT NULL,
  storage_path text NOT NULL,
  mime_type text,
  file_size integer,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT business_verification_documents_doc_kind_check
    CHECK (doc_kind IN ('id_document', 'company_registration', 'authorization_letter', 'other'))
);

CREATE INDEX IF NOT EXISTS business_verification_documents_business_id_idx
  ON public.business_verification_documents (business_id, created_at DESC);

COMMENT ON TABLE public.business_verification_documents IS
  'Documentos enviados para comprovar titularidade/representação do CPF/CNPJ cadastrado. Acesso restrito; retenção limitada à verificação.';

ALTER TABLE public.business_verification_documents ENABLE ROW LEVEL SECURITY;

CREATE POLICY business_verification_documents_select_own ON public.business_verification_documents
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.businesses b
      WHERE b.id = business_verification_documents.business_id
        AND b.user_id = auth.uid()
    )
  );

CREATE POLICY business_verification_documents_insert_own ON public.business_verification_documents
  FOR INSERT TO authenticated
  WITH CHECK (
    uploaded_by_user_id = auth.uid()
    AND EXISTS (
      SELECT 1
      FROM public.businesses b
      WHERE b.id = business_verification_documents.business_id
        AND b.user_id = auth.uid()
        AND b.account_status = 'pending_verification'
    )
  );

GRANT SELECT, INSERT ON public.business_verification_documents TO authenticated;
