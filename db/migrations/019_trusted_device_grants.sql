-- MFA: dispositivos confiados (skip 2FA por 30 dias após TOTP no login web).

ALTER TABLE public.user_mfa_session_grants
  DROP CONSTRAINT IF EXISTS user_mfa_session_grants_method_check;

ALTER TABLE public.user_mfa_session_grants
  ADD CONSTRAINT user_mfa_session_grants_method_check
  CHECK (method IN ('backup_code', 'email_otp', 'trusted_device'));

ALTER TABLE public.user_mfa_session_grants
  ADD COLUMN IF NOT EXISTS device_label text,
  ADD COLUMN IF NOT EXISTS user_agent text;

CREATE INDEX IF NOT EXISTS user_mfa_session_grants_trusted_active_idx
  ON public.user_mfa_session_grants (user_id, created_at DESC)
  WHERE method = 'trusted_device' AND consumed_at IS NULL;
