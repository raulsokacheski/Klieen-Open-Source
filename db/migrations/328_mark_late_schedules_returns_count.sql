-- Objetivo: mark_late_schedules retorna quantidade de agendamentos marcados como late
-- Escopo: public.mark_late_schedules
-- RLS: ok
-- GRANTs: service_role + authenticated; anon revogado (igual 002)

DROP FUNCTION IF EXISTS public.mark_late_schedules();

CREATE OR REPLACE FUNCTION public.mark_late_schedules()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_updated integer;
BEGIN
  UPDATE public.booking_requests br
  SET status = 'late'
  FROM public.businesses b
  WHERE b.id = br.business_id
    AND br.status = 'scheduled'
    AND br.preferred_date IS NOT NULL
    AND br.preferred_time IS NOT NULL
    AND COALESCE(b.late_tolerance_minutes, 0) > 0
    AND (
      (br.preferred_date + br.preferred_time)::timestamptz
      + (b.late_tolerance_minutes * interval '1 minute')
    ) < NOW();

  GET DIAGNOSTICS v_updated = ROW_COUNT;
  RETURN v_updated;
END;
$$;

COMMENT ON FUNCTION public.mark_late_schedules IS
  'Marks overdue scheduled bookings as late; skips businesses with late_tolerance_minutes = 0. Returns rows updated.';

REVOKE EXECUTE ON FUNCTION public.mark_late_schedules() FROM anon;
GRANT EXECUTE ON FUNCTION public.mark_late_schedules() TO service_role;
GRANT EXECUTE ON FUNCTION public.mark_late_schedules() TO authenticated;
