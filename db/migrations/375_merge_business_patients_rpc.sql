-- Objetivo: unificar pacientes canônicos em uma transação atômica (histórico clínico incluso)
-- Escopo: função public.merge_business_patients
-- RLS: authZ na função (owner ou profissional vinculado ativo; secretariado bloqueado)
-- GRANTs: EXECUTE para authenticated; ver supabase-grants-security

CREATE OR REPLACE FUNCTION public.merge_business_patients(
  p_business_id uuid,
  p_source_patient_id uuid,
  p_target_patient_id uuid
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_source public.business_patients%ROWTYPE;
  v_target public.business_patients%ROWTYPE;
  v_src_pp record;
  v_tgt_pp_id uuid;
  v_mod record;
  v_existing_mod record;
  v_merged jsonb;
  v_src_val jsonb;
  v_tgt_val jsonb;
  v_key text;
BEGIN
  IF p_business_id IS NULL OR p_source_patient_id IS NULL OR p_target_patient_id IS NULL THEN
    RAISE EXCEPTION 'Pacientes inválidos.' USING ERRCODE = 'P0001';
  END IF;

  IF p_source_patient_id = p_target_patient_id THEN
    RETURN p_target_patient_id;
  END IF;

  -- Alinhado a resolvePatientCallerCtx: dono ou profissional vinculado (não secretariado).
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
        AND bp.professional_type IS DISTINCT FROM 'temp'
        AND (
          bp.temp_access_expires_at IS NULL
          OR bp.temp_access_expires_at > now()
        )
    )
  ) THEN
    RAISE EXCEPTION 'Acesso negado.' USING ERRCODE = '42501';
  END IF;

  SELECT *
  INTO v_source
  FROM public.business_patients
  WHERE id = p_source_patient_id
    AND business_id = p_business_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Paciente de origem não encontrado.' USING ERRCODE = 'P0001';
  END IF;

  SELECT *
  INTO v_target
  FROM public.business_patients
  WHERE id = p_target_patient_id
    AND business_id = p_business_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Paciente de destino não encontrado.' USING ERRCODE = 'P0001';
  END IF;

  IF v_source.cpf_digits IS NOT NULL
     AND v_target.cpf_digits IS NOT NULL
     AND v_source.cpf_digits <> v_target.cpf_digits
     AND length(v_source.cpf_digits) = 11
     AND length(v_target.cpf_digits) = 11
  THEN
    RAISE EXCEPTION 'Os cadastros têm CPFs diferentes. Não é possível unificar.'
      USING ERRCODE = 'P0001';
  END IF;

  -- Aliases da origem → destino (unique por business_id + phone + nome)
  INSERT INTO public.patient_identity_aliases (
    business_id,
    business_patient_id,
    phone_digits,
    normalized_name,
    display_name,
    source
  )
  SELECT
    a.business_id,
    p_target_patient_id,
    a.phone_digits,
    a.normalized_name,
    a.display_name,
    'merged'
  FROM public.patient_identity_aliases a
  WHERE a.business_patient_id = p_source_patient_id
  ON CONFLICT (business_id, phone_digits, normalized_name)
  DO UPDATE SET
    business_patient_id = EXCLUDED.business_patient_id,
    display_name = EXCLUDED.display_name,
    source = 'merged';

  UPDATE public.booking_requests
  SET business_patient_id = p_target_patient_id
  WHERE business_patient_id = p_source_patient_id
    AND business_id = p_business_id;

  UPDATE public.manual_patients
  SET business_patient_id = p_target_patient_id
  WHERE business_patient_id = p_source_patient_id
    AND business_id = p_business_id;

  -- Funde prontuários por schema_id (antes de qualquer delete CASCADE)
  FOR v_src_pp IN
    SELECT id, schema_id
    FROM public.patient_prontuarios
    WHERE business_patient_id = p_source_patient_id
  LOOP
    v_tgt_pp_id := NULL;
    SELECT id
    INTO v_tgt_pp_id
    FROM public.patient_prontuarios
    WHERE business_patient_id = p_target_patient_id
      AND schema_id = v_src_pp.schema_id
    LIMIT 1;

    IF v_tgt_pp_id IS NULL THEN
      UPDATE public.patient_prontuarios
      SET business_patient_id = p_target_patient_id
      WHERE id = v_src_pp.id;
      CONTINUE;
    END IF;

    UPDATE public.prontuario_note_entries
    SET prontuario_id = v_tgt_pp_id
    WHERE prontuario_id = v_src_pp.id;

    UPDATE public.prontuario_file_entries
    SET prontuario_id = v_tgt_pp_id
    WHERE prontuario_id = v_src_pp.id;

    UPDATE public.prontuario_evolucao_entries
    SET prontuario_id = v_tgt_pp_id
    WHERE prontuario_id = v_src_pp.id;

    UPDATE public.prontuario_encounter_snapshots
    SET prontuario_id = v_tgt_pp_id
    WHERE prontuario_id = v_src_pp.id;

    FOR v_mod IN
      SELECT module_id, data
      FROM public.prontuario_module_data
      WHERE prontuario_id = v_src_pp.id
    LOOP
      SELECT id, data
      INTO v_existing_mod
      FROM public.prontuario_module_data
      WHERE prontuario_id = v_tgt_pp_id
        AND module_id = v_mod.module_id
      LIMIT 1;

      IF NOT FOUND THEN
        INSERT INTO public.prontuario_module_data (prontuario_id, module_id, data)
        VALUES (v_tgt_pp_id, v_mod.module_id, coalesce(v_mod.data, '{}'::jsonb));
      ELSE
        -- Destino prevalece; origem preenche chaves vazias/nulas/objetos vazios
        v_merged := coalesce(v_mod.data, '{}'::jsonb) || coalesce(v_existing_mod.data, '{}'::jsonb);
        FOR v_key IN
          SELECT jsonb_object_keys(coalesce(v_mod.data, '{}'::jsonb))
        LOOP
          v_tgt_val := v_merged -> v_key;
          v_src_val := coalesce(v_mod.data, '{}'::jsonb) -> v_key;
          IF v_tgt_val IS NULL
             OR v_tgt_val = 'null'::jsonb
             OR v_tgt_val = '""'::jsonb
             OR v_tgt_val = '{}'::jsonb
          THEN
            IF v_src_val IS NOT NULL
               AND v_src_val <> 'null'::jsonb
               AND v_src_val <> '""'::jsonb
               AND v_src_val <> '{}'::jsonb
            THEN
              v_merged := jsonb_set(v_merged, ARRAY[v_key], v_src_val, true);
            END IF;
          END IF;
        END LOOP;

        UPDATE public.prontuario_module_data
        SET data = v_merged
        WHERE id = v_existing_mod.id;
      END IF;
    END LOOP;

    DELETE FROM public.patient_prontuarios WHERE id = v_src_pp.id;
  END LOOP;

  -- Tabelas com ON DELETE CASCADE — reapontar antes do delete da origem
  UPDATE public.clinical_ficha_records
  SET business_patient_id = p_target_patient_id
  WHERE business_patient_id = p_source_patient_id
    AND business_id = p_business_id;

  UPDATE public.clinical_documents
  SET business_patient_id = p_target_patient_id
  WHERE business_patient_id = p_source_patient_id
    AND business_id = p_business_id;

  UPDATE public.external_clinical_archives
  SET business_patient_id = p_target_patient_id
  WHERE business_patient_id = p_source_patient_id
    AND business_id = p_business_id;

  -- Apaga origem antes de copiar CPF (unique parcial business_id+cpf_digits).
  DELETE FROM public.business_patients
  WHERE id = p_source_patient_id
    AND business_id = p_business_id;

  IF v_source.cpf_digits IS NOT NULL
     AND v_target.cpf_digits IS NULL
     AND length(v_source.cpf_digits) = 11
  THEN
    UPDATE public.business_patients
    SET cpf_digits = v_source.cpf_digits,
        updated_at = now()
    WHERE id = p_target_patient_id
      AND business_id = p_business_id;
  END IF;

  IF v_source.person_profile_id IS NOT NULL AND v_target.person_profile_id IS NULL THEN
    UPDATE public.business_patients
    SET person_profile_id = v_source.person_profile_id,
        updated_at = now()
    WHERE id = p_target_patient_id
      AND business_id = p_business_id;
  END IF;

  RETURN p_target_patient_id;
END;
$$;

COMMENT ON FUNCTION public.merge_business_patients(uuid, uuid, uuid) IS
  'Unifica paciente canônico origem → destino em uma transação (aliases, bookings, prontuários, fichas, documentos, arquivos).';

REVOKE ALL ON FUNCTION public.merge_business_patients(uuid, uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.merge_business_patients(uuid, uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.merge_business_patients(uuid, uuid, uuid) TO service_role;
