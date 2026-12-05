-- Objetivo: integrar fichas clínicas optometria/oftalmologia ao prontuario_schemas
-- Escopo: prontuario_schemas.schema_kind, clinical_config; clinical_ficha_records.schema_id
-- RLS: ok (sem novas policies)
-- GRANTs: nenhum

CREATE TYPE public.prontuario_schema_kind AS ENUM (
  'modular',
  'clinical_optometria',
  'clinical_oftalmologia'
);

ALTER TABLE public.prontuario_schemas
  ADD COLUMN IF NOT EXISTS schema_kind public.prontuario_schema_kind NOT NULL DEFAULT 'modular';

ALTER TABLE public.prontuario_schemas
  ADD COLUMN IF NOT EXISTS clinical_config jsonb;

-- Defaults: todas as seções habilitadas (espelha defaultClinicalRecordSections + defaultOphthalmicExamSections)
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
  default_clinical_config jsonb;
BEGIN
  default_clinical_config := jsonb_build_object(
    'sections', default_sections,
    'ophthalmicExamSections', default_exam_sections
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
  )
  SELECT
    b.id,
    v.name,
    v.description,
    v.color,
    CASE
      WHEN EXISTS (
        SELECT 1 FROM public.clinical_ficha_records cfr
        WHERE cfr.business_id = b.id
      ) THEN true
      ELSE false
    END,
    v.sort_order,
    v.schema_kind,
    default_clinical_config
  FROM public.businesses b
  CROSS JOIN (
    VALUES
      (
        'Optometria clínica'::text,
        'Ficha estruturada de optometria — acuidade visual, refração e exame oftalmológico.'::text,
        '#0077A8'::text,
        900::integer,
        'clinical_optometria'::public.prontuario_schema_kind
      ),
      (
        'Oftalmologia clínica'::text,
        'Ficha estruturada de oftalmologia — acuidade visual, refração e exame oftalmológico.'::text,
        '#005061'::text,
        901::integer,
        'clinical_oftalmologia'::public.prontuario_schema_kind
      )
  ) AS v(name, description, color, sort_order, schema_kind)
  WHERE NOT EXISTS (
    SELECT 1
    FROM public.prontuario_schemas ps
    WHERE ps.business_id = b.id
      AND ps.schema_kind = v.schema_kind
  );
END $$;

ALTER TABLE public.clinical_ficha_records
  ADD COLUMN IF NOT EXISTS schema_id uuid REFERENCES public.prontuario_schemas(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS clinical_ficha_records_schema_idx
  ON public.clinical_ficha_records (schema_id)
  WHERE schema_id IS NOT NULL;

-- Backfill schema_id a partir de specialty_context
UPDATE public.clinical_ficha_records cfr
SET schema_id = ps.id
FROM public.prontuario_schemas ps
WHERE ps.business_id = cfr.business_id
  AND ps.schema_kind = (
    CASE cfr.specialty_context
      WHEN 'optometria' THEN 'clinical_optometria'::public.prontuario_schema_kind
      WHEN 'oftalmologia' THEN 'clinical_oftalmologia'::public.prontuario_schema_kind
    END
  )
  AND cfr.schema_id IS NULL;
