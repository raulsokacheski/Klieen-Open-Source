-- Objetivo: códigos beta de uso único para controlar cadastros na fase beta
-- Escopo: beta_access_codes, função redeem_beta_access_code, seed platform_settings
-- RLS: ativa, sem policies para authenticated/anon — acesso via service_role
-- GRANTs: apenas service_role

CREATE TABLE IF NOT EXISTS public.beta_access_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL,
  plan_slug text NOT NULL,
  plan_expires_at timestamptz,
  code_expires_at timestamptz,
  admin_notes text,
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES public.admin_users (id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  redeemed_at timestamptz,
  redeemed_by_user_id uuid REFERENCES auth.users (id) ON DELETE SET NULL,
  redeemed_business_id uuid REFERENCES public.businesses (id) ON DELETE SET NULL,
  CONSTRAINT beta_access_codes_code_unique UNIQUE (code),
  CONSTRAINT beta_access_codes_plan_slug_check CHECK (
    plan_slug IN ('gratis', 'basico', 'pro', 'clinica', 'apoiador', 'enterprise')
  )
);

CREATE INDEX IF NOT EXISTS beta_access_codes_code_idx ON public.beta_access_codes (code);
CREATE INDEX IF NOT EXISTS beta_access_codes_redeemed_by_user_id_idx
  ON public.beta_access_codes (redeemed_by_user_id)
  WHERE redeemed_by_user_id IS NOT NULL;

ALTER TABLE public.beta_access_codes ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE ON TABLE public.beta_access_codes TO service_role;

CREATE OR REPLACE FUNCTION public.redeem_beta_access_code(p_code text, p_user_id uuid)
RETURNS TABLE (
  id uuid,
  plan_slug text,
  plan_expires_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.beta_access_codes%ROWTYPE;
  v_normalized text;
BEGIN
  v_normalized := upper(trim(regexp_replace(coalesce(p_code, ''), '\s+', '', 'g')));

  IF v_normalized = '' THEN
    RAISE EXCEPTION 'invalid_code';
  END IF;

  SELECT * INTO v_row
  FROM public.beta_access_codes
  WHERE code = v_normalized
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'invalid_code';
  END IF;

  IF NOT v_row.is_active THEN
    RAISE EXCEPTION 'inactive_code';
  END IF;

  IF v_row.redeemed_at IS NOT NULL THEN
    RAISE EXCEPTION 'already_redeemed';
  END IF;

  IF v_row.code_expires_at IS NOT NULL AND v_row.code_expires_at < now() THEN
    RAISE EXCEPTION 'expired_code';
  END IF;

  UPDATE public.beta_access_codes
  SET
    redeemed_at = now(),
    redeemed_by_user_id = p_user_id,
    updated_at = now()
  WHERE public.beta_access_codes.id = v_row.id;

  RETURN QUERY
  SELECT v_row.id, v_row.plan_slug, v_row.plan_expires_at;
END;
$$;

REVOKE ALL ON FUNCTION public.redeem_beta_access_code(text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.redeem_beta_access_code(text, uuid) TO service_role;

INSERT INTO public.platform_settings (key, value)
VALUES ('beta_signup_gate_enabled', 'false'::jsonb)
ON CONFLICT (key) DO NOTHING;
