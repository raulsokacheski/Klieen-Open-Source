-- Objetivo: restringir lembrete "perto" a 45 ou 60 minutos; migrar valores legados 15/30
-- Escopo: businesses.advance_reminder_near_minutes
-- RLS: ok
-- GRANTs: nenhum

UPDATE public.businesses
SET advance_reminder_near_minutes = 45
WHERE advance_reminder_near_minutes IN (15, 30);

ALTER TABLE public.businesses
  DROP CONSTRAINT IF EXISTS businesses_advance_reminder_near_minutes_check;

ALTER TABLE public.businesses
  ADD CONSTRAINT businesses_advance_reminder_near_minutes_check
  CHECK (advance_reminder_near_minutes IN (45, 60));

COMMENT ON COLUMN public.businesses.advance_reminder_near_minutes IS
  'Minutes before appointment for the near reminder (45 or 60).';
