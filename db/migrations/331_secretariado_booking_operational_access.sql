-- Objetivo: permitir que secretariado (professional_type = temp) leia e atualize
--           agendamentos operacionais nas unidades permitidas (check-in, status, etc.).
-- Escopo: booking_requests (policies RLS permissivas)
-- RLS: policies adicionadas nesta migration; restritivas existentes mantidas
-- GRANTs: nenhum

-- Helper: secretariado ativo com acesso à unidade do agendamento (mesmo negócio).
CREATE OR REPLACE FUNCTION public.secretariado_can_access_booking_row(p_business_id uuid, p_location_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.business_professionals bp
    INNER JOIN public.professional_agenda_location_access pala
      ON pala.professional_id = bp.id
    WHERE bp.linked_user_id = auth.uid()
      AND bp.business_id = p_business_id
      AND bp.professional_type = 'temp'
      AND bp.is_active = true
      AND (
        bp.temp_access_expires_at IS NULL
        OR bp.temp_access_expires_at > now()
      )
      AND (
        p_location_id IS NULL
        OR pala.location_id = p_location_id
      )
  );
$$;

COMMENT ON FUNCTION public.secretariado_can_access_booking_row(uuid, uuid) IS
  'True quando o caller é secretariado ativo do negócio com acesso à unidade do agendamento.';

-- Leitura operacional (substitui dependência da policy pública de slots).
DROP POLICY IF EXISTS "Secretariado: view bookings in allowed locations" ON public.booking_requests;
CREATE POLICY "Secretariado: view bookings in allowed locations"
  ON public.booking_requests
  FOR SELECT
  USING (
    public.secretariado_can_access_booking_row(
      booking_requests.business_id,
      booking_requests.location_id
    )
  );

-- Atualização operacional (check-in, cancelar check-in, status, etc.).
DROP POLICY IF EXISTS "Secretariado: update bookings in allowed locations" ON public.booking_requests;
CREATE POLICY "Secretariado: update bookings in allowed locations"
  ON public.booking_requests
  FOR UPDATE
  USING (
    public.secretariado_can_access_booking_row(
      booking_requests.business_id,
      booking_requests.location_id
    )
  )
  WITH CHECK (
    public.secretariado_can_access_booking_row(
      booking_requests.business_id,
      booking_requests.location_id
    )
  );
