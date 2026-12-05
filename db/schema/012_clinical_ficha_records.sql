-- Objetivo: ficha clínica do atendimento local, uma por horário.
-- Escopo: public.clinical_ficha_records
-- RLS: sem RLS. A action só grava no consultório do usuário da sessão.
-- GRANTs: klieen_app lê e grava

CREATE TABLE IF NOT EXISTS public.clinical_ficha_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses (id) ON DELETE CASCADE,
  business_patient_id uuid NOT NULL REFERENCES public.business_patients (id) ON DELETE CASCADE,
  professional_id uuid NOT NULL REFERENCES public.business_professionals (id) ON DELETE RESTRICT,
  booking_id uuid REFERENCES public.booking_requests (id) ON DELETE SET NULL,
  specialty_context text NOT NULL DEFAULT 'optometria',
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  finalized_at timestamptz,
  created_by uuid REFERENCES public.app_users (id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT clinical_ficha_records_specialty_check
    CHECK (specialty_context = ANY (ARRAY['optometria', 'oftalmologia'])),
  CONSTRAINT clinical_ficha_records_booking_id_key UNIQUE (booking_id)
);

CREATE INDEX IF NOT EXISTS clinical_ficha_records_business_idx
  ON public.clinical_ficha_records (business_id);

CREATE INDEX IF NOT EXISTS clinical_ficha_records_patient_idx
  ON public.clinical_ficha_records (business_patient_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.clinical_ficha_records TO klieen_app;
