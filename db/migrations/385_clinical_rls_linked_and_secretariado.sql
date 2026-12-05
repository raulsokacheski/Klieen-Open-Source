-- Objetivo: RLS por profissional nas tabelas clínicas: vinculado só lê/grava o próprio profissional
--           (exclui professional_type temp), sem DELETE e sem alterar ficha travada / receita finalizada;
--           paciente e atendimento do mesmo negócio (atendimento do mesmo profissional);
--           secretariado só declaração/recibo de profissional assistido (leitura e escrita).
-- Escopo: clinical_ficha_records, clinical_documents; funções clinical_linked_owns_row, clinical_row_targets_ok
-- RLS: substitui "Linked professional: access clinical ficha/documents" e
--      "Secretariado: manage declaration and receipt documents"; owner e policies da 381 inalterados
-- GRANTs: EXECUTE das funções novas para authenticated; sem GRANT amplo em tabelas

CREATE OR REPLACE FUNCTION public.clinical_linked_owns_row(p_business_id uuid, p_professional_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.business_professionals bp
    WHERE bp.id = p_professional_id
      AND bp.business_id = p_business_id
      AND bp.linked_user_id = auth.uid()
      AND bp.is_active = true
      AND bp.professional_type IS DISTINCT FROM 'temp'
  );
$$;

CREATE OR REPLACE FUNCTION public.clinical_row_targets_ok(
  p_business_id uuid,
  p_professional_id uuid,
  p_business_patient_id uuid,
  p_booking_id uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
      SELECT 1
      FROM public.business_patients p
      WHERE p.id = p_business_patient_id
        AND p.business_id = p_business_id
    )
    AND (
      p_booking_id IS NULL
      OR EXISTS (
        SELECT 1
        FROM public.booking_requests br
        WHERE br.id = p_booking_id
          AND br.business_id = p_business_id
          AND (br.professional_id IS NULL OR br.professional_id = p_professional_id)
      )
    );
$$;

REVOKE ALL ON FUNCTION public.clinical_linked_owns_row(uuid, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.clinical_linked_owns_row(uuid, uuid) FROM anon;
REVOKE ALL ON FUNCTION public.clinical_row_targets_ok(uuid, uuid, uuid, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.clinical_row_targets_ok(uuid, uuid, uuid, uuid) FROM anon;
GRANT EXECUTE ON FUNCTION public.clinical_linked_owns_row(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.clinical_row_targets_ok(uuid, uuid, uuid, uuid) TO authenticated;

-- Ficha: vinculado (SELECT próprio; INSERT/UPDATE open; sem DELETE)
DROP POLICY IF EXISTS "Linked professional: access clinical ficha records" ON public.clinical_ficha_records;
DROP POLICY IF EXISTS "Linked professional: read own clinical ficha records" ON public.clinical_ficha_records;
DROP POLICY IF EXISTS "Linked professional: insert own clinical ficha records" ON public.clinical_ficha_records;
DROP POLICY IF EXISTS "Linked professional: update open own clinical ficha records" ON public.clinical_ficha_records;

CREATE POLICY "Linked professional: read own clinical ficha records"
  ON public.clinical_ficha_records
  FOR SELECT
  TO authenticated
  USING (public.clinical_linked_owns_row(business_id, professional_id));

CREATE POLICY "Linked professional: insert own clinical ficha records"
  ON public.clinical_ficha_records
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.clinical_linked_owns_row(business_id, professional_id)
    AND public.clinical_row_targets_ok(business_id, professional_id, business_patient_id, booking_id)
  );

CREATE POLICY "Linked professional: update open own clinical ficha records"
  ON public.clinical_ficha_records
  FOR UPDATE
  TO authenticated
  USING (
    public.clinical_linked_owns_row(business_id, professional_id)
    AND finalized_at IS NULL
  )
  WITH CHECK (
    public.clinical_linked_owns_row(business_id, professional_id)
    AND public.clinical_row_targets_ok(business_id, professional_id, business_patient_id, booking_id)
  );

-- Documentos: vinculado (receita travada imutável; declaração/recibo editáveis como no app)
DROP POLICY IF EXISTS "Linked professional: access clinical documents" ON public.clinical_documents;
DROP POLICY IF EXISTS "Linked professional: read own clinical documents" ON public.clinical_documents;
DROP POLICY IF EXISTS "Linked professional: insert own clinical documents" ON public.clinical_documents;
DROP POLICY IF EXISTS "Linked professional: update open own clinical documents" ON public.clinical_documents;

CREATE POLICY "Linked professional: read own clinical documents"
  ON public.clinical_documents
  FOR SELECT
  TO authenticated
  USING (public.clinical_linked_owns_row(business_id, professional_id));

CREATE POLICY "Linked professional: insert own clinical documents"
  ON public.clinical_documents
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.clinical_linked_owns_row(business_id, professional_id)
    AND public.clinical_row_targets_ok(business_id, professional_id, business_patient_id, booking_id)
  );

CREATE POLICY "Linked professional: update open own clinical documents"
  ON public.clinical_documents
  FOR UPDATE
  TO authenticated
  USING (
    public.clinical_linked_owns_row(business_id, professional_id)
    AND (finalized_at IS NULL OR document_type <> 'prescription')
  )
  WITH CHECK (
    public.clinical_linked_owns_row(business_id, professional_id)
    AND public.clinical_row_targets_ok(business_id, professional_id, business_patient_id, booking_id)
  );

-- Documentos: secretariado (SELECT/INSERT/UPDATE só assistido; sem DELETE; sem receita)
DROP POLICY IF EXISTS "Secretariado: manage declaration and receipt documents" ON public.clinical_documents;
DROP POLICY IF EXISTS "Secretariado: read declaration and receipt documents" ON public.clinical_documents;
DROP POLICY IF EXISTS "Secretariado: insert declaration and receipt for assisted" ON public.clinical_documents;
DROP POLICY IF EXISTS "Secretariado: update declaration and receipt for assisted" ON public.clinical_documents;

CREATE POLICY "Secretariado: read declaration and receipt documents"
  ON public.clinical_documents
  FOR SELECT
  TO authenticated
  USING (
    document_type IN ('declaration', 'receipt')
    AND public.secretariado_can_manage_assisted_professional(business_id, professional_id)
  );

CREATE POLICY "Secretariado: insert declaration and receipt for assisted"
  ON public.clinical_documents
  FOR INSERT
  TO authenticated
  WITH CHECK (
    document_type IN ('declaration', 'receipt')
    AND public.secretariado_can_manage_assisted_professional(business_id, professional_id)
    AND public.clinical_row_targets_ok(business_id, professional_id, business_patient_id, booking_id)
  );

CREATE POLICY "Secretariado: update declaration and receipt for assisted"
  ON public.clinical_documents
  FOR UPDATE
  TO authenticated
  USING (
    document_type IN ('declaration', 'receipt')
    AND public.secretariado_can_manage_assisted_professional(business_id, professional_id)
  )
  WITH CHECK (
    document_type IN ('declaration', 'receipt')
    AND public.secretariado_can_manage_assisted_professional(business_id, professional_id)
    AND public.clinical_row_targets_ok(business_id, professional_id, business_patient_id, booking_id)
  );
