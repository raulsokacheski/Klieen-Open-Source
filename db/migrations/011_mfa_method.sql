-- Método de 2FA escolhido pelo usuário: app (TOTP) ou e-mail.

ALTER TABLE public.user_mfa_settings
  ADD COLUMN IF NOT EXISTS mfa_method text
  CHECK (mfa_method IS NULL OR mfa_method IN ('totp', 'email'));

COMMENT ON COLUMN public.user_mfa_settings.mfa_method IS
  'totp = app autenticador; email = código por e-mail no login. NULL = 2FA desativado.';

-- Contas com backup codes (2FA por app) antes da coluna existir
UPDATE public.user_mfa_settings u
SET mfa_method = 'totp', updated_at = now()
WHERE u.mfa_method IS NULL
  AND EXISTS (
    SELECT 1 FROM public.user_mfa_backup_codes b WHERE b.user_id = u.user_id
  );
