-- Objetivo: telefone opcional para cabeçalho de receita/documentos clínicos, separado do contato interno
-- Escopo: business_professional_private.prescription_phone
-- RLS: ok (policies existentes da tabela cobrem a coluna)
-- GRANTs: nenhum

ALTER TABLE public.business_professional_private
  ADD COLUMN IF NOT EXISTS prescription_phone text;
