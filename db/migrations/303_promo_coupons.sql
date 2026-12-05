-- Objetivo: cupons promocionais flexíveis (desconto %, valor fixo, meses grátis) e rastreio de resgates
-- Escopo: promo_coupons, promo_coupon_redemptions, business_subscriptions.active_coupon_redemption_id
-- RLS: policies admin-only via service role; sem grants para authenticated/anon
-- GRANTs: nenhum

CREATE TYPE public.promo_coupon_benefit_type AS ENUM (
  'percent_off',
  'fixed_amount_off',
  'free_months'
);

CREATE TYPE public.promo_coupon_redemption_status AS ENUM (
  'active',
  'completed',
  'cancelled'
);

CREATE TABLE IF NOT EXISTS public.promo_coupons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL,
  name text NOT NULL,
  description text,
  benefit_type public.promo_coupon_benefit_type NOT NULL,
  benefit_amount integer NOT NULL DEFAULT 0,
  duration_months smallint NOT NULL DEFAULT 1,
  applicable_plan_slugs text[],
  starts_at timestamptz,
  ends_at timestamptz,
  max_redemptions integer,
  redemption_count integer NOT NULL DEFAULT 0,
  max_redemptions_per_business integer NOT NULL DEFAULT 1,
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES public.admin_users (id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT promo_coupons_code_unique UNIQUE (code),
  CONSTRAINT promo_coupons_duration_months_check CHECK (duration_months >= 1 AND duration_months <= 12),
  CONSTRAINT promo_coupons_benefit_amount_check CHECK (benefit_amount >= 0),
  CONSTRAINT promo_coupons_max_redemptions_per_business_check CHECK (max_redemptions_per_business >= 1)
);

CREATE INDEX IF NOT EXISTS promo_coupons_code_idx ON public.promo_coupons (code);
CREATE INDEX IF NOT EXISTS promo_coupons_active_idx ON public.promo_coupons (is_active)
  WHERE is_active = true;

CREATE TABLE IF NOT EXISTS public.promo_coupon_redemptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  coupon_id uuid NOT NULL REFERENCES public.promo_coupons (id) ON DELETE RESTRICT,
  business_id uuid NOT NULL REFERENCES public.businesses (id) ON DELETE CASCADE,
  plan_slug text NOT NULL,
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  benefit_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  remaining_months smallint NOT NULL,
  full_monthly_value_brl numeric(10, 2) NOT NULL,
  effective_monthly_value_brl numeric(10, 2) NOT NULL,
  asaas_subscription_id text,
  status public.promo_coupon_redemption_status NOT NULL DEFAULT 'active',
  redeemed_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT promo_coupon_redemptions_remaining_months_check CHECK (remaining_months >= 0)
);

CREATE INDEX IF NOT EXISTS promo_coupon_redemptions_coupon_id_idx
  ON public.promo_coupon_redemptions (coupon_id);
CREATE INDEX IF NOT EXISTS promo_coupon_redemptions_business_id_idx
  ON public.promo_coupon_redemptions (business_id);
CREATE INDEX IF NOT EXISTS promo_coupon_redemptions_status_idx
  ON public.promo_coupon_redemptions (status)
  WHERE status = 'active';

ALTER TABLE public.business_subscriptions
  ADD COLUMN IF NOT EXISTS active_coupon_redemption_id uuid
    REFERENCES public.promo_coupon_redemptions (id) ON DELETE SET NULL;

COMMENT ON COLUMN public.business_subscriptions.active_coupon_redemption_id IS
  'Resgate de cupom ativo vinculado à assinatura Asaas em andamento.';

ALTER TABLE public.promo_coupons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.promo_coupon_redemptions ENABLE ROW LEVEL SECURITY;

-- Sem policies para authenticated/anon — acesso apenas via service role (admin client).
