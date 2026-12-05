-- Objetivo: agendamento local do consultório, com início e fim de atendimento.
-- Escopo: public.booking_requests
-- RLS: sem RLS. A action só grava no consultório do usuário da sessão.
-- GRANTs: klieen_app lê e grava

CREATE TABLE IF NOT EXISTS public.booking_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses (id) ON DELETE CASCADE,
  patient_name text NOT NULL,
  patient_phone text NOT NULL,
  preferred_date date,
  preferred_time time without time zone,
  status text NOT NULL DEFAULT 'scheduled',
  service_id uuid REFERENCES public.business_services (id) ON DELETE SET NULL,
  service_name text,
  service_duration_min integer,
  professional_id uuid REFERENCES public.business_professionals (id) ON DELETE SET NULL,
  professional_name text,
  session_started_at timestamptz,
  session_ended_at timestamptz,
  user_id uuid REFERENCES public.app_users (id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT booking_requests_status_check CHECK (
    status = ANY (ARRAY['pending', 'contacted', 'scheduled', 'cancelled', 'done', 'late'])
  )
);

CREATE INDEX IF NOT EXISTS booking_requests_business_date_idx
  ON public.booking_requests (business_id, preferred_date);

CREATE UNIQUE INDEX IF NOT EXISTS booking_requests_one_open_session_idx
  ON public.booking_requests (business_id)
  WHERE session_started_at IS NOT NULL AND session_ended_at IS NULL AND status <> 'done';

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.booking_requests TO klieen_app;
