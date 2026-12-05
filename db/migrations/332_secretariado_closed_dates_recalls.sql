-- Objetivo: permitir secretariado gerenciar fechamento de dias e retornos de profissionais assistidos.
-- Escopo: business_closed_dates, consultation_recalls, booking_requests (INSERT explícito)
-- RLS: policies permissivas adicionadas nesta migration
-- GRANTs: nenhum

-- Profissional assistido: tem grade em unidade liberada ao secretariado (mesmo critério do app).
CREATE OR REPLACE FUNCTION public.secretariado_can_manage_assisted_professional(
  p_business_id uuid,
  p_professional_id uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.business_professionals bp_temp
    INNER JOIN public.professional_agenda_location_access pala
      ON pala.professional_id = bp_temp.id
    WHERE bp_temp.linked_user_id = auth.uid()
      AND bp_temp.business_id = p_business_id
      AND bp_temp.professional_type = 'temp'
      AND bp_temp.is_active = true
      AND (
        bp_temp.temp_access_expires_at IS NULL
        OR bp_temp.temp_access_expires_at > now()
      )
      AND p_professional_id IS NOT NULL
      AND p_professional_id <> bp_temp.id
      AND (
        EXISTS (
          SELECT 1
          FROM public.professional_schedules ps
          WHERE ps.professional_id = p_professional_id
            AND (
              ps.location_id IS NULL
              OR ps.location_id = pala.location_id
            )
        )
        OR EXISTS (
          SELECT 1
          FROM public.booking_requests br
          WHERE br.business_id = p_business_id
            AND br.professional_id = p_professional_id
            AND br.location_id = pala.location_id
        )
      )
  );
$$;

COMMENT ON FUNCTION public.secretariado_can_manage_assisted_professional(uuid, uuid) IS
  'True quando o caller é secretariado ativo e o profissional informado é assistido (grade nas unidades permitidas).';

-- Fechamento de dias (agenda).
DROP POLICY IF EXISTS "Secretariado: manage closed dates in allowed locations" ON public.business_closed_dates;
CREATE POLICY "Secretariado: manage closed dates in allowed locations"
  ON public.business_closed_dates
  FOR ALL
  USING (
    public.secretariado_can_access_booking_row(business_id, location_id)
  )
  WITH CHECK (
    public.secretariado_can_access_booking_row(business_id, location_id)
  );

-- Retornos pós-consulta (checkout).
DROP POLICY IF EXISTS "Secretariado: manage assisted professional recalls" ON public.consultation_recalls;
CREATE POLICY "Secretariado: manage assisted professional recalls"
  ON public.consultation_recalls
  FOR ALL
  USING (
    public.secretariado_can_manage_assisted_professional(business_id, professional_id)
  )
  WITH CHECK (
    public.secretariado_can_manage_assisted_professional(business_id, professional_id)
  );

-- INSERT operacional de agendamentos (defesa em profundidade).
DROP POLICY IF EXISTS "Secretariado: insert bookings in allowed locations" ON public.booking_requests;
CREATE POLICY "Secretariado: insert bookings in allowed locations"
  ON public.booking_requests
  FOR INSERT
  WITH CHECK (
    public.secretariado_can_access_booking_row(business_id, location_id)
  );
