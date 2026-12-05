-- Permite reenvio de documentos quando suspenso por documentos inválidos/insuficientes.

DROP POLICY IF EXISTS business_verification_documents_insert_own ON public.business_verification_documents;

CREATE POLICY business_verification_documents_insert_own ON public.business_verification_documents
  FOR INSERT TO authenticated
  WITH CHECK (
    uploaded_by_user_id = auth.uid()
    AND EXISTS (
      SELECT 1
      FROM public.businesses b
      WHERE b.id = business_verification_documents.business_id
        AND b.user_id = auth.uid()
        AND (
          b.account_status = 'pending_verification'
          OR (
            b.account_status = 'suspended'
            AND b.account_suspension_reason = 'invalid_documents'
          )
        )
    )
  );
