-- Objetivo: created_at em user_profiles para métricas/filtros do admin (cadastros recentes).
-- Segurança: sem novos GRANTs; RLS existente em user_profiles permanece inalterada.

ALTER TABLE public.user_profiles
  ADD COLUMN IF NOT EXISTS created_at timestamptz;

-- Backfill a partir de auth.users (migration roda como superuser no Supabase).
UPDATE public.user_profiles up
SET created_at = au.created_at
FROM auth.users au
WHERE up.user_id = au.id
  AND up.created_at IS NULL;

-- Fallback para perfis sem correspondência em auth.users.
UPDATE public.user_profiles
SET created_at = COALESCE(updated_at, now())
WHERE created_at IS NULL;

ALTER TABLE public.user_profiles
  ALTER COLUMN created_at SET DEFAULT now(),
  ALTER COLUMN created_at SET NOT NULL;

CREATE INDEX IF NOT EXISTS user_profiles_created_at_desc_idx
  ON public.user_profiles (created_at DESC);

CREATE INDEX IF NOT EXISTS user_profiles_business_created_at_desc_idx
  ON public.user_profiles (is_business_account, created_at DESC)
  WHERE is_business_account = true;

-- Upserts posteriores não devem sobrescrever a data original de cadastro.
CREATE OR REPLACE FUNCTION public.preserve_user_profiles_created_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND OLD.created_at IS NOT NULL THEN
    NEW.created_at := OLD.created_at;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_user_profiles_preserve_created_at ON public.user_profiles;

CREATE TRIGGER trg_user_profiles_preserve_created_at
  BEFORE UPDATE ON public.user_profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.preserve_user_profiles_created_at();
