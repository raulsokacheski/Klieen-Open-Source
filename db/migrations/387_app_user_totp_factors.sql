-- Objetivo: factors TOTP locais (enroll/verify/unenroll) sem Auth Cloud / sem SMTP.
-- Escopo: public.app_user_totp_factors, public.app_user_totp_challenges
-- RLS: usuário autenticado só vê/mexe nos próprios rows (auth.uid() = user_id)
-- GRANTs: authenticated SELECT/INSERT/UPDATE/DELETE; service_role ALL; revoke anon
-- Segredo: coluna secret_enc guarda ciphertext AES-256-GCM (app: encryptField + PROFILE_ENCRYPTION_KEY);
--          nunca plaintext no banco.

CREATE TABLE IF NOT EXISTS public.app_user_totp_factors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.app_users (id) ON DELETE CASCADE,
  friendly_name text NOT NULL DEFAULT 'App autenticador',
  factor_type text NOT NULL DEFAULT 'totp' CHECK (factor_type = 'totp'),
  status text NOT NULL DEFAULT 'unverified' CHECK (status IN ('unverified', 'verified')),
  secret_enc text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  verified_at timestamptz
);

CREATE INDEX IF NOT EXISTS app_user_totp_factors_user_id_idx
  ON public.app_user_totp_factors (user_id);

CREATE UNIQUE INDEX IF NOT EXISTS app_user_totp_factors_one_verified_per_user_idx
  ON public.app_user_totp_factors (user_id)
  WHERE status = 'verified';

CREATE TABLE IF NOT EXISTS public.app_user_totp_challenges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  factor_id uuid NOT NULL REFERENCES public.app_user_totp_factors (id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.app_users (id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '5 minutes')
);

CREATE INDEX IF NOT EXISTS app_user_totp_challenges_factor_id_idx
  ON public.app_user_totp_challenges (factor_id);

CREATE INDEX IF NOT EXISTS app_user_totp_challenges_user_id_idx
  ON public.app_user_totp_challenges (user_id);

ALTER TABLE public.app_user_totp_factors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_user_totp_challenges ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage own totp factors" ON public.app_user_totp_factors;
CREATE POLICY "Users manage own totp factors"
  ON public.app_user_totp_factors
  FOR ALL
  TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "Users manage own totp challenges" ON public.app_user_totp_challenges;
CREATE POLICY "Users manage own totp challenges"
  ON public.app_user_totp_challenges
  FOR ALL
  TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

REVOKE ALL ON TABLE public.app_user_totp_factors FROM PUBLIC;
REVOKE ALL ON TABLE public.app_user_totp_factors FROM anon;
REVOKE ALL ON TABLE public.app_user_totp_challenges FROM PUBLIC;
REVOKE ALL ON TABLE public.app_user_totp_challenges FROM anon;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.app_user_totp_factors TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.app_user_totp_challenges TO authenticated;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT ALL ON TABLE public.app_user_totp_factors TO service_role;
    GRANT ALL ON TABLE public.app_user_totp_challenges TO service_role;
  END IF;
END $$;

COMMENT ON TABLE public.app_user_totp_factors IS
  'TOTP MFA factors (local). secret_enc = AES-GCM via PROFILE_ENCRYPTION_KEY.';
COMMENT ON COLUMN public.app_user_totp_factors.secret_enc IS
  'Ciphertext AES-256-GCM (iv:ciphertext:tag base64); nunca o secret TOTP em claro.';
