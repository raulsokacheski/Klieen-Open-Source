-- Objetivo: tokens de confirmação de cadastro e convite Auth (SMTP local / Hostinger)
-- Escopo: public.app_users (colunas de token); password_reset já existe via schema bootstrap
-- RLS: app_users sem RLS (auth nas actions)
-- GRANTs: nenhum (tabela já concedida a klieen_app)

ALTER TABLE public.app_users
  ADD COLUMN IF NOT EXISTS password_reset_token_hash text,
  ADD COLUMN IF NOT EXISTS password_reset_expires_at timestamptz,
  ADD COLUMN IF NOT EXISTS email_confirm_token_hash text,
  ADD COLUMN IF NOT EXISTS email_confirm_expires_at timestamptz,
  ADD COLUMN IF NOT EXISTS invite_token_hash text,
  ADD COLUMN IF NOT EXISTS invite_token_expires_at timestamptz;
