import { createClient } from '@/lib/db-client/server'
import { getAccountBusinessContext } from '@/lib/actions/account-context'
import { getAdminUser, shouldShowAdminPanelNavLink } from '@/lib/admin-auth'
import {
  buildPlanExpirationNotice,
  getCurrentBusinessSubscription,
} from '@/lib/plans/resolve-user-plan'
import { PlansMarketingShell } from '@/components/marketing/PlansMarketingShell'
import { PlansPageContent } from '@/components/plans/PlansPageContent'
import type { PlanSlug } from '@/lib/plans/types'

export const metadata = {
  title: 'Planos — KLIEEN',
  description:
    'Compare os planos KLIEEN: Grátis, Pro, Clínica, Apoiador e Enterprise. Agenda, prontuário, WhatsApp e landing para consultórios e clínicas.',
}

type PageProps = {
  searchParams: Promise<{ motivo?: string; businessId?: string; error?: string }>
}

export default async function PlanosPage({ searchParams }: PageProps) {
  const { motivo, businessId: businessIdParam, error: checkoutError } = await searchParams
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  const [accountCtx, platformAdmin] = user
    ? await Promise.all([getAccountBusinessContext(), getAdminUser(user.id)])
    : [null, null]

  const activeBusinessId =
    businessIdParam && accountCtx?.allBusinesses.some((b) => b.id === businessIdParam && b.isOwned)
      ? businessIdParam
      : accountCtx?.currentBusinessId && accountCtx.allBusinesses.some(
            (b) => b.id === accountCtx.currentBusinessId && b.isOwned,
          )
        ? accountCtx.currentBusinessId
        : accountCtx?.ownedBusinesses[0]?.id ?? null

  const activeBusinessName =
    accountCtx?.allBusinesses.find((b) => b.id === activeBusinessId)?.name ?? null

  const subscription =
    user && activeBusinessId ? await getCurrentBusinessSubscription(activeBusinessId) : null

  const showAdminPanel = shouldShowAdminPanelNavLink(platformAdmin)

  const navUser = user
    ? {
        email: user.email ?? '',
        name: user.user_metadata?.full_name ?? user.email?.split('@')[0] ?? 'Usuário',
      }
    : null

  const currentPlanSlug = (subscription?.capabilities.slug ?? null) as PlanSlug | null

  const expirationNotice =
    subscription && activeBusinessId
      ? buildPlanExpirationNotice({
          storedPlanSlug: subscription.storedPlanSlug,
          storedPlanName: subscription.storedPlanName,
          expiresAt: subscription.expiresAt,
          effectiveSlug: subscription.capabilities.slug,
        })
      : null

  return (
    <PlansMarketingShell
      navUser={navUser}
      businesses={accountCtx?.allBusinesses ?? []}
      currentBusinessId={accountCtx?.currentBusinessId ?? undefined}
      showAdminPanel={showAdminPanel}
    >
      <PlansPageContent
        currentPlanSlug={currentPlanSlug}
        expiresAt={subscription?.expiresAt ?? null}
        expirationNotice={expirationNotice}
        motivo={motivo ?? null}
        businessName={activeBusinessName}
        businessId={activeBusinessId}
        checkoutError={checkoutError ?? null}
      />
    </PlansMarketingShell>
  )
}
