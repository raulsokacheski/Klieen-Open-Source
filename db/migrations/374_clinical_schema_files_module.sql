-- Objetivo: módulo Arquivos padrão em fichas clínicas de profissionais (upload sem ficha customizada)
-- Escopo: prontuario_schema_modules (insert de module_type = files nas clinical_*)
-- RLS: ok — mesmas policies de schema modules; app usa o módulo no atendimento
-- GRANTs: nenhum

INSERT INTO public.prontuario_schema_modules (schema_id, module_type, title, sort_order, config)
SELECT
  ps.id,
  'files'::public.prontuario_module_type,
  'Arquivos',
  900,
  '{}'::jsonb
FROM public.prontuario_schemas ps
WHERE ps.schema_kind IN (
    'clinical_saude_ocular',
    'clinical_psicanalise',
    'clinical_optometria',
    'clinical_oftalmologia'
  )
  AND ps.deleted_at IS NULL
  AND NOT EXISTS (
    SELECT 1
    FROM public.prontuario_schema_modules m
    WHERE m.schema_id = ps.id
      AND m.module_type = 'files'
  );
