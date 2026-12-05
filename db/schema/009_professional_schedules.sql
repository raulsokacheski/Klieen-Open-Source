-- Objetivo: grade semanal do profissional no Postgres local.
-- Escopo: public.professional_schedules
-- RLS: sem RLS. A action só grava profissionais do consultório da sessão.
-- GRANTs: klieen_app lê e grava

CREATE TABLE IF NOT EXISTS public.professional_schedules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  professional_id uuid NOT NULL REFERENCES public.business_professionals (id) ON DELETE CASCADE,
  day_of_week integer NOT NULL,
  start_time time without time zone NOT NULL,
  end_time time without time zone NOT NULL,
  segment_index integer NOT NULL DEFAULT 0,
  CONSTRAINT professional_schedules_day_of_week_check CHECK (day_of_week >= 0 AND day_of_week <= 6),
  CONSTRAINT professional_schedules_time_check CHECK (start_time < end_time),
  CONSTRAINT professional_schedules_segment_key UNIQUE (professional_id, day_of_week, segment_index)
);

CREATE INDEX IF NOT EXISTS professional_schedules_professional_idx
  ON public.professional_schedules (professional_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.professional_schedules TO klieen_app;
