-- Objetivo: armazenar hash + expiry do OTP de MFA por e-mail (stub local sem SMTP/signInWithOtp).
-- Escopo: public.user_mfa_email_otp_rate (colunas otp_code_hash, otp_expires_at)
-- RLS: ok (já habilitado; acesso só via service role / admin client)
-- GRANTs: nenhum (service_role já tem ALL)

ALTER TABLE public.user_mfa_email_otp_rate
  ADD COLUMN IF NOT EXISTS otp_code_hash text,
  ADD COLUMN IF NOT EXISTS otp_expires_at timestamptz;

COMMENT ON COLUMN public.user_mfa_email_otp_rate.otp_code_hash IS
  'SHA-256 do OTP de MFA por e-mail (one-shot); limpo após verify ou expiry.';
COMMENT ON COLUMN public.user_mfa_email_otp_rate.otp_expires_at IS
  'Validade do OTP pendente (tipicamente 10 minutos).';
