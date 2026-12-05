-- Objetivo: unificar Optometria/Oftalmologia clínica em uma ficha "Saúde ocular"
-- Escopo: seed/migração por negócio; schema_id em clinical_ficha_records
-- RLS: ok
-- GRANTs: nenhum
-- Depende de: 338_clinical_saude_ocular_enum.sql (enum commitado antes)

DO $$
DECLARE
  default_sections jsonb := '{
    "logo": true,
    "header": true,
    "patient": true,
    "anamnesis": true,
    "visualAcuity": true,
    "dnpDp": true,
    "retinoscopy": true,
    "refraction": true,
    "ophthalmicExam": true,
    "iop": true,
    "diagnosis": true,
    "finalRx": true,
    "conduct": true,
    "footer": true
  }'::jsonb;
  default_exam_sections jsonb := '{
    "ophthalmoscopy": true,
    "biomicroscopy": true,
    "pupillaryReflexes": true,
    "ductions": true,
    "kappaHirschberg": true,
    "versions": true,
    "stereopsis": true,
    "aca": true,
    "ishihara": true,
    "coverTest": true,
    "keratometry": true,
    "pccHabitual": true
  }'::jsonb;
  biz record;
  old_schema record;
  merged_sections jsonb;
  merged_exam jsonb;
  merged_section_counts jsonb := '{}'::jsonb;
  merged_exam_counts jsonb := '{}'::jsonb;
  merged_config jsonb;
  new_schema_id uuid;
  should_activate boolean;
  sec_key text;
  sec_val jsonb;
  count_val int;
BEGIN
  FOR biz IN SELECT id FROM public.businesses LOOP
    IF EXISTS (
      SELECT 1 FROM public.prontuario_schemas ps
      WHERE ps.business_id = biz.id
        AND ps.schema_kind = 'clinical_saude_ocular'::public.prontuario_schema_kind
    ) THEN
      CONTINUE;
    END IF;

    merged_sections := default_sections;
    merged_exam := default_exam_sections;

    FOR old_schema IN
      SELECT clinical_config, is_active
      FROM public.prontuario_schemas ps
      WHERE ps.business_id = biz.id
        AND ps.schema_kind IN (
          'clinical_optometria'::public.prontuario_schema_kind,
          'clinical_oftalmologia'::public.prontuario_schema_kind
        )
    LOOP
      IF old_schema.clinical_config IS NOT NULL THEN
        FOR sec_key, sec_val IN
          SELECT * FROM jsonb_each(COALESCE(old_schema.clinical_config->'sections', '{}'::jsonb))
        LOOP
          IF (sec_val)::text = 'true' THEN
            merged_sections := jsonb_set(merged_sections, ARRAY[sec_key], 'true'::jsonb, true);
          END IF;
        END LOOP;

        FOR sec_key, sec_val IN
          SELECT * FROM jsonb_each(COALESCE(old_schema.clinical_config->'ophthalmicExamSections', '{}'::jsonb))
        LOOP
          IF (sec_val)::text = 'true' THEN
            merged_exam := jsonb_set(merged_exam, ARRAY[sec_key], 'true'::jsonb, true);
          END IF;
        END LOOP;

        FOR sec_key, sec_val IN
          SELECT * FROM jsonb_each(COALESCE(old_schema.clinical_config->'sectionCounts', '{}'::jsonb))
        LOOP
          count_val := GREATEST(
            COALESCE((merged_section_counts->>sec_key)::int, 0),
            COALESCE((sec_val)::text::int, 0)
          );
          IF count_val > 0 THEN
            merged_section_counts := jsonb_set(
              merged_section_counts,
              ARRAY[sec_key],
              to_jsonb(count_val),
              true
            );
          END IF;
        END LOOP;

        FOR sec_key, sec_val IN
          SELECT * FROM jsonb_each(COALESCE(old_schema.clinical_config->'ophthalmicExamSectionCounts', '{}'::jsonb))
        LOOP
          count_val := GREATEST(
            COALESCE((merged_exam_counts->>sec_key)::int, 0),
            COALESCE((sec_val)::text::int, 0)
          );
          IF count_val > 0 THEN
            merged_exam_counts := jsonb_set(
              merged_exam_counts,
              ARRAY[sec_key],
              to_jsonb(count_val),
              true
            );
          END IF;
        END LOOP;
      END IF;
    END LOOP;

    FOR sec_key, sec_val IN SELECT * FROM jsonb_each(merged_sections) LOOP
      IF (sec_val)::text = 'true' AND NOT (merged_section_counts ? sec_key) THEN
        merged_section_counts := jsonb_set(merged_section_counts, ARRAY[sec_key], '1'::jsonb, true);
      END IF;
    END LOOP;

    FOR sec_key, sec_val IN SELECT * FROM jsonb_each(merged_exam) LOOP
      IF (sec_val)::text = 'true' AND NOT (merged_exam_counts ? sec_key) THEN
        merged_exam_counts := jsonb_set(merged_exam_counts, ARRAY[sec_key], '1'::jsonb, true);
      END IF;
    END LOOP;

    merged_config := jsonb_build_object(
      'sections', merged_sections,
      'ophthalmicExamSections', merged_exam,
      'sectionCounts', merged_section_counts,
      'ophthalmicExamSectionCounts', merged_exam_counts
    );

    should_activate := EXISTS (
      SELECT 1 FROM public.prontuario_schemas ps
      WHERE ps.business_id = biz.id
        AND ps.schema_kind IN (
          'clinical_optometria'::public.prontuario_schema_kind,
          'clinical_oftalmologia'::public.prontuario_schema_kind
        )
        AND ps.is_active = true
    ) OR EXISTS (
      SELECT 1 FROM public.clinical_ficha_records cfr
      WHERE cfr.business_id = biz.id
    );

    INSERT INTO public.prontuario_schemas (
      business_id,
      name,
      description,
      color,
      is_active,
      sort_order,
      schema_kind,
      clinical_config
    ) VALUES (
      biz.id,
      'Saúde ocular',
      'Ficha clínica unificada — acuidade visual, refração e exame oftalmológico.',
      '#006B7D',
      should_activate,
      900,
      'clinical_saude_ocular'::public.prontuario_schema_kind,
      merged_config
    )
    RETURNING id INTO new_schema_id;

    UPDATE public.clinical_ficha_records cfr
    SET schema_id = new_schema_id
    WHERE cfr.business_id = biz.id
      AND (
        cfr.schema_id IS NULL
        OR cfr.schema_id IN (
          SELECT ps.id FROM public.prontuario_schemas ps
          WHERE ps.business_id = biz.id
            AND ps.schema_kind IN (
              'clinical_optometria'::public.prontuario_schema_kind,
              'clinical_oftalmologia'::public.prontuario_schema_kind
            )
        )
      );

    UPDATE public.prontuario_schemas ps
    SET is_active = false,
        updated_at = now()
    WHERE ps.business_id = biz.id
      AND ps.schema_kind IN (
        'clinical_optometria'::public.prontuario_schema_kind,
        'clinical_oftalmologia'::public.prontuario_schema_kind
      );
  END LOOP;
END $$;
