import {
  isProfessionalLinkedToServiceAtLocation,
  isServiceAvailableAtLocation,
  type ProfessionalServiceLinkRow,
} from '@/lib/booking/effective-services'
import { validatePublicSchedulePrefill } from '@/lib/booking/validate-schedule-prefill'
import { listSelectableBookingDays, type ProfessionalRotationContext } from '@/lib/booking/selectable-booking-days'
import type { PublicProfessionalRotationEntry } from '@/lib/actions/professionals'
import type { ScheduleSlugRegistry } from '@/lib/booking/public-schedule-slug'
import { buildScheduleSlugRegistry } from '@/lib/booking/public-schedule-slug'

export type CampaignLinkOption = { id: string; name: string }

export type CampaignLinkLocationOption = CampaignLinkOption & {
  address_city: string | null
  address_state: string | null
}

export type CampaignLinkServiceOption = CampaignLinkOption & {
  location_ids: string[]
  duration_min: number
  price_cents: number | null
}

export type CampaignScheduleAvailability = {
  professionalClosedWeekdays: Record<string, number[]>
  locationProfessionalClosedWeekdays: Record<string, Record<string, number[]>>
  /** Dias com horário recorrente (0=Dom … 6=Sáb), derivados de professional_schedules */
  professionalWorkingWeekdays: Record<string, number[]>
  locationProfessionalWorkingWeekdays: Record<string, Record<string, number[]>>
  professionalOverrideDates: Record<string, string[]>
  professionalOverrideDatesByLocation: Record<string, Record<string, string[]>>
  professionalOverrideOnlyAtLocation: Record<string, string[]>
  professionalRotationContext: Record<string, PublicProfessionalRotationEntry>
}

export type CampaignLinkMatrix = {
  locations: CampaignLinkLocationOption[]
  professionals: CampaignLinkOption[]
  services: CampaignLinkServiceOption[]
  /** Serviços exclusivos de campanha — não exigem vínculo em professional_services */
  campaignServices: CampaignLinkServiceOption[]
  locationProfessionals: Record<string, string[]>
  links: ProfessionalServiceLinkRow[]
  scheduleAvailability: CampaignScheduleAvailability
  /** Slugs legíveis para montar URLs de campanha */
  slugRegistry: ScheduleSlugRegistry
  /** Unidades com redirecionamento publico — excluidas dos links internos */
  redirectOnlyLocations: CampaignLinkLocationOption[]
}

type ScheduleRow = { professional_id: string; location_id: string | null }

/** Mesma regra da página pública `/{slug}/schedule`. */
export function buildLocationProfessionalsMap(input: {
  workingScheduleRows: ScheduleRow[]
  activeLocationIds: Set<string>
  overrideLocationProfessionals: Record<string, string[]>
}): Record<string, string[]> {
  const { workingScheduleRows, activeLocationIds, overrideLocationProfessionals } = input

  const locationSpecificRows =
    activeLocationIds.size > 0
      ? workingScheduleRows.filter(
          (r) => r.location_id != null && activeLocationIds.has(r.location_id),
        )
      : workingScheduleRows

  const profIdsWithRecurringSchedule = new Set(
    workingScheduleRows
      .filter(
        (r) =>
          r.location_id == null ||
          (r.location_id != null && activeLocationIds.has(r.location_id)),
      )
      .map((r) => r.professional_id),
  )

  const profsWithLocationSchedule = new Set(
    locationSpecificRows.map((r) => r.professional_id),
  )
  const globalOnlyProfIds = [...profIdsWithRecurringSchedule].filter(
    (id) => !profsWithLocationSchedule.has(id),
  )

  const locationProfessionals: Record<string, string[]> = {}
  for (const row of locationSpecificRows) {
    if (!row.location_id) continue
    if (!locationProfessionals[row.location_id]) locationProfessionals[row.location_id] = []
    if (!locationProfessionals[row.location_id].includes(row.professional_id)) {
      locationProfessionals[row.location_id].push(row.professional_id)
    }
  }

  for (const locId of activeLocationIds) {
    for (const profId of globalOnlyProfIds) {
      if (!locationProfessionals[locId]) locationProfessionals[locId] = []
      if (!locationProfessionals[locId].includes(profId)) {
        locationProfessionals[locId].push(profId)
      }
    }
  }

  for (const [locId, profIds] of Object.entries(overrideLocationProfessionals)) {
    if (!activeLocationIds.has(locId)) continue
    if (!locationProfessionals[locId]) locationProfessionals[locId] = []
    for (const profId of profIds) {
      if (!locationProfessionals[locId].includes(profId)) {
        locationProfessionals[locId].push(profId)
      }
    }
  }

  return locationProfessionals
}

export function getProfessionalIdsWithSchedule(input: {
  workingScheduleRows: ScheduleRow[]
  activeLocationIds: Set<string>
  overrideLocationProfessionals: Record<string, string[]>
}): Set<string> {
  const { workingScheduleRows, activeLocationIds, overrideLocationProfessionals } = input

  const profIdsWithRecurringSchedule = new Set(
    workingScheduleRows
      .filter(
        (r) =>
          r.location_id == null ||
          (r.location_id != null && activeLocationIds.has(r.location_id)),
      )
      .map((r) => r.professional_id),
  )

  const profIdsWithOverrideOnly = new Set(
    Object.values(overrideLocationProfessionals).flat(),
  )

  return new Set([...profIdsWithRecurringSchedule, ...profIdsWithOverrideOnly])
}

export function filterCampaignLocations(
  matrix: CampaignLinkMatrix,
  professionalId?: string | null,
): CampaignLinkLocationOption[] {
  const withSchedule = matrix.locations.filter(
    (loc) => (matrix.locationProfessionals[loc.id]?.length ?? 0) > 0,
  )
  if (!professionalId) return withSchedule
  return withSchedule.filter((loc) =>
    (matrix.locationProfessionals[loc.id] ?? []).includes(professionalId),
  )
}

export function filterCampaignServices(
  matrix: CampaignLinkMatrix,
  professionalId: string | null,
  locationId: string | null,
): CampaignLinkServiceOption[] {
  return matrix.services
    .filter((svc) => {
      if (!isServiceAvailableAtLocation(svc, locationId)) return false

      if (professionalId) {
        return isProfessionalLinkedToServiceAtLocation(
          professionalId,
          svc.id,
          locationId,
          matrix.links,
        )
      }

      const candidateProfIds = locationId
        ? (matrix.locationProfessionals[locationId] ?? [])
        : matrix.professionals.map((p) => p.id)

      return candidateProfIds.some((pid) =>
        isProfessionalLinkedToServiceAtLocation(pid, svc.id, locationId, matrix.links),
      )
    })
}

export function isCampaignOnlyServiceId(matrix: CampaignLinkMatrix, serviceId: string): boolean {
  return matrix.campaignServices.some((s) => s.id === serviceId)
}

/** Serviços exclusivos de campanha — só valida unidade, sem vínculo profissional↔serviço */
export function filterCampaignOnlyServices(
  matrix: CampaignLinkMatrix,
  professionalId: string | null,
  locationId: string | null,
): CampaignLinkServiceOption[] {
  return matrix.campaignServices.filter((svc) => {
    if (!isServiceAvailableAtLocation(svc, locationId)) return false

    if (professionalId) {
      if (locationId) {
        return (matrix.locationProfessionals[locationId] ?? []).includes(professionalId)
      }
      return matrix.professionals.some((p) => p.id === professionalId)
    }

    if (locationId) {
      return (matrix.locationProfessionals[locationId] ?? []).length > 0
    }

    return matrix.campaignServices.length > 0
  })
}

function locationCityLabel(city: string | null, state: string | null): string | null {
  const c = city?.trim()
  const s = state?.trim()
  if (c && s) return `${c} - ${s}`
  if (c) return c
  return null
}

/** Rótulo do select de unidade — inclui cidade para nomes duplicados. */
export function formatCampaignLocationSelectLabel(location: CampaignLinkLocationOption): string {
  const city = locationCityLabel(location.address_city, location.address_state)
  if (city) return `${location.name} — ${city}`
  return location.name
}

function formatCampaignServicePrice(cents: number): string {
  return (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

/** Rótulo do select — distingue serviços com o mesmo nome. */
export function formatCampaignServiceSelectLabel(
  service: CampaignLinkServiceOption,
  locations: CampaignLinkLocationOption[],
  selectedLocationId?: string | null,
): string {
  const meta: string[] = [`${service.duration_min} min`]

  if (service.price_cents !== null) {
    meta.push(formatCampaignServicePrice(service.price_cents))
  }

  if (!selectedLocationId) {
    const locIds = service.location_ids.filter(Boolean)

    if (locIds.length === 1) {
      const loc = locations.find((l) => l.id === locIds[0])
      if (loc) meta.push(formatCampaignLocationSelectLabel(loc))
    } else if (locIds.length > 1) {
      const names = locIds
        .map((id) => locations.find((l) => l.id === id))
        .filter((l): l is CampaignLinkLocationOption => Boolean(l))
        .map((l) => formatCampaignLocationSelectLabel(l))
      if (names.length > 0) meta.push(names.join(', '))
    }
  }

  return `${service.name} — ${meta.join(' · ')}`
}

export function buildProfessionalOverrideOnlyAtLocation(input: {
  workingScheduleRows: ScheduleRow[]
  activeLocationIds: Set<string>
  overrideDatesByLocation: Record<string, Record<string, string[]>>
}): Record<string, string[]> {
  const locationSpecificRows = input.workingScheduleRows.filter(
    (r) => r.location_id != null && input.activeLocationIds.has(r.location_id),
  )

  const profsWithRecurringAtLocation = new Map<string, Set<string>>()
  for (const row of locationSpecificRows) {
    if (!row.location_id) continue
    if (!profsWithRecurringAtLocation.has(row.location_id)) {
      profsWithRecurringAtLocation.set(row.location_id, new Set())
    }
    profsWithRecurringAtLocation.get(row.location_id)!.add(row.professional_id)
  }

  const professionalOverrideOnlyAtLocation: Record<string, string[]> = {}
  for (const [locId, profMap] of Object.entries(input.overrideDatesByLocation)) {
    for (const profId of Object.keys(profMap)) {
      const hasRecurringAtLoc = profsWithRecurringAtLocation.get(locId)?.has(profId)
      if (!hasRecurringAtLoc) {
        if (!professionalOverrideOnlyAtLocation[locId]) professionalOverrideOnlyAtLocation[locId] = []
        professionalOverrideOnlyAtLocation[locId].push(profId)
      }
    }
  }

  return professionalOverrideOnlyAtLocation
}

type ScheduleDayRow = {
  professional_id: string
  location_id: string | null
  day_of_week: number
}

export function buildWorkingWeekdaysFromScheduleRows(rows: ScheduleDayRow[]): {
  global: Record<string, number[]>
  byLocation: Record<string, Record<string, number[]>>
} {
  const globalSets: Record<string, Set<number>> = {}
  const locationSets: Record<string, Record<string, Set<number>>> = {}

  for (const row of rows) {
    if (row.location_id == null) {
      if (!globalSets[row.professional_id]) globalSets[row.professional_id] = new Set()
      globalSets[row.professional_id].add(row.day_of_week)
      continue
    }
    if (!locationSets[row.location_id]) locationSets[row.location_id] = {}
    if (!locationSets[row.location_id][row.professional_id]) {
      locationSets[row.location_id][row.professional_id] = new Set()
    }
    locationSets[row.location_id][row.professional_id].add(row.day_of_week)
  }

  const global = Object.fromEntries(
    Object.entries(globalSets).map(([id, days]) => [id, [...days].sort((a, b) => a - b)]),
  )
  const byLocation = Object.fromEntries(
    Object.entries(locationSets).map(([locId, profMap]) => [
      locId,
      Object.fromEntries(
        Object.entries(profMap).map(([profId, days]) => [
          profId,
          [...days].sort((a, b) => a - b),
        ]),
      ),
    ]),
  )

  return { global, byLocation }
}

function closedWeekdaysFromWorking(working: number[] | undefined): number[] | null {
  if (!working || working.length === 0) return null
  return [0, 1, 2, 3, 4, 5, 6].filter((d) => !working.includes(d))
}

function resolveCampaignClosedWeekdays(
  matrix: CampaignLinkMatrix,
  professionalId: string,
  locationId: string | null,
): number[] {
  const availability = matrix.scheduleAvailability

  if (locationId) {
    const locWorking =
      availability.locationProfessionalWorkingWeekdays[locationId]?.[professionalId]
    const fromLocWorking = closedWeekdaysFromWorking(locWorking)
    if (fromLocWorking) return fromLocWorking

    const globalWorking = availability.professionalWorkingWeekdays[professionalId]
    const fromGlobalWorking = closedWeekdaysFromWorking(globalWorking)
    if (fromGlobalWorking) return fromGlobalWorking

    const locClosed = availability.locationProfessionalClosedWeekdays[locationId]
    if (locClosed && professionalId in locClosed) {
      return locClosed[professionalId]!
    }
  } else {
    const globalWorking = availability.professionalWorkingWeekdays[professionalId]
    const fromGlobalWorking = closedWeekdaysFromWorking(globalWorking)
    if (fromGlobalWorking) return fromGlobalWorking

    const unionWorking = new Set<number>()
    for (const loc of matrix.locations) {
      if (!(matrix.locationProfessionals[loc.id] ?? []).includes(professionalId)) continue
      const locWorking =
        availability.locationProfessionalWorkingWeekdays[loc.id]?.[professionalId]
      if (locWorking && locWorking.length > 0) {
        for (const d of locWorking) unionWorking.add(d)
      }
    }
    if (unionWorking.size > 0) {
      return [0, 1, 2, 3, 4, 5, 6].filter((d) => !unionWorking.has(d))
    }
  }

  return availability.professionalClosedWeekdays[professionalId] ?? []
}

function resolveCampaignOverrideDates(
  availability: CampaignScheduleAvailability,
  professionalId: string,
  locationId: string | null,
): string[] {
  if (locationId && availability.professionalOverrideDatesByLocation[locationId]?.[professionalId]) {
    return availability.professionalOverrideDatesByLocation[locationId][professionalId]!
  }
  return availability.professionalOverrideDates[professionalId] ?? []
}

function isCampaignOverrideOnlyAtLocation(
  availability: CampaignScheduleAvailability,
  professionalId: string,
  locationId: string | null,
): boolean {
  if (!locationId) return false
  return (availability.professionalOverrideOnlyAtLocation[locationId] ?? []).includes(
    professionalId,
  )
}

/** Datas futuras em que o profissional pode atender (mesma regra do agendamento público). */
export function filterCampaignSelectableDates(
  matrix: CampaignLinkMatrix,
  professionalId: string | null,
  locationId: string | null,
): string[] {
  if (!professionalId) return []

  const availability = matrix.scheduleAvailability
  const closedWeekdays = resolveCampaignClosedWeekdays(matrix, professionalId, locationId)
  const overrideDates = resolveCampaignOverrideDates(availability, professionalId, locationId)
  const overrideOnlyMode = isCampaignOverrideOnlyAtLocation(
    availability,
    professionalId,
    locationId,
  )

  const rotationEntry = availability.professionalRotationContext[professionalId]
  const rotation: ProfessionalRotationContext | undefined =
    rotationEntry && rotationEntry.rows.length > 0
      ? {
          rows: rotationEntry.rows,
          anchorYmd: rotationEntry.anchorYmd,
          locationId,
        }
      : undefined

  return listSelectableBookingDays({
    closedWeekdays,
    overrideDates,
    overrideOnlyMode,
    horizonDays: 90,
    maxResults: 60,
    rotation,
  })
}

export function filterCampaignProfessionals(
  matrix: CampaignLinkMatrix,
  locationId: string | null,
  serviceId: string | null,
): CampaignLinkOption[] {
  const isCampaignService = serviceId ? isCampaignOnlyServiceId(matrix, serviceId) : false

  return matrix.professionals.filter((prof) => {
    if (locationId && !(matrix.locationProfessionals[locationId] ?? []).includes(prof.id)) {
      return false
    }
    if (
      serviceId &&
      !isCampaignService &&
      !isProfessionalLinkedToServiceAtLocation(prof.id, serviceId, locationId, matrix.links)
    ) {
      return false
    }
    return true
  })
}

export function resolveValidatedCampaignSelection(
  matrix: CampaignLinkMatrix,
  raw: {
    professionalId?: string | null
    locationId?: string | null
    serviceId?: string | null
  },
): { professionalId?: string; locationId?: string; serviceId?: string } {
  const allServices = [...matrix.services, ...matrix.campaignServices]
  return validatePublicSchedulePrefill({
    raw: {
      professionalId: raw.professionalId ?? undefined,
      locationId: raw.locationId ?? undefined,
      serviceId: raw.serviceId ?? undefined,
    },
    professionalIds: new Set(matrix.professionals.map((p) => p.id)),
    locationIds: new Set(matrix.locations.map((l) => l.id)),
    serviceIds: new Set(allServices.map((s) => s.id)),
    campaignServiceIds: new Set(matrix.campaignServices.map((s) => s.id)),
    locationProfessionals: matrix.locationProfessionals,
    links: matrix.links,
    services: allServices,
  })
}

export function isCampaignSelectionBookable(
  matrix: CampaignLinkMatrix,
  raw: {
    professionalId?: string | null
    locationId?: string | null
    serviceId?: string | null
    preferredDate?: string | null
  },
): boolean {
  const validated = resolveValidatedCampaignSelection(matrix, raw)
  const profId = raw.professionalId?.trim() || null
  const locId = raw.locationId?.trim() || null
  const svcId = raw.serviceId?.trim() || null
  const date = raw.preferredDate?.trim() || null

  if (profId && validated.professionalId !== profId) return false
  if (locId && validated.locationId !== locId) return false
  if (svcId && validated.serviceId !== svcId) return false

  if (date) {
    if (!profId) return false
    const allowed = filterCampaignSelectableDates(matrix, profId, locId)
    if (!allowed.includes(date)) return false
  }

  if (profId) {
    if (!matrix.professionals.some((p) => p.id === profId)) return false
    if (locId && !(matrix.locationProfessionals[locId] ?? []).includes(profId)) return false
    if (
      svcId &&
      !isCampaignOnlyServiceId(matrix, svcId) &&
      !isProfessionalLinkedToServiceAtLocation(profId, svcId, locId, matrix.links)
    ) {
      const allServices = [...matrix.services, ...matrix.campaignServices]
      const svc = allServices.find((s) => s.id === svcId)
      if (
        locId &&
        svc &&
        isServiceAvailableAtLocation(svc, locId) &&
        (matrix.locationProfessionals[locId] ?? []).includes(profId)
      ) {
        // Serviço promocional / por unidade escolhido no link de campanha
      } else {
        return false
      }
    }
    return true
  }

  return false
}
