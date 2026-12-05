-- Objetivo: late_tolerance_minutes = 0 significa "Nunca" — não marcar atraso automaticamente (só manual na agenda)
-- Escopo: public.mark_late_schedules, businesses.late_tolerance_minutes
-- RLS: ok
-- GRANTs: nenhum

CREATE OR REPLACE FUNCTION public.mark_late_schedules()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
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
END;
$$;

COMMENT ON COLUMN public.businesses.late_tolerance_minutes IS
  'Minutes after appointment time before auto-marking as late (Não Compareceu). 0 = never auto-mark (manual only). Requires mark-late-schedules cron.';
