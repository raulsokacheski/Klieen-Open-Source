-- Objetivo: secretariado só cria/altera/apaga fechamento de dia de profissional que ele assiste,
--           na unidade liberada; nunca o dia do negócio inteiro (professional_id nulo).
--           Alinha a RLS com addClosedDate/deleteClosedDate (src/lib/actions/schedule.ts).
-- Escopo: business_closed_dates (policies do secretariado criadas na 332)
-- RLS: policy FOR ALL da 332 substituída por leitura (mesmo critério de antes) + escrita restrita
-- GRANTs: nenhum

DROP POLICY IF EXISTS "Secretariado: manage closed dates in allowed locations" ON public.business_closed_dates;

-- Leitura igual à da 332 (independe da policy pública de leitura).
DROP POLICY IF EXISTS "Secretariado: view closed dates in allowed locations" ON public.business_closed_dates;
CREATE POLICY "Secretariado: view closed dates in allowed locations"
  ON public.business_closed_dates
  FOR SELECT
  USING (
    public.secretariado_can_access_booking_row(business_id, location_id)
  );

-- FOR ALL também vale para SELECT, mas policies permissivas somam: a leitura acima continua.
DROP POLICY IF EXISTS "Secretariado: manage assisted professional closed dates" ON public.business_closed_dates;
CREATE POLICY "Secretariado: manage assisted professional closed dates"
  ON public.business_closed_dates
  FOR ALL
  USING (
    professional_id IS NOT NULL
    AND public.secretariado_can_manage_assisted_professional(business_id, professional_id)
    AND public.secretariado_can_access_booking_row(business_id, location_id)
  )
  WITH CHECK (
    professional_id IS NOT NULL
    AND public.secretariado_can_manage_assisted_professional(business_id, professional_id)
    AND public.secretariado_can_access_booking_row(business_id, location_id)
  );
