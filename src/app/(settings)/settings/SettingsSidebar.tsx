import { cookies } from 'next/headers'
import { getCurrentBusinessSubscription } from '@/lib/plans/resolve-user-plan'
import { SidebarPlanBadge } from '@/components/plans/SidebarPlanBadge'
import { SettingsSidebarNav } from './SettingsSidebarNav'

/** Sidebar vertical — apenas desktop; no mobile o menu fica no drawer lateral. */
export async function SettingsSidebar() {
  const cookieStore = await cookies()
  const businessId = cookieStore.get('active_business_id')?.value ?? null
  const subscription = businessId ? await getCurrentBusinessSubscription(businessId) : null

  return (
    <aside className="hidden w-56 shrink-0 md:block">
      {subscription ? (
        <div className="mb-2 border-b border-outline-variant/20 pb-2">
          <SidebarPlanBadge
            planName={subscription.capabilities.name}
            planSlug={subscription.capabilities.slug}
          />
        </div>
      ) : null}
      <SettingsSidebarNav />
    </aside>
  )
}
