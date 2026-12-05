-- Per-business subscriptions (billing unit = business, not user account).
-- New businesses always start on Grátis via trigger; existing businesses inherit owner's user_subscriptions row.

CREATE TABLE IF NOT EXISTS public.business_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL UNIQUE REFERENCES public.businesses (id) ON DELETE CASCADE,
  plan_id uuid NOT NULL REFERENCES public.subscription_plans (id),
  starts_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz,
  assigned_by uuid REFERENCES public.admin_users (id) ON DELETE SET NULL,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS business_subscriptions_plan_id_idx ON public.business_subscriptions (plan_id);
CREATE INDEX IF NOT EXISTS business_subscriptions_expires_at_idx ON public.business_subscriptions (expires_at)
  WHERE expires_at IS NOT NULL;

ALTER TABLE public.business_subscriptions ENABLE ROW LEVEL SECURITY;

-- Business owner can read subscription for owned businesses only.
CREATE POLICY business_subscriptions_select_own ON public.business_subscriptions
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.businesses b
      WHERE b.id = business_subscriptions.business_id
        AND b.user_id = auth.uid()
    )
  );

GRANT SELECT ON public.business_subscriptions TO authenticated;

-- Backfill: copy owner's user_subscriptions to each existing business (grandfathering).
INSERT INTO public.business_subscriptions (business_id, plan_id, starts_at, expires_at, assigned_by, notes)
SELECT
  b.id,
  COALESCE(us.plan_id, sp_gratis.id),
  COALESCE(us.starts_at, now()),
  us.expires_at,
  us.assigned_by,
  us.notes
FROM public.businesses b
CROSS JOIN public.subscription_plans sp_gratis
LEFT JOIN public.user_subscriptions us ON us.user_id = b.user_id
WHERE sp_gratis.slug = 'gratis'
  AND NOT EXISTS (
    SELECT 1 FROM public.business_subscriptions bs WHERE bs.business_id = b.id
  );

-- Auto Grátis for every new business (independent of owner's paid plans on other businesses).
CREATE OR REPLACE FUNCTION public.ensure_business_gratis_subscription()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  gratis_id uuid;
BEGIN
  SELECT id INTO gratis_id FROM public.subscription_plans WHERE slug = 'gratis' LIMIT 1;
  IF gratis_id IS NULL THEN
    RAISE EXCEPTION 'subscription plan gratis not found';
  END IF;

  INSERT INTO public.business_subscriptions (business_id, plan_id)
  VALUES (NEW.id, gratis_id)
  ON CONFLICT (business_id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS businesses_ensure_gratis_subscription ON public.businesses;

CREATE TRIGGER businesses_ensure_gratis_subscription
  AFTER INSERT ON public.businesses
  FOR EACH ROW
  EXECUTE FUNCTION public.ensure_business_gratis_subscription();

-- Limits are per business; remove max_owned_businesses from catalog (unlimited businesses per account).
UPDATE public.subscription_plans
SET
  limits = '{"max_professionals":1,"max_locations":1}'::jsonb,
  updated_at = now()
WHERE slug = 'gratis';

UPDATE public.subscription_plans
SET
  limits = '{"max_professionals":2,"max_locations":2}'::jsonb,
  updated_at = now()
WHERE slug = 'basico';

UPDATE public.subscription_plans
SET
  limits = '{"max_professionals":5,"max_locations":5}'::jsonb,
  updated_at = now()
WHERE slug = 'pro';

UPDATE public.subscription_plans
SET
  limits = '{"max_professionals":15,"max_locations":10}'::jsonb,
  updated_at = now()
WHERE slug = 'clinica';

UPDATE public.subscription_plans
SET
  limits = '{"max_professionals":null,"max_locations":null}'::jsonb,
  updated_at = now()
WHERE slug = 'apoiador';
