-- Objetivo: duração de serviço em passos de 5 minutos (5, 15, 20, 25, 30...).
-- Escopo: public.business_services.duration_min
-- RLS: ok (sem policy nova)
-- GRANTs: nenhum

ALTER TABLE public.business_services
  DROP CONSTRAINT IF EXISTS business_services_duration_min_check;

ALTER TABLE public.business_services
  ADD CONSTRAINT business_services_duration_min_check
  CHECK (duration_min IS NULL OR (duration_min >= 5 AND duration_min % 5 = 0));
