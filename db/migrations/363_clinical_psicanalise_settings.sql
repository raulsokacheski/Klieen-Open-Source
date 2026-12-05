-- Objetivo: textos de declaração psicanalítica por negócio
-- Escopo: business_clinical_document_settings
-- RLS: ok (policies existentes)
-- GRANTs: nenhum

ALTER TABLE public.business_clinical_document_settings
  ADD COLUMN IF NOT EXISTS psicanalise_declaration_title text NOT NULL DEFAULT 'DECLARAÇÃO E COMPARECIMENTO',
  ADD COLUMN IF NOT EXISTS psicanalise_declaration_body text NOT NULL DEFAULT 'Declaro, para os devidos fins, que o(a) paciente identificado(a) acima esteve em sessão de atendimento psicanalítico nesta data, recebendo acompanhamento conforme demanda clínica apresentada.',
  ADD COLUMN IF NOT EXISTS psicanalise_declaration_attendance text NOT NULL DEFAULT 'Declaro, ainda, que o(a) paciente compareceu a este consultório na data e local indicados abaixo, para fins de atendimento psicanalítico.';

COMMENT ON COLUMN public.business_clinical_document_settings.psicanalise_declaration_title IS
  'Título padrão da declaração psicanalítica.';
COMMENT ON COLUMN public.business_clinical_document_settings.psicanalise_declaration_body IS
  'Texto principal da declaração psicanalítica.';
COMMENT ON COLUMN public.business_clinical_document_settings.psicanalise_declaration_attendance IS
  'Texto de comparecimento na declaração psicanalítica.';
