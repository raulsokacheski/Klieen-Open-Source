import { redirect } from 'next/navigation'
import {
  findBookingIdentityByPhoneKey,
  getActiveSession,
  getAllBookingsForPatient,
  getBookingRequestById,
  type BookingRequest,
} from '@/lib/actions/booking-request'
import { ensureBookingBusinessPatientLinkedForBusiness } from '@/lib/patients/booking-patient-link'
import { getManualPatients } from '@/lib/actions/patient-records'
import { verifyPatientAccess } from '@/lib/patients/verify-patient-access'
import {
  getPatientProntuarios,
  getPersonalInfoRegistrationSeed,
} from '@/lib/actions/prontuario'
import { getPatientNotificationLog } from '@/lib/actions/patient-notifications'
import { getPatientActivityTimeline } from '@/lib/actions/patient-activity'
import {
  getProfessionalProntuarioSchemaIds,
  getPublicProfessionalServiceLinks,
} from '@/lib/actions/professionals'
import { resolveIdentityFromBusinessPatientId } from '@/lib/actions/business-patient'
import { getBusinessPatientsForList } from '@/lib/patients/business-patient-list'
import { attachServiceLocationIds } from '@/lib/actions/services'
import { createClient } from '@/lib/db-client/server'
import { DashboardPageContainer } from '@/components/dashboard/DashboardPageContainer'
import type { WalkInFormOptions } from '@/components/walk-in/WalkInSessionLauncher'
import { getPDashboardOperationalScope } from '@/lib/dashboard/p-dashboard-operational-scope'
import type { PDashboardDataScope } from '@/lib/dashboard/p-dashboard-operational-scope'
import type { PDashboardScope } from '@/lib/dashboard/p-dashboard-scope'
import {
  redirectIfNoPDashboardScope,
  redirectSecretariadoIfRestricted,
} from '@/lib/dashboard/p-dashboard-route-guards'
import { loadClinicalEditorContextInScope } from '@/lib/clinical-documents/clinical-editor-context-load'
import { operationalCallerFromDataScope } from '@/lib/dashboard/operational-booking-scope'
import { getCheckoutReturnReminderOptions } from '@/lib/actions/return-reminders'
import {
  parsePatientClientKey,
  buildBusinessPatientClientKey,
} from '@/lib/patients/patient-identity'
import {
  clientKeyFromBooking,
  patientWorkspaceUrl,
} from '@/lib/patients/patient-workspace-url'
import type { ClientRecord } from '@/app/(dashboard)/p/dashboard/patients/patient-client-types'
import type { BusinessPatientListItem } from '@/app/(dashboard)/p/dashboard/patients/patient-client-types'
import { PatientWorkspaceClient } from './PatientWorkspaceClient'

export const metadata = { title: 'Paciente — KLIEEN' }

type Props = {
  searchParams: Promise<{
    clientid?: string
    booking?: string
    archiveProf?: string
  }>
}

function assertBookingInScope(
  scope: PDashboardScope,
  dataScope: PDashboardDataScope,
  booking: { business_id: string; professional_id: string | null },
): void {
  if (booking.business_id !== scope.businessId) {
    redirect('/p/dashboard')
  }
  if (
    dataScope.professionalId &&
    booking.professional_id &&
    booking.professional_id !== dataScope.professionalId
  ) {
    redirect('/p/dashboard')
  }
  if (dataScope.professionalIds?.length && booking.professional_id) {
    if (!dataScope.professionalIds.includes(booking.professional_id)) {
      redirect('/p/dashboard')
    }
  }
}

function isDependentBooking(notes: string | null): boolean {
  return !!notes && /^Dependente:/m.test(notes)
}

function extractDependentLabel(notes: string | null): string | null {
  if (!notes) return null
  const m = notes.match(/^Dependente:\s*(.+?)(?:\r?\n|$)/m)
  return m ? m[1].trim() : null
}

function resolveManualFromClientKey(
  decodedKey: string,
  manualPatients: Awaited<ReturnType<typeof getManualPatients>>,
): { patientPhone: string; patientName: string; manualId: string } | null {
  const parsed = parsePatientClientKey(decodedKey)
  if (!parsed || parsed.kind !== 'manual') return null
  const mp = manualPatients.find((m) => m.id === parsed.manualId)
  if (!mp) return null
  return {
    patientPhone: mp.patient_phone,
    patientName: mp.patient_name,
    manualId: mp.id,
  }
}

function buildClientRecord(params: {
  key: string
  phone: string
  name: string
  businessPatientId: string | null
  cpfDigits: string | null
  city: string | null
  aliasCount: number
  isManual: boolean
  manualId?: string
  bookings: BookingRequest[]
  canonical?: BusinessPatientListItem | null
}): ClientRecord {
  const sorted = [...params.bookings].sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
  )
  const latest = sorted[0] ?? null
  const dep = latest ? isDependentBooking(latest.notes) : false
  const canonical = params.canonical
  return {
    key: params.key,
    phone: canonical?.canonical_phone ?? params.phone,
    name: canonical?.canonical_name ?? params.name,
    businessPatientId: params.businessPatientId,
    cpfDigits: canonical?.cpf_digits ?? params.cpfDigits,
    city: canonical?.city ?? params.city,
    aliasCount: canonical?.alias_count ?? params.aliasCount,
    hasCpf: Boolean(canonical?.cpf_digits ?? params.cpfDigits),
    isDependent: dep,
    dependentLabel: dep && latest ? extractDependentLabel(latest.notes) : null,
    isManual: params.isManual,
    manualId: params.manualId,
    bookings: sorted,
    lastBooking: latest,
    totalBookings: sorted.length,
  }
}

export default async function PacientePage({ searchParams }: Props) {
  const { clientid, booking: bookingId, archiveProf } = await searchParams

  if (!clientid?.trim()) {
    redirect('/p/dashboard/patients')
  }

  const operational = await getPDashboardOperationalScope()
  redirectIfNoPDashboardScope(operational?.scope ?? null)
  await redirectSecretariadoIfRestricted(operational!.scope)

  const { scope, dataScope, effectiveProfessionalId } = operational!
  const { businessId, linkedProf } = scope
  const navScope = dataScope
  const supabase = await createClient()
  const decodedKey = decodeURIComponent(clientid)
  const readOnly = Boolean(archiveProf)
  const patientsBasePath = archiveProf
    ? `/p/dashboard/patients/archive/${encodeURIComponent(archiveProf)}`
    : '/p/dashboard/patients'

  const [
    manualPatients,
    businessPatients,
    allowedSchemaIds,
    activeSession,
    { data: rawServices },
    { data: locations },
  ] = await Promise.all([
    getManualPatients(),
    getBusinessPatientsForList(
      businessId,
      navScope.professionalId ?? navScope.professionalIds,
    ),
    linkedProf && effectiveProfessionalId
      ? getProfessionalProntuarioSchemaIds(effectiveProfessionalId)
      : Promise.resolve(null),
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

  const parsed = parsePatientClientKey(decodedKey)
  let resolved: {
    patientPhone: string
    patientName: string
    businessPatientId: string | null
    manualId?: string
    isManual: boolean
  } | null = null

  if (parsed?.kind === 'patient') {
    const identity = await resolveIdentityFromBusinessPatientId(parsed.patientId)
    if (identity) {
      resolved = {
        patientPhone: identity.phone,
        patientName: identity.name,
        businessPatientId: parsed.patientId,
        isManual: false,
      }
    }
  } else if (parsed?.kind === 'manual') {
    const fromManual = resolveManualFromClientKey(decodedKey, manualPatients)
    if (fromManual) {
      const mp = manualPatients.find((m) => m.id === fromManual.manualId)
      resolved = {
        patientPhone: fromManual.patientPhone,
        patientName: fromManual.patientName,
        businessPatientId: mp?.business_patient_id ?? null,
        manualId: fromManual.manualId,
        isManual: true,
      }
    }
  } else if (parsed?.kind === 'identity' || parsed?.kind === 'legacy-phone') {
    const fromBooking = await findBookingIdentityByPhoneKey({
      businessId,
      phoneDigits: parsed.phoneDigits,
      normalizedName: parsed.kind === 'identity' ? parsed.normalizedName : null,
    })
    if (fromBooking) {
      resolved = {
        patientPhone: fromBooking.patientPhone,
        patientName: fromBooking.patientName,
        businessPatientId: fromBooking.businessPatientId,
        isManual: false,
      }
    }
  }

  if (!resolved) {
    redirect('/p/dashboard/patients')
  }

  if (
    !readOnly &&
    effectiveProfessionalId &&
    !(await verifyPatientAccess(
      businessId,
      effectiveProfessionalId,
      resolved.patientPhone,
      resolved.patientName,
    ))
  ) {
    redirect('/p/dashboard/patients')
  }

  let focusBooking: BookingRequest | null = null
  if (bookingId) {
    const raw = await getBookingRequestById(bookingId)
    if (!raw) redirect(patientWorkspaceUrl({ clientKey: decodedKey, archiveProfId: archiveProf }))
    assertBookingInScope(scope, dataScope, {
      business_id: raw.business_id,
      professional_id: raw.professional_id,
    })

    let businessPatientId = raw.business_patient_id
    const isHidden = raw.patient_phone === 'Dados ocultados pelo paciente'
    if (!businessPatientId && !isHidden && raw.patient_phone && raw.patient_name) {
      businessPatientId = await ensureBookingBusinessPatientLinkedForBusiness(
        raw.id,
        scope.businessId,
        raw.patient_phone,
        raw.patient_name,
      )
    }
    focusBooking =
      businessPatientId && businessPatientId !== raw.business_patient_id
        ? { ...raw, business_patient_id: businessPatientId }
        : raw

    const expectedKey = clientKeyFromBooking(focusBooking)
    if (
      expectedKey !== decodedKey &&
      !(
        resolved.businessPatientId &&
        focusBooking.business_patient_id === resolved.businessPatientId
      )
    ) {
      redirect(
        patientWorkspaceUrl({
          clientKey: expectedKey,
          bookingId: focusBooking.id,
          archiveProfId: archiveProf,
        }),
      )
    }

    if (focusBooking.business_patient_id && !resolved.businessPatientId) {
      resolved = {
        ...resolved,
        businessPatientId: focusBooking.business_patient_id,
      }
    }
  }

  const patientsById = new Map(businessPatients.map((p) => [p.id, p]))
  const canonical = resolved.businessPatientId
    ? patientsById.get(resolved.businessPatientId) ?? null
    : null

  // Busca dedicada por paciente (não pela lista geral do negócio):
  // evita o corte de ~1000 linhas do PostgREST que escondia consultas recentes.
  let patientBookings = await getAllBookingsForPatient({
    businessId,
    businessPatientId: resolved.businessPatientId,
    patientPhone: resolved.patientPhone,
    patientName: resolved.patientName,
    professionalId: navScope.professionalId,
    professionalIds: navScope.professionalIds,
    locationIds: navScope.locationIds,
    listProfile: 'agenda',
    limit: 100,
  })

  if (focusBooking && !patientBookings.some((b) => b.id === focusBooking!.id)) {
    patientBookings = [focusBooking, ...patientBookings]
  }

  const clientRecord = buildClientRecord({
    key:
      resolved.businessPatientId
        ? buildBusinessPatientClientKey(resolved.businessPatientId)
        : decodedKey,
    phone: resolved.patientPhone,
    name: resolved.patientName,
    businessPatientId: resolved.businessPatientId,
    cpfDigits: null,
    city: null,
    aliasCount: 0,
    isManual: resolved.isManual,
    manualId: resolved.manualId,
    bookings: patientBookings,
    canonical,
  })

  const [prontuarios, notificationLog, activityLog, personalSeed, returnReminderOptions] =
    await Promise.all([
      getPatientProntuarios(
        resolved.patientPhone,
        resolved.patientName,
        allowedSchemaIds ?? undefined,
        focusBooking?.id,
      ),
      getPatientNotificationLog(resolved.patientPhone, resolved.patientName),
      getPatientActivityTimeline({
        patientPhone: resolved.patientPhone,
        patientName: resolved.patientName,
        businessPatientId: resolved.businessPatientId,
      }),
      getPersonalInfoRegistrationSeed(
        resolved.patientPhone,
        resolved.patientName,
        resolved.businessPatientId,
      ),
      getCheckoutReturnReminderOptions(
        focusBooking?.professional_id ?? effectiveProfessionalId,
      ),
    ])

  const defaultClinicalProfessionalId =
    focusBooking?.professional_id ??
    effectiveProfessionalId ??
    operational!.teamProfessionals[0]?.id ??
    null

  const clinicalContextResult = defaultClinicalProfessionalId
    ? await loadClinicalEditorContextInScope(
        operationalCallerFromDataScope(scope, dataScope),
        defaultClinicalProfessionalId,
        { locationId: focusBooking?.location_id ?? undefined },
      )
    : { context: null }

  const clinicalPatientPrefill = {
    fullName: personalSeed.name?.trim() || resolved.patientName,
    birthDate: personalSeed.birthdate?.slice(0, 10) ?? null,
    phone: personalSeed.phone?.trim() || resolved.patientPhone,
    occupation: null,
    cpf: personalSeed.cpf?.trim() || null,
    city: personalSeed.city?.trim() || null,
  }

  return (
    <DashboardPageContainer>
      <PatientWorkspaceClient
        client={clientRecord}
        focusBooking={focusBooking}
        returnReminderOptions={returnReminderOptions}
        prontuarios={prontuarios}
        businessId={businessId}
        notificationEntries={notificationLog.entries ?? []}
        activityEntries={activityLog.entries ?? []}
        walkInFormOptions={walkInFormOptions}
        activeSession={activeSession}
        patientsBasePath={patientsBasePath}
        readOnly={readOnly}
        clinicalEditorContext={clinicalContextResult.context ?? null}
        scopeProfessionalId={defaultClinicalProfessionalId}
        clinicalPatientPrefill={clinicalPatientPrefill}
        archiveProfId={archiveProf ?? null}
      />
    </DashboardPageContainer>
  )
}
