-- 2FA: app autenticador e e-mail podem estar ativos ao mesmo tempo.

ALTER TABLE public.user_mfa_settings
  ADD COLUMN IF NOT EXISTS email_mfa_enabled boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.user_mfa_settings.email_mfa_enabled IS
  'Verificação por código de e-mail no login (independente do app autenticador).';

UPDATE public.user_mfa_settings
SET email_mfa_enabled = true, updated_at = now()
WHERE mfa_method = 'email';
