-- Objetivo: adendos em fichas clínicas e receitas confirmadas
-- Escopo: parent_id em clinical_ficha_records e clinical_documents
-- RLS: ok (herda policies existentes)
-- GRANTs: nenhum

ALTER TABLE public.clinical_ficha_records
  ADD COLUMN IF NOT EXISTS parent_id uuid REFERENCES public.clinical_ficha_records(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS clinical_ficha_records_parent_idx
  ON public.clinical_ficha_records (parent_id)
  WHERE parent_id IS NOT NULL;

ALTER TABLE public.clinical_documents
  ADD COLUMN IF NOT EXISTS parent_id uuid REFERENCES public.clinical_documents(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS clinical_documents_parent_idx
  ON public.clinical_documents (parent_id)
  WHERE parent_id IS NOT NULL;
