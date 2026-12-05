-- Objetivo: permitir paciente sem telefone nos fluxos internos; alias sintético nop:{id}
-- Escopo: booking_requests.contact_phone_available, business_patients.contact_phone_available,
--         ensure_business_patient_identity (param p_contact_phone_available)
-- RLS: ok (colunas boolean; RPC SECURITY DEFINER existente)
-- GRANTs: nenhum novo

ALTER TABLE public.booking_requests
  ADD COLUMN IF NOT EXISTS contact_phone_available boolean NOT NULL DEFAULT true;

ALTER TABLE public.business_patients
  ADD COLUMN IF NOT EXISTS contact_phone_available boolean NOT NULL DEFAULT true;

COMMENT ON COLUMN public.booking_requests.contact_phone_available IS
  'false = paciente sem telefone (fluxo interno); WhatsApp ao paciente é ignorado.';

COMMENT ON COLUMN public.business_patients.contact_phone_available IS
  'false = cadastro sem telefone de contato; identidade via alias nop:{business_patient_id}.';

CREATE OR REPLACE FUNCTION public.ensure_business_patient_identity(
  p_business_id uuid,
  p_patient_phone text,
  p_patient_name text,
  p_source text DEFAULT 'booking',
  p_contact_phone_available boolean DEFAULT true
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
  v_contact_available boolean;
BEGIN
  v_display_name := public.normalize_patient_display_name(p_patient_name);
  v_canonical_phone := trim(coalesce(p_patient_phone, ''));
  v_phone_digits := public.normalize_phone_digits(p_patient_phone);
  v_normalized_name := public.normalize_patient_name_for_key(p_patient_name);
  v_contact_available := coalesce(p_contact_phone_available, true);
  v_source := CASE
    WHEN p_source IN ('booking', 'manual', 'merged') THEN p_source
    ELSE 'booking'
  END;

  IF coalesce(v_normalized_name, '') = '' OR v_display_name = '' THEN
    RAISE EXCEPTION 'Nome do paciente é obrigatório.' USING ERRCODE = 'P0001';
  END IF;

  IF v_contact_available THEN
    IF coalesce(v_phone_digits, '') = '' THEN
      RAISE EXCEPTION 'Telefone e nome são obrigatórios.' USING ERRCODE = 'P0001';
    END IF;
  ELSE
    v_canonical_phone := '';
    v_phone_digits := NULL;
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
        AND (
          (
            v_contact_available
            AND public.normalize_phone_digits(br.patient_phone) = v_phone_digits
            AND public.normalize_patient_name_for_key(br.patient_name) = v_normalized_name
          )
          OR (
            NOT v_contact_available
            AND br.contact_phone_available = false
            AND public.normalize_patient_name_for_key(br.patient_name) = v_normalized_name
          )
        )
    )
  ) THEN
    RAISE EXCEPTION 'Acesso negado.' USING ERRCODE = '42501';
  END IF;

  IF v_contact_available THEN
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
      INSERT INTO public.business_patients (
        business_id,
        canonical_name,
        canonical_phone,
        contact_phone_available
      )
      VALUES (p_business_id, v_display_name, v_canonical_phone, true)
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
  END IF;

  -- Sem telefone: cria paciente canônico + alias nop:{id} (sem deduplicar só por nome)
  INSERT INTO public.business_patients (
    business_id,
    canonical_name,
    canonical_phone,
    contact_phone_available
  )
  VALUES (p_business_id, v_display_name, '', false)
  RETURNING id INTO v_patient_id;

  v_phone_digits := 'nop:' || v_patient_id::text;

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

  RETURN v_patient_id;
END;
$$;

REVOKE ALL ON FUNCTION public.ensure_business_patient_identity(uuid, text, text, text, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.ensure_business_patient_identity(uuid, text, text, text, boolean) TO authenticated;

-- Compat: overload de 4 args delega ao novo (telefone obrigatório)
CREATE OR REPLACE FUNCTION public.ensure_business_patient_identity(
  p_business_id uuid,
  p_patient_phone text,
  p_patient_name text,
  p_source text DEFAULT 'booking'
)
RETURNS uuid
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.ensure_business_patient_identity(
    p_business_id,
    p_patient_phone,
    p_patient_name,
    p_source,
    true
  );
$$;

REVOKE ALL ON FUNCTION public.ensure_business_patient_identity(uuid, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.ensure_business_patient_identity(uuid, text, text, text) TO authenticated;
