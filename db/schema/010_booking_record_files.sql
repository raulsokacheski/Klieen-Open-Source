-- Objetivo: arquivo da ficha, no disco do app, ligado ao horário.
-- Escopo: public.booking_record_files
-- RLS: sem RLS. A action só grava no consultório do usuário da sessão.
-- GRANTs: klieen_app lê e grava

CREATE TABLE IF NOT EXISTS public.booking_record_files (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses (id) ON DELETE CASCADE,
  booking_id uuid NOT NULL REFERENCES public.booking_requests (id) ON DELETE CASCADE,
  file_name text NOT NULL,
  storage_path text NOT NULL UNIQUE,
  mime_type text NOT NULL,
  file_size integer NOT NULL,
  uploaded_by uuid REFERENCES public.app_users (id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT booking_record_files_size_check CHECK (file_size > 0 AND file_size <= 5242880),
  CONSTRAINT booking_record_files_mime_check CHECK (
    mime_type = ANY (ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
  )
);

CREATE INDEX IF NOT EXISTS booking_record_files_booking_idx
  ON public.booking_record_files (booking_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.booking_record_files TO klieen_app;
