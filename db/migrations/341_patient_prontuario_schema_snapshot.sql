-- Objetivo: preservar histórico modular ao excluir modelo de ficha
-- Escopo: patient_prontuarios.schema_name; FK schema_id ON DELETE SET NULL
-- RLS: ok
-- GRANTs: nenhum

ALTER TABLE public.patient_prontuarios
  ADD COLUMN IF NOT EXISTS schema_name text;

COMMENT ON COLUMN public.patient_prontuarios.schema_name IS
  'Nome do modelo no momento do vínculo; preservado se o schema for excluído.';

UPDATE public.patient_prontuarios pp
SET schema_name = ps.name
FROM public.prontuario_schemas ps
WHERE pp.schema_id = ps.id
  AND (pp.schema_name IS NULL OR btrim(pp.schema_name) = '');

ALTER TABLE public.patient_prontuarios
  DROP CONSTRAINT IF EXISTS patient_prontuarios_schema_id_fkey;

ALTER TABLE public.patient_prontuarios
  ADD CONSTRAINT patient_prontuarios_schema_id_fkey
  FOREIGN KEY (schema_id) REFERENCES public.prontuario_schemas(id) ON DELETE SET NULL;
