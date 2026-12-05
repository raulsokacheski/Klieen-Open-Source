import { getActiveSession, getBookingRequestsInDateRange } from '@/lib/actions/booking-request'
import { getManualPatients } from '@/lib/actions/patient-records'
import { getPublicProfessionalServiceLinks } from '@/lib/actions/professionals'
import { getBusinessPatientsForList } from '@/lib/patients/business-patient-list'
import { attachServiceLocationIds } from '@/lib/actions/services'
import { createClient } from '@/lib/db-client/server'
import { redirect } from 'next/navigation'
import { patientWorkspaceUrl } from '@/lib/patients/patient-workspace-url'
import { PatientsManager } from './PatientsManager'
import { DashboardPageContainer } from '@/components/dashboard/DashboardPageContainer'
import type { WalkInFormOptions } from '@/components/walk-in/WalkInSessionLauncher'
import { getPDashboardOperationalScope } from '@/lib/dashboard/p-dashboard-operational-scope'
import {
  redirectIfNoPDashboardScope,
  redirectSecretariadoIfRestricted,
} from '@/lib/dashboard/p-dashboard-route-guards'
import { patientsBookingDateRange } from '@/lib/booking/dashboard-booking-range'

export const metadata = { title: 'Meus Pacientes — KLIEEN' }

type Props = {
  searchParams: Promise<{ clientid?: string; archiveProf?: string }>
}

export default async function PatientsPage({ searchParams }: Props) {
  const { clientid, archiveProf } = await searchParams

  if (archiveProf) {
    const q = clientid ? `?clientid=${encodeURIComponent(clientid)}` : ''
    redirect(`/p/dashboard/patients/archive/${encodeURIComponent(archiveProf)}${q}`)
  }

  // Detalhe do paciente vive em /p/dashboard/paciente (página unificada)
  if (clientid?.trim()) {
    redirect(patientWorkspaceUrl({ clientKey: clientid }))
  }

  const operational = await getPDashboardOperationalScope()
  redirectIfNoPDashboardScope(operational?.scope ?? null)
  await redirectSecretariadoIfRestricted(operational!.scope)

  const { scope, dataScope, effectiveProfessionalId } = operational!
  const { businessId } = scope
  const navScope = dataScope
  const supabase = await createClient()

  const bookingRange = patientsBookingDateRange()

  const [
    manualPatients,
    requests,
    businessPatients,
    activeSession,
    { data: rawServices },
    { data: locations },
  ] = await Promise.all([
    getManualPatients(),
    getBookingRequestsInDateRange({
      businessId: navScope.businessId,
      professionalId: navScope.professionalId,
      professionalIds: navScope.professionalIds,
      locationIds: navScope.locationIds,
      dateFrom: bookingRange.dateFrom,
      dateTo: bookingRange.dateTo,
      listProfile: 'reports',
      // Sem paginação, o PostgREST corta em ~1000 linhas (ordenadas do mais
      // antigo) e lastBooking/totalBookings da lista ficam incompletos.
      paginateAll: true,
    }),
    getBusinessPatientsForList(
      businessId,
      navScope.professionalId ?? navScope.professionalIds,
    ),
    getActiveSession(),
    supabase
      .from('business_services')
      .select('id, name, duration_min, price_cents, location_id')
      .eq('business_id', businessId)
      .eq('is_active', true)
      .order('sort_order', { ascending: true })
      .order('name', { ascending: true }),
    supabase
      .from('business_locations')
      .select('id, name, is_main')
      .eq('business_id', businessId)
      .eq('is_active', true)
      .order('is_main', { ascending: false })
      .order('created_at', { ascending: true }),
  ])

  const professionals = operational!.professionals

  const [services, professionalServiceLinks] = await Promise.all([
    attachServiceLocationIds(supabase, rawServices ?? []),
    getPublicProfessionalServiceLinks(professionals.map((p) => p.id)),
  ])

  const walkInFormOptions: WalkInFormOptions = {
    businessId,
    services,
    professionals: professionals.map((p) => ({ id: p.id, name: p.name })),
    locations: (locations ?? []).map((loc) => ({
      id: loc.id,
      name: loc.name,
      is_main: loc.is_main,
    })),
    preferredProfessionalId: effectiveProfessionalId,
    professionalServiceLinks,
  }

  return (
    <DashboardPageContainer>
      <PatientsManager
        requests={requests}
        manualPatients={manualPatients}
        businessPatients={businessPatients}
        businessId={businessId}
        walkInFormOptions={walkInFormOptions}
        activeSession={activeSession}
        filterPatientsByProfessional
        includeCanonicalWithoutBookings
      />
    </DashboardPageContainer>
  )
}
