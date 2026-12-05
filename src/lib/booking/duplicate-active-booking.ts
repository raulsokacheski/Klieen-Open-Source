import type { SupabaseClient } from '@supabase/supabase-js'
import { normalizeBrazilPhoneDigits } from '@/lib/phone/normalize-brazil-phone'
import { normalizePatientNameForKey } from '@/lib/patients/normalize-patient-name'

export const ACTIVE_BOOKING_STATUSES = ['pending', 'contacted', 'scheduled'] as const

export type ActiveBookingLock = {
  personKey: 'self' | string
  professionalId: string | null
}

/** @deprecated Prefer `normalizePatientNameForKey` — mantido para imports existentes. */
export function normalizePatientNameForDuplicateCheck(name: string): string {
  return normalizePatientNameForKey(name)
}

function isValidUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
}

function resolveProfessionalId(professionalId: string | null | undefined): string | null {
  const trimmed = (professionalId ?? '').trim()
  return trimmed && isValidUuid(trimmed) ? trimmed : null
}

function applyProfessionalScope<T extends { eq: (col: string, val: string) => T; is: (col: string, val: null) => T }>(
  query: T,
  professionalId: string | null,
): T {
  if (professionalId) return query.eq('professional_id', professionalId)
  return query.is('professional_id', null)
}

type ActiveBookingRow = {
  id: string
  patient_name: string
  person_profile_id: string | null
  professional_id: string | null
}

function resolvePersonKeyForRow(
  row: ActiveBookingRow,
  selfNameNormalized: string,
  profileNameById: Map<string, string>,
  profileIds: Set<string>,
): 'self' | string | null {
  if (row.person_profile_id && profileIds.has(row.person_profile_id)) {
    return row.person_profile_id
  }

  const rowName = normalizePatientNameForDuplicateCheck(row.patient_name)
  if (!rowName) return null

  if (selfNameNormalized && rowName === selfNameNormalized && !row.person_profile_id) {
    return 'self'
  }

  for (const [profileId, profileName] of profileNameById) {
    if (rowName === profileName) return profileId
  }

  return null
}

export async function hasDuplicateActiveBooking(
  adminClient: SupabaseClient,
  params: {
    businessId: string
    professionalId: string | null | undefined
    isLoggedIn: boolean
    patientName: string
    patientPhone: string
    personProfileId: string | null | undefined
  },
): Promise<boolean> {
  const professionalId = resolveProfessionalId(params.professionalId)
  const personProfileId = (params.personProfileId ?? '').trim()

  let query = adminClient
    .from('booking_requests')
    .select('id, patient_name, person_profile_id')
    .eq('business_id', params.businessId)
    .in('status', [...ACTIVE_BOOKING_STATUSES])

  query = applyProfessionalScope(query, professionalId)

  if (!params.isLoggedIn) {
    const normalizedPhone = normalizeBrazilPhoneDigits(params.patientPhone)
    const normalizedTarget = normalizePatientNameForDuplicateCheck(params.patientName)
    if (!normalizedPhone || !normalizedTarget) return false
    const { data: rows } = await query.eq('patient_phone', normalizedPhone)
    return (rows ?? []).some((row: { patient_name: string }) =>
      normalizePatientNameForDuplicateCheck(row.patient_name) === normalizedTarget,
    )
  }

  if (personProfileId && isValidUuid(personProfileId)) {
    const { data } = await query.eq('person_profile_id', personProfileId).limit(1).maybeSingle()
    return !!data
  }

  const normalizedTarget = normalizePatientNameForDuplicateCheck(params.patientName)
  if (!normalizedTarget) return false

  const { data: rows } = await query
  return (rows ?? []).some((row: { patient_name: string; person_profile_id: string | null }) => {
    if (row.person_profile_id) return false
    return normalizePatientNameForDuplicateCheck(row.patient_name) === normalizedTarget
  })
}

export async function fetchActiveBookingLocksForLoggedInUser(
  adminClient: SupabaseClient,
  params: {
    businessId: string
    selfName: string
    personProfiles: { id: string; full_name: string }[]
  },
): Promise<ActiveBookingLock[]> {
  const selfNameNormalized = normalizePatientNameForDuplicateCheck(params.selfName)
  const profileNameById = new Map(
    params.personProfiles.map(p => [p.id, normalizePatientNameForDuplicateCheck(p.full_name)]),
  )
  const profileIds = new Set(params.personProfiles.map(p => p.id))

  const { data: rows } = await adminClient
    .from('booking_requests')
    .select('id, patient_name, person_profile_id, professional_id')
    .eq('business_id', params.businessId)
    .in('status', [...ACTIVE_BOOKING_STATUSES])

  const locks: ActiveBookingLock[] = []
  const seen = new Set<string>()

  for (const row of (rows ?? []) as ActiveBookingRow[]) {
    const personKey = resolvePersonKeyForRow(row, selfNameNormalized, profileNameById, profileIds)
    if (!personKey) continue

    const professionalId = row.professional_id && isValidUuid(row.professional_id)
      ? row.professional_id
      : null
    const dedupeKey = `${personKey}:${professionalId ?? 'null'}`
    if (seen.has(dedupeKey)) continue
    seen.add(dedupeKey)

    locks.push({ personKey, professionalId })
  }

  return locks
}
