-- Objetivo: adicionar kind clinical_psicanalise ao enum prontuario_schema_kind
-- Escopo: enum prontuario_schema_kind
-- RLS: ok
-- GRANTs: nenhum

ALTER TYPE public.prontuario_schema_kind ADD VALUE IF NOT EXISTS 'clinical_psicanalise';
