-- Objetivo: texto da ficha ligado ao horário local.
-- Escopo: public.booking_attendance_notes
-- RLS: sem RLS. A action só grava no consultório do usuário da sessão.
-- GRANTs: klieen_app lê e grava

CREATE TABLE IF NOT EXISTS public.booking_attendance_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses (id) ON DELETE CASCADE,
  booking_id uuid NOT NULL REFERENCES public.booking_requests (id) ON DELETE CASCADE,
  content text NOT NULL,
  created_by uuid REFERENCES public.app_users (id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT booking_attendance_notes_content_check CHECK (char_length(content) BETWEEN 1 AND 4000),
  CONSTRAINT booking_attendance_notes_booking_id_key UNIQUE (booking_id)
);

CREATE INDEX IF NOT EXISTS booking_attendance_notes_business_id_idx
  ON public.booking_attendance_notes (business_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.booking_attendance_notes TO klieen_app;
