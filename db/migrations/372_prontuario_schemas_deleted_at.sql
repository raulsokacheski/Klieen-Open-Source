-- Objetivo: soft-delete de fichas (profissional e customizada) sem apagar histórico de pacientes
-- Escopo: prontuario_schemas.deleted_at
-- RLS: ok (coluna nova; policies existentes por business_id)
-- GRANTs: nenhum

ALTER TABLE public.prontuario_schemas
  ADD COLUMN IF NOT EXISTS deleted_at timestamptz;

COMMENT ON COLUMN public.prontuario_schemas.deleted_at IS
  'Quando preenchido, a ficha sai do catálogo; dados de pacientes/atendimentos permanecem.';

CREATE INDEX IF NOT EXISTS prontuario_schemas_business_not_deleted_idx
  ON public.prontuario_schemas (business_id)
  WHERE deleted_at IS NULL;
