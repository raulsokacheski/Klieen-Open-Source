import { redirect } from 'next/navigation'
import { getPDashboardScope } from '@/lib/dashboard/p-dashboard-scope'
import {
  redirectIfNoPDashboardScope,
  redirectSecretariadoIfRestricted,
} from '@/lib/dashboard/p-dashboard-route-guards'
import { getProfessionalServiceLinks } from '@/lib/actions/professionals'
import { attachServiceLocationIds } from '@/lib/actions/services'
import { getLocations } from '@/lib/actions/locations'
import { createClient } from '@/lib/db-client/server'
import { MyServicesClient } from '../../my-services/MyServicesClient'
import { MyServicesReadOnlyClient } from '../../my-services/MyServicesReadOnlyClient'

export const metadata = { title: 'Meus Serviços — KLIEEN' }

export default async function ConfigMyServicesPage() {
  const scope = await getPDashboardScope()
  redirectIfNoPDashboardScope(scope)
  await redirectSecretariadoIfRestricted(scope)

  const { businessId, linkedProf, ownedBusiness } = scope

  const supabase = await createClient()

  let firstProfId: string | null = linkedProf?.professionalId ?? null

  const [{ data: rawServices }, locations] = await Promise.all([
    supabase
      .from('business_services')
      .select('id, name, duration_min, price_cents, is_active, location_id, is_campaign_only')
      .eq('business_id', businessId)
      .order('sort_order', { ascending: true })
      .order('name', { ascending: true }),
    getLocations(businessId),
  ])

  const services = await attachServiceLocationIds(supabase, rawServices ?? [])

  if (!firstProfId && ownedBusiness) {
    const { data: firstProfData } = await supabase
      .from('business_professionals')
      .select('id')
      .eq('business_id', businessId)
      .eq('is_active', true)
      .order('name', { ascending: true })
      .limit(1)
    firstProfId = firstProfData?.[0]?.id ?? null
  }

  const initialServiceLinks = firstProfId ? await getProfessionalServiceLinks(firstProfId) : []
  const firstLocationId = locations.find((l) => l.is_active)?.id ?? null

  const allowEditOnProPanel = !linkedProf && !!ownedBusiness
  const canManageInBusinessPanel = !!ownedBusiness

  return (
    <>
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-on-surface tracking-tight">
          Meus Serviços
        </h1>
        <p className="mt-2 text-sm text-on-surface-variant">
          {allowEditOnProPanel ? (
            <>
              Defina quais serviços cada profissional está habilitado a realizar, organizados por
              clínica.
            </>
          ) : (
            <>
              Consulte os serviços habilitados para cada profissional, separados por clínica. Para
              alterações, fale com o dono do negócio.
            </>
          )}
        </p>
      </div>

      {allowEditOnProPanel ? (
        <MyServicesClient
          allServices={services}
          initialServiceLinks={initialServiceLinks}
          locations={locations}
          initialLocationId={firstLocationId}
        />
      ) : (
        <MyServicesReadOnlyClient
          allServices={services}
          initialServiceLinks={initialServiceLinks}
          locations={locations}
          canManageInBusinessPanel={canManageInBusinessPanel}
        />
      )}
    </>
  )
}
