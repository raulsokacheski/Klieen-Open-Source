import { cookies } from 'next/headers'
import { notFound, redirect } from 'next/navigation'
import { createClient } from '@/lib/db-client/server'
import { getOwnedBusinessById, getUserBusiness } from '@/lib/actions/business'
import { PLAN_CATALOG, isPlanSlug, isPlanDowngrade } from '@/lib/plans/catalog'
import { getPlanMarketingContent } from '@/lib/plans/plan-marketing'
import { isPlanAvailableForCheckout } from '@/lib/billing/asaas/constants'
import type { PlanSlug } from '@/lib/plans/types'
import type { Metadata } from 'next'
import { getPendingCheckoutPreview } from '@/lib/billing/asaas/checkout-guard'
import { clearCheckoutIntent } from '@/lib/billing/asaas/checkout-guard'
import { getPlanDowngradeCheckoutPreview } from '@/lib/billing/asaas/schedule-downgrade'
import { getPlanUpgradeCheckoutPreview } from '@/lib/billing/asaas/upgrade-checkout-preview'
import { clearAsaasPendingCheckout } from '@/lib/billing/asaas/payment-expiry'
import { createAdminClient } from '@/lib/db-client/admin'
import { resolveKlieenAccountPhone } from '@/lib/billing/asaas/customer'
import {
  ACTIVE_BUSINESS_COOKIE,
  buildPreparePlanCheckoutUrl,
} from '@/lib/billing/prepare-plan-checkout'
import { CheckoutPageClient } from './CheckoutPageClient'
import { CheckoutDowngradeConfirm } from './CheckoutDowngradeConfirm'
import { CheckoutDowngradeScheduled } from './CheckoutDowngradeScheduled'
import { CheckoutDowngradeConflict } from './CheckoutDowngradeConflict'

type Props = {
  params: Promise<{ plano: string }>
  searchParams: Promise<{ businessId?: string }>
}

function formatPhoneDisplay(raw: string | null | undefined): string | null {
  const digits = (raw ?? '').replace(/\D/g, '')
  if (digits.length < 10) return null
  const local = digits.startsWith('55') && digits.length >= 12 ? digits.slice(2) : digits
  if (local.length <= 2) return local
  if (local.length <= 7) return `(${local.slice(0, 2)}) ${local.slice(2)}`
  if (local.length <= 10) return `(${local.slice(0, 2)}) ${local.slice(2, 6)}-${local.slice(6)}`
  return `(${local.slice(0, 2)}) ${local.slice(2, 7)}-${local.slice(7, 11)}`
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { plano } = await params
  if (!isPlanSlug(plano)) return { title: 'Plano não encontrado — KLIEEN' }
  const plan = PLAN_CATALOG[plano]
  return { title: `Assinar ${plan.name} — KLIEEN` }
}

function formatCepDisplay(digits: string | null | undefined): string {
  const d = (digits ?? '').replace(/\D/g, '').slice(0, 8)
  if (d.length <= 5) return d
  return `${d.slice(0, 5)}-${d.slice(5)}`
}

export default async function AssinarPlanoPage({ params, searchParams }: Props) {
  const { plano } = await params
  const { businessId: businessIdParam } = await searchParams

  if (!isPlanSlug(plano)) notFound()
  if (!isPlanAvailableForCheckout(plano)) notFound()

  const plan = PLAN_CATALOG[plano]
  const marketing = getPlanMarketingContent(plano)

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  const targetBusinessId = businessIdParam?.trim() ?? null

  if (user && targetBusinessId) {
    const owned = await getOwnedBusinessById(targetBusinessId)
    if (!owned) {
      const errorParams = new URLSearchParams({
        error: 'Sem permissão para este negócio.',
        businessId: targetBusinessId,
      })
      redirect(`/planos?${errorParams.toString()}`)
    }

    const cookieStore = await cookies()
    const activeId = cookieStore.get(ACTIVE_BUSINESS_COOKIE)?.value ?? null
    if (activeId !== targetBusinessId) {
      redirect(buildPreparePlanCheckoutUrl(plano, targetBusinessId))
    }
  }

  const loginNextPath = targetBusinessId
    ? `/assinar/${plano}?businessId=${encodeURIComponent(targetBusinessId)}`
    : `/assinar/${plano}`

  const [business, profileResult] = await Promise.all([
    user
      ? targetBusinessId
        ? getOwnedBusinessById(targetBusinessId)
        : getUserBusiness()
      : Promise.resolve(null),
    user
      ? supabase
          .from('user_profiles')
          .select('full_name, phone')
          .eq('user_id', user.id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
  ])

  const profile = profileResult.data

  const userEmail = user?.email ?? null
  const userName =
    profile?.full_name?.trim() ||
    (user?.user_metadata?.full_name as string | undefined)?.trim() ||
    null
  const accountPhone = business
    ? formatPhoneDisplay(
        resolveKlieenAccountPhone({
          businessPhone: business.phone,
          businessWhatsapp: (business as { whatsapp?: string | null }).whatsapp,
          profilePhone: profile?.phone,
        }),
      )
    : null

  const pendingCheckout =
    business && user
      ? await getPendingCheckoutPreview({ businessId: business.id, planSlug: plano })
      : null

  const [downgradePreview, upgradePreview] =
    business && user
      ? await Promise.all([
          getPlanDowngradeCheckoutPreview(business.id, plano),
          getPlanUpgradeCheckoutPreview(business.id, plano),
        ])
      : [null, null]

  const upgradeProrationDisplay =
    upgradePreview?.isUpgrade
      ? {
          amountBrl: upgradePreview.proration.amountBrl,
          fromPlanName: upgradePreview.currentPlanName,
          daysRemaining: upgradePreview.proration.daysRemaining,
          cycleEndLabel: new Date(`${upgradePreview.proration.cycleEnd}T12:00:00`).toLocaleDateString(
            'pt-BR',
            { day: '2-digit', month: 'long', year: 'numeric' },
          ),
          fullMonthlyCents: Math.round(upgradePreview.proration.toMonthlyBrl * 100),
        }
      : null

  if (downgradePreview && 'alreadyScheduled' in downgradePreview && downgradePreview.alreadyScheduled) {
    return (
      <CheckoutDowngradeScheduled
        plan={plan}
        businessId={business!.id}
        businessName={business!.name ?? null}
        currentPlanName={downgradePreview.currentPlanName}
        accessUntil={downgradePreview.accessUntil}
      />
    )
  }

  if (downgradePreview && 'conflictingScheduled' in downgradePreview && downgradePreview.conflictingScheduled) {
    return (
      <CheckoutDowngradeConflict
        plan={plan}
        businessId={business!.id}
        businessName={business!.name ?? null}
        currentPlanName={downgradePreview.currentPlanName}
        scheduledPlanName={downgradePreview.scheduledPlanName}
      />
    )
  }

  if (downgradePreview?.isDowngrade) {
    await clearAsaasPendingCheckout(business!.id)
    await clearCheckoutIntent(business!.id)
    return (
      <CheckoutDowngradeConfirm
        plan={plan}
        businessId={business!.id}
        businessName={business!.name ?? null}
        currentPlanName={downgradePreview.currentPlanName}
        accessUntil={downgradePreview.accessUntil}
      />
    )
  }

  let isDowngradeIntent = false
  if (business && user) {
    const admin = createAdminClient()
    const { data: subRow } = await admin
      .from('business_subscriptions')
      .select('plan:subscription_plans ( slug )')
      .eq('business_id', business.id)
      .maybeSingle()
    const rawPlan = subRow?.plan as { slug: string } | { slug: string }[] | null | undefined
    const planRow = Array.isArray(rawPlan) ? rawPlan[0] : rawPlan
    if (planRow?.slug && isPlanSlug(planRow.slug)) {
      isDowngradeIntent = isPlanDowngrade(planRow.slug as PlanSlug, plano)
    }
  }

  return (
    <CheckoutPageClient
      plan={plan}
      marketing={marketing}
      businessId={business?.id ?? null}
      pendingCheckout={pendingCheckout}
      userEmail={userEmail}
      userName={userName}
      accountPhone={accountPhone}
      isLoggedIn={Boolean(user)}
      businessName={business?.name ?? null}
      addressPrefill={{
        cep: formatCepDisplay(business?.zip_code),
        rua: business?.street?.trim() ?? '',
        numero: business?.number?.trim() ?? '',
        complemento: business?.complement?.trim() ?? '',
        bairro: business?.neighborhood?.trim() ?? '',
        cidade: business?.city?.trim() ?? '',
        estado: (business?.state?.trim() ?? '').toUpperCase().slice(0, 2),
      }}
      loginNextPath={loginNextPath}
      upgradeProration={upgradeProrationDisplay}
      isDowngradeIntent={isDowngradeIntent}
    />
  )
}
