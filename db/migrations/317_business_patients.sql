-- Objetivo: entidade canônica de paciente por negócio com CPF pesquisável e aliases phone+nome
-- Escopo: business_patients, patient_identity_aliases; FKs em booking_requests, manual_patients, patient_prontuarios
-- RLS: policies adicionadas nesta migration
-- GRANTs: SELECT/INSERT/UPDATE/DELETE para authenticated (RLS aplica escopo)

CREATE OR REPLACE FUNCTION public.normalize_cpf_digits(raw text)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE
    WHEN length(regexp_replace(coalesce(raw, ''), '\D', '', 'g')) = 11
    THEN regexp_replace(coalesce(raw, ''), '\D', '', 'g')
    ELSE NULL
  END;
$$;

CREATE OR REPLACE FUNCTION public.normalize_phone_digits(phone text)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT regexp_replace(coalesce(phone, ''), '\D', '', 'g');
$$;

-- ── business_patients ─────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.business_patients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  canonical_name text NOT NULL,
  canonical_phone text NOT NULL,
  cpf_digits text,
  person_profile_id uuid REFERENCES public.user_person_profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS business_patients_cpf_unique
  ON public.business_patients (business_id, cpf_digits)
  WHERE cpf_digits IS NOT NULL;

CREATE INDEX IF NOT EXISTS business_patients_business_idx
  ON public.business_patients (business_id);

-- ── patient_identity_aliases ──────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.patient_identity_aliases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  business_patient_id uuid NOT NULL REFERENCES public.business_patients(id) ON DELETE CASCADE,
  phone_digits text NOT NULL,
  normalized_name text NOT NULL,
  display_name text NOT NULL,
  source text NOT NULL DEFAULT 'booking'
    CHECK (source IN ('booking', 'manual', 'merged')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS patient_identity_aliases_unique
  ON public.patient_identity_aliases (
    business_id,
    phone_digits,
    normalized_name
  );

CREATE INDEX IF NOT EXISTS patient_identity_aliases_patient_idx
  ON public.patient_identity_aliases (business_patient_id);

-- ── FKs em tabelas existentes ─────────────────────────────────────────────────

ALTER TABLE public.booking_requests
  ADD COLUMN IF NOT EXISTS business_patient_id uuid
  REFERENCES public.business_patients(id) ON DELETE SET NULL;

ALTER TABLE public.manual_patients
  ADD COLUMN IF NOT EXISTS business_patient_id uuid
  REFERENCES public.business_patients(id) ON DELETE SET NULL;

ALTER TABLE public.patient_prontuarios
  ADD COLUMN IF NOT EXISTS business_patient_id uuid
  REFERENCES public.business_patients(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS booking_requests_business_patient_idx
  ON public.booking_requests (business_patient_id)
  WHERE business_patient_id IS NOT NULL;

-- ── Backfill: identidades phone+nome ──────────────────────────────────────────

WITH identities AS (
  SELECT DISTINCT
    br.business_id,
    public.normalize_phone_digits(br.patient_phone) AS phone_digits,
    public.normalize_patient_name_for_key(br.patient_name) AS normalized_name,
    trim(br.patient_name) AS display_name,
    br.patient_phone AS canonical_phone,
    'booking'::text AS source
  FROM public.booking_requests br
  WHERE trim(coalesce(br.patient_phone, '')) <> ''
    AND trim(coalesce(br.patient_name, '')) <> ''

  UNION

  SELECT DISTINCT
    mp.business_id,
    public.normalize_phone_digits(mp.patient_phone),
    public.normalize_patient_name_for_key(mp.patient_name),
    trim(mp.patient_name),
    mp.patient_phone,
    'manual'::text
  FROM public.manual_patients mp
  WHERE trim(coalesce(mp.patient_phone, '')) <> ''
    AND trim(coalesce(mp.patient_name, '')) <> ''

  UNION

  SELECT DISTINCT
    pp.business_id,
    public.normalize_phone_digits(pp.patient_phone),
    public.normalize_patient_name_for_key(pp.patient_name),
    trim(pp.patient_name),
    pp.patient_phone,
    'booking'::text
  FROM public.patient_prontuarios pp
  WHERE trim(coalesce(pp.patient_phone, '')) <> ''
    AND trim(coalesce(pp.patient_name, '')) <> ''
),
inserted_patients AS (
  INSERT INTO public.business_patients (business_id, canonical_name, canonical_phone)
  SELECT DISTINCT ON (i.business_id, i.phone_digits, i.normalized_name)
    i.business_id,
    i.display_name,
    i.canonical_phone
  FROM identities i
  WHERE i.phone_digits <> ''
    AND i.normalized_name <> ''
  ORDER BY i.business_id, i.phone_digits, i.normalized_name, i.display_name
  ON CONFLICT DO NOTHING
  RETURNING id, business_id, canonical_name, canonical_phone
),
all_patients AS (
  SELECT bp.id, bp.business_id, bp.canonical_name, bp.canonical_phone
  FROM public.business_patients bp
)
INSERT INTO public.patient_identity_aliases (
  business_id,
  business_patient_id,
  phone_digits,
  normalized_name,
  display_name,
  source
)
SELECT DISTINCT ON (i.business_id, i.phone_digits, i.normalized_name)
  i.business_id,
  bp.id,
  i.phone_digits,
  i.normalized_name,
  i.display_name,
  i.source
FROM identities i
JOIN all_patients bp
  ON bp.business_id = i.business_id
  AND public.normalize_phone_digits(bp.canonical_phone) = i.phone_digits
  AND public.normalize_patient_name_for_key(bp.canonical_name) = i.normalized_name
WHERE i.phone_digits <> ''
  AND i.normalized_name <> ''
ON CONFLICT DO NOTHING;

-- Vincular aliases existentes a pacientes canônicos (match por phone+name normalizado)
INSERT INTO public.patient_identity_aliases (
  business_id,
  business_patient_id,
  phone_digits,
  normalized_name,
  display_name,
  source
)
SELECT DISTINCT ON (i.business_id, i.phone_digits, i.normalized_name)
  i.business_id,
  (
    SELECT bp2.id
    FROM public.business_patients bp2
    WHERE bp2.business_id = i.business_id
      AND public.normalize_phone_digits(bp2.canonical_phone) = i.phone_digits
      AND public.normalize_patient_name_for_key(bp2.canonical_name) = i.normalized_name
    LIMIT 1
  ),
  i.phone_digits,
  i.normalized_name,
  i.display_name,
  i.source
FROM (
  SELECT DISTINCT
    br.business_id,
    public.normalize_phone_digits(br.patient_phone) AS phone_digits,
    public.normalize_patient_name_for_key(br.patient_name) AS normalized_name,
    trim(br.patient_name) AS display_name,
    'booking'::text AS source
  FROM public.booking_requests br
  UNION
  SELECT DISTINCT
    mp.business_id,
    public.normalize_phone_digits(mp.patient_phone),
    public.normalize_patient_name_for_key(mp.patient_name),
    trim(mp.patient_name),
    'manual'::text
  FROM public.manual_patients mp
  UNION
  SELECT DISTINCT
    pp.business_id,
    public.normalize_phone_digits(pp.patient_phone),
    public.normalize_patient_name_for_key(pp.patient_name),
    trim(pp.patient_name),
    'booking'::text
  FROM public.patient_prontuarios pp
) i
WHERE i.phone_digits <> ''
  AND i.normalized_name <> ''
  AND EXISTS (
    SELECT 1 FROM public.business_patients bp3
    WHERE bp3.business_id = i.business_id
      AND public.normalize_phone_digits(bp3.canonical_phone) = i.phone_digits
      AND public.normalize_patient_name_for_key(bp3.canonical_name) = i.normalized_name
  )
ON CONFLICT DO NOTHING;

-- Criar business_patients para aliases órfãos
INSERT INTO public.business_patients (business_id, canonical_name, canonical_phone)
SELECT DISTINCT ON (orphan.business_id, orphan.phone_digits, orphan.normalized_name)
  orphan.business_id,
  orphan.display_name,
  orphan.canonical_phone
FROM (
  SELECT DISTINCT
    br.business_id,
    public.normalize_phone_digits(br.patient_phone) AS phone_digits,
    public.normalize_patient_name_for_key(br.patient_name) AS normalized_name,
    trim(br.patient_name) AS display_name,
    br.patient_phone AS canonical_phone
  FROM public.booking_requests br
  UNION
  SELECT DISTINCT
    mp.business_id,
    public.normalize_phone_digits(mp.patient_phone),
    public.normalize_patient_name_for_key(mp.patient_name),
    trim(mp.patient_name),
    mp.patient_phone
  FROM public.manual_patients mp
  UNION
  SELECT DISTINCT
    pp.business_id,
    public.normalize_phone_digits(pp.patient_phone),
    public.normalize_patient_name_for_key(pp.patient_name),
    trim(pp.patient_name),
    pp.patient_phone
  FROM public.patient_prontuarios pp
) orphan
WHERE orphan.phone_digits <> ''
  AND orphan.normalized_name <> ''
  AND NOT EXISTS (
    SELECT 1 FROM public.patient_identity_aliases a
    WHERE a.business_id = orphan.business_id
      AND a.phone_digits = orphan.phone_digits
      AND a.normalized_name = orphan.normalized_name
  )
ON CONFLICT DO NOTHING;

INSERT INTO public.patient_identity_aliases (
  business_id, business_patient_id, phone_digits, normalized_name, display_name, source
)
SELECT DISTINCT ON (i.business_id, i.phone_digits, i.normalized_name)
  i.business_id,
  bp.id,
  i.phone_digits,
  i.normalized_name,
  i.display_name,
  i.source
FROM (
  SELECT DISTINCT
    br.business_id,
    public.normalize_phone_digits(br.patient_phone) AS phone_digits,
    public.normalize_patient_name_for_key(br.patient_name) AS normalized_name,
    trim(br.patient_name) AS display_name,
    'booking'::text AS source,
    br.patient_phone AS canonical_phone
  FROM public.booking_requests br
  UNION
  SELECT DISTINCT
    mp.business_id,
    public.normalize_phone_digits(mp.patient_phone),
    public.normalize_patient_name_for_key(mp.patient_name),
    trim(mp.patient_name),
    'manual'::text,
    mp.patient_phone
  FROM public.manual_patients mp
  UNION
  SELECT DISTINCT
    pp.business_id,
    public.normalize_phone_digits(pp.patient_phone),
    public.normalize_patient_name_for_key(pp.patient_name),
    trim(pp.patient_name),
    'booking'::text,
    pp.patient_phone
  FROM public.patient_prontuarios pp
) i
JOIN public.business_patients bp
  ON bp.business_id = i.business_id
  AND public.normalize_phone_digits(bp.canonical_phone) = i.phone_digits
  AND public.normalize_patient_name_for_key(bp.canonical_name) = i.normalized_name
WHERE i.phone_digits <> ''
  AND i.normalized_name <> ''
ON CONFLICT DO NOTHING;

-- Atualizar FKs
UPDATE public.booking_requests br
SET business_patient_id = a.business_patient_id
FROM public.patient_identity_aliases a
WHERE br.business_id = a.business_id
  AND public.normalize_phone_digits(br.patient_phone) = a.phone_digits
  AND public.normalize_patient_name_for_key(br.patient_name) = a.normalized_name
  AND br.business_patient_id IS NULL;

UPDATE public.manual_patients mp
SET business_patient_id = a.business_patient_id
FROM public.patient_identity_aliases a
WHERE mp.business_id = a.business_id
  AND public.normalize_phone_digits(mp.patient_phone) = a.phone_digits
  AND public.normalize_patient_name_for_key(mp.patient_name) = a.normalized_name
  AND mp.business_patient_id IS NULL;

UPDATE public.patient_prontuarios pp
SET business_patient_id = a.business_patient_id
FROM public.patient_identity_aliases a
WHERE pp.business_id = a.business_id
  AND public.normalize_phone_digits(pp.patient_phone) = a.phone_digits
  AND public.normalize_patient_name_for_key(pp.patient_name) = a.normalized_name
  AND pp.business_patient_id IS NULL;

-- ── RLS ───────────────────────────────────────────────────────────────────────

ALTER TABLE public.business_patients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.patient_identity_aliases ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owner: full access business_patients"
  ON public.business_patients
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.businesses b
      WHERE b.id = business_patients.business_id
        AND b.user_id = auth.uid()
    )
  );

CREATE POLICY "Linked professional: access business_patients"
  ON public.business_patients
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.business_professionals bp
      WHERE bp.business_id = business_patients.business_id
        AND bp.linked_user_id = auth.uid()
        AND (
          EXISTS (
            SELECT 1 FROM public.booking_requests br
            WHERE br.business_patient_id = business_patients.id
              AND br.professional_id = bp.id
          )
          OR EXISTS (
            SELECT 1 FROM public.manual_patients mp
            WHERE mp.business_patient_id = business_patients.id
          )
        )
    )
  );

CREATE POLICY "Owner: full access patient_identity_aliases"
  ON public.patient_identity_aliases
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.businesses b
      WHERE b.id = patient_identity_aliases.business_id
        AND b.user_id = auth.uid()
    )
  );

CREATE POLICY "Linked professional: access patient_identity_aliases"
  ON public.patient_identity_aliases
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.business_professionals bp
      WHERE bp.business_id = patient_identity_aliases.business_id
        AND bp.linked_user_id = auth.uid()
        AND (
          EXISTS (
            SELECT 1 FROM public.booking_requests br
            WHERE br.business_patient_id = patient_identity_aliases.business_patient_id
              AND br.professional_id = bp.id
          )
          OR EXISTS (
            SELECT 1 FROM public.manual_patients mp
            WHERE mp.business_patient_id = patient_identity_aliases.business_patient_id
          )
        )
    )
  );

-- ── GRANTs ────────────────────────────────────────────────────────────────────

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.business_patients TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.patient_identity_aliases TO authenticated;
GRANT ALL ON TABLE public.business_patients TO service_role;
GRANT ALL ON TABLE public.patient_identity_aliases TO service_role;
