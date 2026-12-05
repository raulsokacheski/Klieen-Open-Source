import Link from 'next/link'
import { redirect } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import { createClient } from '@/lib/db-client/server'
import { getBDashboardOwnerBusiness } from '@/lib/secretariado/b-dashboard-page'
import type { PublicPageTemplate } from '@/lib/actions/business'
import { getCachedBusinessPlanSnapshot } from '@/lib/plans/cached-dashboard-plan'
import { snapshotHasFeature } from '@/lib/plans/dashboard-plan'
import { SidebarPlanTierHint } from '@/components/plans/SidebarPlanTierHint'
import { LandingSubNav } from './LandingSubNav'

export default async function LandingConfigLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const business = await getBDashboardOwnerBusiness()
  if (!business) redirect('/home/register-business')

  const template = ((business as { public_page_template?: PublicPageTemplate })
    .public_page_template ?? 'agenda') as PublicPageTemplate
  if (template !== 'landing') redirect('/b/dashboard/profile?tab=estilo')

  const planCaps = await getCachedBusinessPlanSnapshot(business.id)
  const canLandingCustomize = snapshotHasFeature(planCaps.features, 'landing_customization')

  return (
    <div className="max-lg:-mx-4 max-lg:w-[calc(100%+2rem)] lg:mx-0 lg:w-auto space-y-4 pb-4">
      <header className="space-y-3 px-1 lg:px-0">
        <Link
          href="/b/dashboard/profile?tab=estilo"
          className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-outline-variant/35 bg-surface-container-low/50 text-xs font-semibold text-on-surface-variant transition-colors hover:border-primary/35 hover:text-primary active:scale-[0.99] cursor-pointer sm:h-auto sm:w-auto sm:justify-start sm:border-0 sm:bg-transparent sm:px-0"
        >
          <ArrowLeft className="h-3.5 w-3.5 shrink-0" aria-hidden />
          Voltar para Página pública
        </Link>
        <div className="min-w-0 lg:hidden">
          <h1 className="flex flex-wrap items-center gap-2 text-lg font-bold text-on-surface">
            Landing Page
            {!canLandingCustomize ? <SidebarPlanTierHint label="Pro" inline /> : null}
          </h1>
          <p className="mt-1 text-xs text-on-surface-variant leading-relaxed">
            Aparência, textos, seções, galeria e vídeos do site institucional.
          </p>
        </div>
      </header>

      <LandingSubNav />

      <div>{children}</div>
    </div>
  )
}
