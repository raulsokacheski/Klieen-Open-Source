-- Objetivo: encerrar trial Pro (ativos e legados) e remover ofertas de conversão pós-trial.
-- Escopo: business_subscriptions, businesses, business_evolution_integrations
-- RLS: ok (migration DDL/DML administrativo)
-- GRANTs: nenhum

BEGIN;

WITH gratis_plan AS (
  SELECT id AS plan_id
  FROM public.subscription_plans
  WHERE slug = 'gratis'
  LIMIT 1
),
affected AS (
  SELECT bs.business_id
  FROM public.business_subscriptions bs
  CROSS JOIN gratis_plan gp
  WHERE bs.trial_activated_at IS NOT NULL
    AND (bs.asaas_subscription_id IS NULL OR btrim(bs.asaas_subscription_id) = '')
    AND (
      bs.notes IS NULL
      OR (
        bs.notes NOT LIKE 'asaas_paid_%'
        AND bs.notes NOT LIKE 'asaas_cancelled%'
        AND bs.notes <> 'asaas_overdue'
        AND bs.notes <> 'asaas_reactivated'
      )
    )
)
UPDATE public.business_subscriptions bs
SET
  plan_id = gp.plan_id,
  expires_at = NULL,
  trial_activated_at = NULL,
  trial_whatsapp_own_unlock_expires_at = NULL,
  trial_whatsapp_own_unlock_used_at = NULL,
  trial_survey_extension_used_at = NULL,
  trial_referral_extensions_count = 0,
  post_trial_downgrade_applied_at = now(),
  conversion_offer_expires_at = NULL,
  trial_whatsapp_messages_sent = 0,
  notes = 'trial_removed_2026',
  updated_at = now()
FROM affected a
CROSS JOIN gratis_plan gp
WHERE bs.business_id = a.business_id;

UPDATE public.businesses b
SET
  public_page_template = 'agenda',
  updated_at = now()
FROM public.business_subscriptions bs
WHERE bs.business_id = b.id
  AND bs.notes = 'trial_removed_2026';

UPDATE public.business_evolution_integrations bei
SET wa_enabled = false
FROM public.business_subscriptions bs
WHERE bs.business_id = bei.business_id
  AND bs.notes = 'trial_removed_2026';

UPDATE public.business_subscriptions
SET
  conversion_offer_expires_at = NULL,
  updated_at = now()
WHERE conversion_offer_expires_at IS NOT NULL;

COMMIT;
