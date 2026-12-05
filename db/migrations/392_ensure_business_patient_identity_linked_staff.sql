-- Objetivo: secretariado (professional_type=temp) e profissionais linkados podem
--           chamar ensure_business_patient_identity sem exigir booking no próprio id
-- Escopo: função ensure_business_patient_identity (overload com p_contact_phone_available)
-- RLS: N/A (SECURITY DEFINER; gate por dono OU staff linkado ativo no negócio)
-- GRANTs: reafirma EXECUTE para authenticated

CREATE OR REPLACE FUNCTION public.ensure_business_patient_identity(
  p_business_id uuid,
  p_patient_phone text,
  p_patient_name text,
  p_source text DEFAULT 'booking'::text,
  p_contact_phone_available boolean DEFAULT true
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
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

  -- Dono do negócio OU qualquer profissional/secretariado linkado e ativo neste business.
  -- (Antes: secretariado temp só passava se já existisse booking no próprio professional_id,
  -- o que falhava ao operar agenda de profissional assistido — log "Acesso negado.")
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
      WHERE bp.business_id = p_business_id
        AND bp.linked_user_id = auth.uid()
        AND bp.is_active = true
        AND (
          bp.temp_access_expires_at IS NULL
          OR bp.temp_access_expires_at > now()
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
$function$;

REVOKE ALL ON FUNCTION public.ensure_business_patient_identity(uuid, text, text, text, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.ensure_business_patient_identity(uuid, text, text, text, boolean) TO authenticated;

-- Overload legado (4 args) continua delegando ao de 5 args.
CREATE OR REPLACE FUNCTION public.ensure_business_patient_identity(
  p_business_id uuid,
  p_patient_phone text,
  p_patient_name text,
  p_source text DEFAULT 'booking'::text
)
RETURNS uuid
LANGUAGE sql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT public.ensure_business_patient_identity(
    p_business_id,
    p_patient_phone,
    p_patient_name,
    p_source,
    true
  );
$function$;

REVOKE ALL ON FUNCTION public.ensure_business_patient_identity(uuid, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.ensure_business_patient_identity(uuid, text, text, text) TO authenticated;
