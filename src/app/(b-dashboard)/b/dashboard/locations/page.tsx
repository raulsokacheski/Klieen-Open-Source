import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import { getBDashboardOwnerBusiness } from '@/lib/secretariado/b-dashboard-page'
import { getLocations } from '@/lib/actions/locations'
import { getBusinessLocationsAddGate } from '@/lib/plans/usage-summary'
import { createClient } from '@/lib/db-client/server'
import { CardGridSkeleton } from '@/components/skeletons'
import { LocationsManager } from './LocationsManager'

export const metadata = { title: 'Unidades — KLIEEN' }

function LocationsPageFallback() {
  return <CardGridSkeleton count={2} columns="1-2" />
}

export default async function BLocationsPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const business = await getBDashboardOwnerBusiness()
  if (!business) redirect('/home/register-business')

  const [locations, planGate] = await Promise.all([
    getLocations(),
    getBusinessLocationsAddGate(business.id),
  ])

  return (
    <Suspense fallback={<LocationsPageFallback />}>
      <LocationsManager initialLocations={locations} userId={user.id} planGate={planGate} />
    </Suspense>
  )
}
