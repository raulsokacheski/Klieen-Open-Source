-- Objetivo: backfill user_profiles para contas em auth.users sem perfil (ex.: OAuth com beta gate desligado).
-- Escopo: public.user_profiles, auth.users
-- RLS: ok (INSERT idempotente; policies existentes inalteradas)
-- GRANTs: nenhum

INSERT INTO public.user_profiles (user_id, full_name, is_business_account, created_at)
SELECT
  u.id,
  NULLIF(trim(u.raw_user_meta_data->>'full_name'), ''),
  COALESCE((u.raw_user_meta_data->>'is_business_account')::boolean, false),
  u.created_at
FROM auth.users u
LEFT JOIN public.user_profiles p ON p.user_id = u.id
WHERE p.user_id IS NULL;
