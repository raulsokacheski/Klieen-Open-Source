import { getBookingRequests } from '@/lib/actions/booking-request'
import { getPDashboardScope } from '@/lib/dashboard/p-dashboard-scope'
import {
  redirectIfNoPDashboardScope,
  redirectSecretariadoIfRestricted,
} from '@/lib/dashboard/p-dashboard-route-guards'
import {
  getArchivedProfessionalForOwner,
  getProfessionals,
  getPublicProfessionalServiceLinks,
} from '@/lib/actions/professionals'
import { getBusinessPatientsForList } from '@/lib/patients/business-patient-list'
import { attachServiceLocationIds } from '@/lib/actions/services'
import { createClient } from '@/lib/db-client/server'
import { redirect } from 'next/navigation'
import { patientWorkspaceUrl } from '@/lib/patients/patient-workspace-url'
import { PatientsManager } from '../../PatientsManager'
import { DashboardPageContainer } from '@/components/dashboard/DashboardPageContainer'
import type { WalkInFormOptions } from '@/components/walk-in/WalkInSessionLauncher'
import { ArchiveProfessionalFilterSync } from '@/app/(dashboard)/ArchiveProfessionalFilterSync'

export const metadata = { title: 'Pacientes arquivados — KLIEEN' }

type Props = {
  params: Promise<{ professionalId: string }>
  searchParams: Promise<{ clientid?: string }>
}

export default async function ArchivePatientsPage({ params, searchParams }: Props) {
  const { professionalId } = await params
  const { clientid } = await searchParams

  if (clientid?.trim()) {
    redirect(
      patientWorkspaceUrl({
        clientKey: clientid,
        archiveProfId: professionalId,
      }),
    )
  }

  const scope = await getPDashboardScope()
  redirectIfNoPDashboardScope(scope)
  await redirectSecretariadoIfRestricted(scope)

  const [archivedProfessional] = await Promise.all([
    getArchivedProfessionalForOwner(professionalId),
  ])

  if (!archivedProfessional) redirect('/b/dashboard/professionals')
  if (scope.isLinkedProfessional && !scope.ownedBusiness) redirect('/b/dashboard/professionals')

  const businessId = scope.businessId
  const supabase = await createClient()

  const [requests, businessPatients, professionals, { data: rawServices }, { data: locations }] = await Promise.all([
    getBookingRequests({ businessId, professionalId: archivedProfessional.id, paginateAll: true }),
    getBusinessPatientsForList(businessId, archivedProfessional.id),
    scope.ownedBusiness ? getProfessionals() : Promise.resolve([]),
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

  const [services, professionalServiceLinks] = await Promise.all([
    attachServiceLocationIds(supabase, rawServices ?? []),
    getPublicProfessionalServiceLinks([archivedProfessional.id]),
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
    preferredProfessionalId: archivedProfessional.id,
    professionalServiceLinks,
  }

  return (
    <>
      <ArchiveProfessionalFilterSync
        professionalId={archivedProfessional.id}
        name={archivedProfessional.name}
        avatarUrl={archivedProfessional.avatar_url}
      />
      <DashboardPageContainer>
        <PatientsManager
          requests={requests}
          manualPatients={[]}
          businessPatients={businessPatients}
          businessId={businessId}
          walkInFormOptions={walkInFormOptions}
          activeSession={null}
          archiveProfessional={archivedProfessional}
          readOnly
        />
      </DashboardPageContainer>
    </>
  )
}
