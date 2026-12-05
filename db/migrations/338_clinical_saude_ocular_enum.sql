-- Objetivo: adicionar kind clinical_saude_ocular ao enum (transação separada — exigência Postgres)
-- Escopo: enum prontuario_schema_kind
-- RLS: ok
-- GRANTs: nenhum

ALTER TYPE public.prontuario_schema_kind ADD VALUE IF NOT EXISTS 'clinical_saude_ocular';
