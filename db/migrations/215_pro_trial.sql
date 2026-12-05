-- Pro trial (10 days): schema for onboarding trial, extensions, conversion offer, Asaas billing refs.

-- user_profiles: trial consumption + referral
ALTER TABLE public.user_profiles
  ADD COLUMN IF NOT EXISTS pro_trial_consumed_at timestamptz,
  ADD COLUMN IF NOT EXISTS referral_code text,
  ADD COLUMN IF NOT EXISTS referred_by_user_id uuid REFERENCES auth.users (id) ON DELETE SET NULL;

CREATE UNIQUE INDEX IF NOT EXISTS user_profiles_referral_code_unique
  ON public.user_profiles (referral_code)
  WHERE referral_code IS NOT NULL;

COMMENT ON COLUMN public.user_profiles.pro_trial_consumed_at IS
  'Preenchido quando a conta ativa o trial Pro no primeiro negócio; impede novo trial na conta.';

COMMENT ON COLUMN public.user_profiles.referral_code IS
  'Código curto para indicação (+15 dias Pro ao indicado ativar trial).';

-- business_subscriptions: trial metadata + Asaas
ALTER TABLE public.business_subscriptions
  ADD COLUMN IF NOT EXISTS trial_activated_at timestamptz,
  ADD COLUMN IF NOT EXISTS trial_whatsapp_own_unlock_expires_at timestamptz,
  ADD COLUMN IF NOT EXISTS trial_whatsapp_own_unlock_used_at timestamptz,
  ADD COLUMN IF NOT EXISTS trial_survey_extension_used_at timestamptz,
  ADD COLUMN IF NOT EXISTS trial_referral_extensions_count integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS post_trial_downgrade_applied_at timestamptz,
  ADD COLUMN IF NOT EXISTS conversion_offer_expires_at timestamptz,
  ADD COLUMN IF NOT EXISTS trial_whatsapp_messages_sent integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS asaas_customer_id text,
  ADD COLUMN IF NOT EXISTS asaas_subscription_id text;

COMMENT ON COLUMN public.business_subscriptions.trial_activated_at IS
  'Início do trial Pro (primeiro acesso ao painel B). NULL = nunca ativou trial neste negócio.';

COMMENT ON COLUMN public.business_subscriptions.trial_whatsapp_messages_sent IS
  'Contador de mensagens WhatsApp enviadas durante trial (cap configurável no app).';

-- Survey responses (qualificação + extensão +7d)
CREATE TABLE IF NOT EXISTS public.trial_survey_responses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses (id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  answers jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS trial_survey_responses_business_id_idx
  ON public.trial_survey_responses (business_id);

ALTER TABLE public.trial_survey_responses ENABLE ROW LEVEL SECURITY;

CREATE POLICY trial_survey_responses_select_own ON public.trial_survey_responses
  FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.businesses b
      WHERE b.id = trial_survey_responses.business_id AND b.user_id = auth.uid()
    )
  );

CREATE POLICY trial_survey_responses_insert_own ON public.trial_survey_responses
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.businesses b
      WHERE b.id = trial_survey_responses.business_id AND b.user_id = auth.uid()
    )
  );

GRANT SELECT, INSERT ON public.trial_survey_responses TO authenticated;

-- Backfill: contas com exatamente 1 negócio no Grátis permanecem elegíveis (pro_trial_consumed_at NULL).
-- Nenhuma ativação automática — trial sobe no primeiro acesso ao painel B.
