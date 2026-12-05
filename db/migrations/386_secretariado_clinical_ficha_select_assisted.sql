-- Objetivo: secretariado SELECT em clinical_ficha_records só de profissionais assistidos
--           (alinha RLS com clinical-read-scope / clinical-write-auth; fecha buraco da 335).
-- Escopo: clinical_ficha_records (policy SELECT do secretariado)
-- RLS: substitui "Secretariado: view clinical ficha records" (335); INSERT/UPDATE da 381/385 inalterados
-- GRANTs: nenhum
-- Nota: clinical_ficha_records não tem location_id; filtro de unidade por booking fica no app
--       (filterClinicalRowsInReadScope / scopeBookingRequestQuery). A função
--       secretariado_can_manage_assisted_professional já exige grade/atendimento nas unidades
--       liberadas ao secretariado (mesmo critério do app para "assistido").

DROP POLICY IF EXISTS "Secretariado: view clinical ficha records" ON public.clinical_ficha_records;
DROP POLICY IF EXISTS "Secretariado: read clinical ficha for assisted" ON public.clinical_ficha_records;

CREATE POLICY "Secretariado: read clinical ficha for assisted"
  ON public.clinical_ficha_records
  FOR SELECT
  TO authenticated
  USING (
    public.secretariado_can_manage_assisted_professional(business_id, professional_id)
  );