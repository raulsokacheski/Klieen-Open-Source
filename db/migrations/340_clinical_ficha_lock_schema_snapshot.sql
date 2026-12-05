-- Objetivo: snapshot de nome do modelo na ficha clínica + unicidade por atendimento/schema
-- Escopo: clinical_ficha_records.schema_name; índice único booking_id + schema_id
-- RLS: ok (sem alteração de policies)
-- GRANTs: nenhum

ALTER TABLE public.clinical_ficha_records
  ADD COLUMN IF NOT EXISTS schema_name text;

COMMENT ON COLUMN public.clinical_ficha_records.schema_name IS
  'Nome do modelo (prontuario_schemas.name) no momento do save; preservado se o modelo for excluído.';

UPDATE public.clinical_ficha_records cfr
SET schema_name = ps.name
FROM public.prontuario_schemas ps
WHERE cfr.schema_id = ps.id
  AND (cfr.schema_name IS NULL OR btrim(cfr.schema_name) = '');

UPDATE public.clinical_ficha_records
SET schema_name = 'Ficha clínica'
WHERE schema_name IS NULL OR btrim(schema_name) = '';

CREATE UNIQUE INDEX IF NOT EXISTS clinical_ficha_records_booking_schema_uidx
  ON public.clinical_ficha_records (booking_id, schema_id)
  WHERE booking_id IS NOT NULL AND schema_id IS NOT NULL;
