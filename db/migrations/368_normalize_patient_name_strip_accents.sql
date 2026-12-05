-- Objetivo: chave de identidade de paciente sem acentos; display MAIÚSCULO sem acentos no RPC
-- Escopo: normalize_patient_name_for_key, normalize_patient_display_name, ensure_business_patient_identity;
--         recalcula patient_identity_aliases.normalized_name quando seguro (sem conflito UNIQUE)
-- RLS: ok (funções IMMUTABLE / SECURITY DEFINER existente inalterado em authZ)
-- GRANTs: nenhum novo

-- Strip de diacríticos PT/LATIN via translate (sem depender da extensão unaccent).
CREATE OR REPLACE FUNCTION public.normalize_patient_name_for_key(name text)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT lower(trim(regexp_replace(
    translate(
      coalesce(name, ''),
      'ÀÁÂÃÄÅàáâãäåÈÉÊËèéêëÌÍÎÏìíîïÒÓÔÕÖòóôõöÙÚÛÜùúûüÇçÑñÝýÿŠšŽž',
      'AAAAAAaaaaaaEEEEeeeeIIIIiiiiOOOOOoooooUUUUuuuuCcNnYyySsZz'
    ),
    '\s+', ' ', 'g'
  )));
$$;

CREATE OR REPLACE FUNCTION public.normalize_patient_display_name(name text)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT upper(public.normalize_patient_name_for_key(name));
$$;

-- RPC: persiste display já normalizado (MAIÚSCULO sem acentos)
CREATE OR REPLACE FUNCTION public.ensure_business_patient_identity(
  p_business_id uuid,
  p_patient_phone text,
  p_patient_name text,
  p_source text DEFAULT 'booking'
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_phone_digits text;
  v_normalized_name text;
  v_display_name text;
  v_canonical_phone text;
  v_patient_id uuid;
  v_source text;
BEGIN
  v_display_name := public.normalize_patient_display_name(p_patient_name);
  v_canonical_phone := trim(coalesce(p_patient_phone, ''));
  v_phone_digits := public.normalize_phone_digits(p_patient_phone);
  v_normalized_name := public.normalize_patient_name_for_key(p_patient_name);
  v_source := CASE
    WHEN p_source IN ('booking', 'manual', 'merged') THEN p_source
    ELSE 'booking'
  END;

  IF coalesce(v_phone_digits, '') = '' OR coalesce(v_normalized_name, '') = '' OR v_display_name = '' THEN
    RAISE EXCEPTION 'Telefone e nome são obrigatórios.' USING ERRCODE = 'P0001';
  END IF;

  IF NOT (
    EXISTS (
      SELECT 1
      FROM public.businesses b
      WHERE b.id = p_business_id
        AND b.user_id = auth.uid()
    )
    OR EXISTS (
      SELECT 1
      FROM public.business_professionals bp
      INNER JOIN public.booking_requests br
        ON br.business_id = bp.business_id
       AND br.professional_id = bp.id
      WHERE bp.business_id = p_business_id
        AND bp.linked_user_id = auth.uid()
        AND bp.is_active = true
        AND public.normalize_phone_digits(br.patient_phone) = v_phone_digits
        AND public.normalize_patient_name_for_key(br.patient_name) = v_normalized_name
    )
  ) THEN
    RAISE EXCEPTION 'Acesso negado.' USING ERRCODE = '42501';
  END IF;

  SELECT a.business_patient_id
  INTO v_patient_id
  FROM public.patient_identity_aliases a
  WHERE a.business_id = p_business_id
    AND a.phone_digits = v_phone_digits
    AND a.normalized_name = v_normalized_name
  LIMIT 1;

  IF v_patient_id IS NOT NULL THEN
    RETURN v_patient_id;
  END IF;

  BEGIN
    INSERT INTO public.business_patients (business_id, canonical_name, canonical_phone)
    VALUES (p_business_id, v_display_name, v_canonical_phone)
    RETURNING id INTO v_patient_id;

    INSERT INTO public.patient_identity_aliases (
      business_id,
      business_patient_id,
      phone_digits,
      normalized_name,
      display_name,
      source
    )
    VALUES (
      p_business_id,
      v_patient_id,
      v_phone_digits,
      v_normalized_name,
      v_display_name,
      v_source
    );
  EXCEPTION
    WHEN unique_violation THEN
      SELECT a.business_patient_id
      INTO v_patient_id
      FROM public.patient_identity_aliases a
      WHERE a.business_id = p_business_id
        AND a.phone_digits = v_phone_digits
        AND a.normalized_name = v_normalized_name
      LIMIT 1;

      IF v_patient_id IS NULL THEN
        RAISE;
      END IF;
  END;

  RETURN v_patient_id;
END;
$$;

REVOKE ALL ON FUNCTION public.ensure_business_patient_identity(uuid, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.ensure_business_patient_identity(uuid, text, text, text) TO authenticated;

-- Recalcula chaves de alias quando a nova forma (sem acento) não conflita com outra linha.
UPDATE public.patient_identity_aliases a
SET normalized_name = public.normalize_patient_name_for_key(a.display_name)
WHERE a.normalized_name IS DISTINCT FROM public.normalize_patient_name_for_key(a.display_name)
  AND NOT EXISTS (
    SELECT 1
    FROM public.patient_identity_aliases b
    WHERE b.business_id = a.business_id
      AND b.phone_digits = a.phone_digits
      AND b.normalized_name = public.normalize_patient_name_for_key(a.display_name)
      AND b.id <> a.id
  );
