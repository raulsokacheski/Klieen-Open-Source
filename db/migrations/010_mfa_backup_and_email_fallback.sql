-- MFA: códigos de backup (hash), fallback por e-mail e grants de sessão (AAL2 customizado).

CREATE TABLE IF NOT EXISTS public.user_mfa_settings (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email_fallback_enabled boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.user_mfa_backup_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  code_hash text NOT NULL,
  used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS user_mfa_backup_codes_user_unused_idx
  ON public.user_mfa_backup_codes (user_id)
  WHERE used_at IS NULL;

CREATE TABLE IF NOT EXISTS public.user_mfa_session_grants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  method text NOT NULL CHECK (method IN ('backup_code', 'email_otp')),
  expires_at timestamptz NOT NULL,
  consumed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS user_mfa_session_grants_user_active_idx
  ON public.user_mfa_session_grants (user_id, expires_at)
  WHERE consumed_at IS NULL;

CREATE TABLE IF NOT EXISTS public.user_mfa_email_otp_rate (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  send_count integer NOT NULL DEFAULT 0,
  window_started_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.user_mfa_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_mfa_backup_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_mfa_session_grants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_mfa_email_otp_rate ENABLE ROW LEVEL SECURITY;

-- Sem GRANT para authenticated/anon: acesso apenas via service role (server actions).

GRANT ALL ON TABLE public.user_mfa_settings TO service_role;
GRANT ALL ON TABLE public.user_mfa_backup_codes TO service_role;
GRANT ALL ON TABLE public.user_mfa_session_grants TO service_role;
GRANT ALL ON TABLE public.user_mfa_email_otp_rate TO service_role;
