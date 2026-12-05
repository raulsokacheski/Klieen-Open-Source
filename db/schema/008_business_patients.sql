-- Objetivo: paciente do consultório, ligado ao horário pelo telefone e pelo nome.
-- Escopo: public.business_patients, public.patient_identity_aliases, public.booking_requests.business_patient_id
-- RLS: sem RLS. A action só grava no consultório do usuário da sessão.
-- GRANTs: klieen_app lê e grava

CREATE TABLE IF NOT EXISTS public.business_patients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses (id) ON DELETE CASCADE,
  canonical_name text NOT NULL,
  canonical_phone text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS business_patients_business_id_idx
  ON public.business_patients (business_id);

CREATE TABLE IF NOT EXISTS public.patient_identity_aliases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses (id) ON DELETE CASCADE,
  business_patient_id uuid NOT NULL REFERENCES public.business_patients (id) ON DELETE CASCADE,
  phone_digits text NOT NULL,
  normalized_name text NOT NULL,
  display_name text NOT NULL,
  source text NOT NULL DEFAULT 'booking',
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT patient_identity_aliases_source_check CHECK (source = ANY (ARRAY['booking', 'manual', 'merged'])),
  CONSTRAINT patient_identity_aliases_identity_key UNIQUE (business_id, phone_digits, normalized_name)
);

CREATE INDEX IF NOT EXISTS patient_identity_aliases_patient_idx
  ON public.patient_identity_aliases (business_patient_id);

ALTER TABLE public.booking_requests
  ADD COLUMN IF NOT EXISTS business_patient_id uuid REFERENCES public.business_patients (id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS booking_requests_business_patient_idx
  ON public.booking_requests (business_patient_id)
  WHERE business_patient_id IS NOT NULL;

INSERT INTO public.business_patients (business_id, canonical_name, canonical_phone)
SELECT src.business_id, src.canonical_name, src.canonical_phone
  FROM (
    SELECT DISTINCT ON (business_id, phone_digits, normalized_name)
           business_id,
           upper(btrim(regexp_replace(patient_name, '\s+', ' ', 'g'))) AS canonical_name,
           patient_phone AS canonical_phone,
           patient_phone AS phone_digits,
           lower(btrim(regexp_replace(patient_name, '\s+', ' ', 'g'))) AS normalized_name
      FROM public.booking_requests
     WHERE status <> 'cancelled'
       AND btrim(patient_name) <> ''
       AND btrim(patient_phone) <> ''
     ORDER BY business_id, phone_digits, normalized_name, created_at
  ) src
 WHERE NOT EXISTS (
   SELECT 1
     FROM public.patient_identity_aliases a
    WHERE a.business_id = src.business_id
      AND a.phone_digits = src.phone_digits
      AND a.normalized_name = src.normalized_name
 );

INSERT INTO public.patient_identity_aliases (
  business_id, business_patient_id, phone_digits, normalized_name, display_name, source
)
SELECT bp.business_id,
       bp.id,
       bp.canonical_phone,
       lower(bp.canonical_name),
       bp.canonical_name,
       'booking'
  FROM public.business_patients bp
 WHERE NOT EXISTS (
   SELECT 1
     FROM public.patient_identity_aliases a
    WHERE a.business_patient_id = bp.id
 );

UPDATE public.booking_requests br
   SET business_patient_id = a.business_patient_id
  FROM public.patient_identity_aliases a
 WHERE br.business_patient_id IS NULL
   AND a.business_id = br.business_id
   AND a.phone_digits = br.patient_phone
   AND a.normalized_name = lower(btrim(regexp_replace(br.patient_name, '\s+', ' ', 'g')));

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.business_patients TO klieen_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.patient_identity_aliases TO klieen_app;
