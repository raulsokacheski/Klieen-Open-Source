-- Objetivo: nome, telefone e tipo de conta no usuário local.
-- Escopo: public.app_users
-- RLS: sem RLS
-- GRANTs: a tabela já está concedida ao klieen_app

ALTER TABLE public.app_users
  ADD COLUMN IF NOT EXISTS full_name text,
  ADD COLUMN IF NOT EXISTS phone text,
  ADD COLUMN IF NOT EXISTS is_business_account boolean NOT NULL DEFAULT false;
