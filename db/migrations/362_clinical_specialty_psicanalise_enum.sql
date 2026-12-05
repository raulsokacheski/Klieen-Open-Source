-- Objetivo: adicionar psicanalise ao enum clinical_specialty_context
-- Escopo: enum clinical_specialty_context
-- RLS: ok
-- GRANTs: nenhum

ALTER TYPE public.clinical_specialty_context ADD VALUE IF NOT EXISTS 'psicanalise';
