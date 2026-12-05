import { redirect } from 'next/navigation'
import { createAdminClient } from '@/lib/db-client/admin'
import { createClient } from '@/lib/db-client/server'
import { resolveBDashboardLayoutContext } from '@/lib/secretariado/b-dashboard-context'
import { getBDashboardOwnerBusiness } from '@/lib/secretariado/b-dashboard-page'
import { attachServiceLocationIds } from '@/lib/actions/services'
import { getProfessionalCountByServiceId } from '@/lib/booking/service-professional-counts'
import { getLocations } from '@/lib/actions/locations'
import { ServicesManager } from './ServicesManager'

export const metadata = { title: 'Serviços — KLIEEN' }

export default async function BServicesPage() {
  const [layout, business] = await Promise.all([
    resolveBDashboardLayoutContext(),
    getBDashboardOwnerBusiness(),
  ])
  if (!business) redirect('/home/register-business')

  const supabase = layout?.mode === 'secretariado' ? createAdminClient() : await createClient()
  const [{ data: rawServices }, profCountByServiceId, locations] = await Promise.all([
    supabase
      .from('business_services')
      .select('id, name, duration_min, price_cents, is_active, image_url, location_id, is_campaign_only, show_on_public_page')
      .eq('business_id', business.id)
      .order('sort_order', { ascending: true })
      .order('name', { ascending: true }),
    getProfessionalCountByServiceId(supabase, business.id),
    getLocations(business.id),
  ])

  const servicesWithLocations = await attachServiceLocationIds(supabase, rawServices ?? [])

  const servicesWithCounts = servicesWithLocations.map(s => ({
    ...s,
    professional_count: profCountByServiceId[s.id] ?? 0,
  }))

  return <ServicesManager services={servicesWithCounts} businessId={business.id} locations={locations} />
}
