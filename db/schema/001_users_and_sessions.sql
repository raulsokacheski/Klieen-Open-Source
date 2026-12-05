-- Objetivo: identidade e sessão no Postgres nosso. O id aceita o UUID do GoTrue na cópia futura.
-- Escopo: public.app_users, public.app_sessions
-- RLS: sem RLS. Autorização fica na action e na rota.
-- GRANTs: klieen_app lê e grava as duas tabelas. O cookie active_business_id continua fora do banco.

CREATE TABLE IF NOT EXISTS public.app_users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  password_hash text,
  email_confirmed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS app_users_email_lower_idx
  ON public.app_users (lower(email));

CREATE TABLE IF NOT EXISTS public.app_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.app_users (id) ON DELETE CASCADE,
  token_hash text NOT NULL,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS app_sessions_token_hash_idx
  ON public.app_sessions (token_hash);

CREATE INDEX IF NOT EXISTS app_sessions_user_id_idx
  ON public.app_sessions (user_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.app_users TO klieen_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.app_sessions TO klieen_app;
