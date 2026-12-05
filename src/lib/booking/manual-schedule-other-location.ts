import type { ScheduleOverrideDTO } from '@/lib/actions/schedule-overrides'
import {
  professionalHasScheduleOnDate,
  pickProfessionalScheduleRowsForScope,
  type ProfessionalScheduleDbRow,
} from '@/lib/booking/slot-generation'

export type OtherLocationOnDay = {
  locationId: string
  locationName: string
  reason: 'override' | 'recurring'
}

type LocationRef = { id: string; name: string }

export type ManualScheduleRotationContext = {
  rows: ProfessionalScheduleDbRow[]
  anchorYmd: string | null
  locationId?: string | null
}

/** Mesma regra de slots: profissional tem linha de agenda aplicável na data/unidade (inclui rotação A/B/C/D). */
export function isProfessionalScheduledOnDateAtLocation(params: {
  iso: string
  locationId: string | null | undefined
  closedWeekdays: number[]
  scheduleRows: ProfessionalScheduleDbRow[]
  anchorYmd: string | null
}): boolean {
  const dateIso = params.iso.slice(0, 10)
  const dow = new Date(`${dateIso}T00:00:00`).getDay()

  if (params.scheduleRows.length > 0) {
    const scoped = pickProfessionalScheduleRowsForScope(
      params.scheduleRows,
      params.locationId ?? null,
    )
    if (scoped.length === 0) {
      return !params.closedWeekdays.includes(dow)
    }
    const dayRows = scoped.filter((r) => r.day_of_week === dow)
    if (dayRows.length === 0) {
      return false
    }
    return professionalHasScheduleOnDate(
      params.scheduleRows,
      params.locationId ?? null,
      params.anchorYmd,
      dateIso,
    )
  }

  return !params.closedWeekdays.includes(dow)
}

/** Dia sem agenda útil na unidade/profissional (fechado semanal ou semana fora do roteiro). */
export function isNonWorkingConfiguredDay(
  iso: string,
  closedWeekdays: number[],
  closedDates: { date: string }[],
  rotation?: ManualScheduleRotationContext,
  overrideContext?: {
    professionalId: string
    locationId: string | null | undefined
    scheduleOverrides: ScheduleOverrideDTO[]
  },
): boolean {
  const closedDateSet = new Set(closedDates.map((item) => item.date))
  if (closedDateSet.has(iso)) return false

  if (overrideContext?.professionalId) {
    const dateIso = iso.slice(0, 10)
    const hasWorkOverride = overrideContext.scheduleOverrides.some((row) => {
      if (row.professional_id !== overrideContext.professionalId) return false
      if (String(row.override_date).slice(0, 10) !== dateIso) return false
      if (row.is_day_block) return false
      if (
        overrideContext.locationId != null &&
        row.location_id !== overrideContext.locationId
      ) {
        return false
      }
      return true
    })
    if (hasWorkOverride) return false
  }

  if (!rotation?.rows.length) {
    const [y, m, day] = iso.split('-').map(Number)
    const dow = new Date(y, m - 1, day).getDay()
    return closedWeekdays.includes(dow)
  }

  return !isProfessionalScheduledOnDateAtLocation({
    iso,
    locationId: rotation.locationId ?? null,
    closedWeekdays,
    scheduleRows: rotation.rows,
    anchorYmd: rotation.anchorYmd,
  })
}

/**
 * Unidades em que o profissional tem agenda na data (override ou recorrente),
 * excluindo a unidade selecionada para o agendamento manual.
 */
export function findOtherLocationsConfiguredOnDay(params: {
  selectedDate: string
  selectedLocationId: string
  professionalId: string
  locations: LocationRef[]
  locationProfessionals: Record<string, string[]>
  locationProfessionalClosedWeekdays: Record<string, Record<string, number[]>>
  scheduleOverrides: ScheduleOverrideDTO[]
  /** Linhas de professional_schedules + âncora — considera rotação A/B/C/D por unidade. */
  scheduleRows?: ProfessionalScheduleDbRow[]
  anchorYmd?: string | null
}): OtherLocationOnDay[] {
  const {
    selectedDate,
    selectedLocationId,
    professionalId,
    locations,
    locationProfessionals,
    locationProfessionalClosedWeekdays,
    scheduleOverrides,
    scheduleRows,
    anchorYmd = null,
  } = params

  if (!professionalId || !selectedDate || !/^\d{4}-\d{2}-\d{2}$/.test(selectedDate)) return []

  const byId = new Map<string, OtherLocationOnDay>()
  const dateIso = selectedDate.slice(0, 10)
  const dayOfWeek = new Date(`${dateIso}T00:00:00`).getDay()

  for (const row of scheduleOverrides) {
    if (row.professional_id !== professionalId) continue
    if (String(row.override_date).slice(0, 10) !== dateIso) continue
    if (row.location_id === selectedLocationId) continue
    if (row.is_day_block) continue

    const loc = locations.find((l) => l.id === row.location_id)
    if (!loc) continue
    byId.set(loc.id, { locationId: loc.id, locationName: loc.name, reason: 'override' })
  }

  if (scheduleRows && scheduleRows.length > 0) {
    const atSelected = professionalHasScheduleOnDate(
      scheduleRows,
      selectedLocationId,
      anchorYmd,
      dateIso,
    )
    if (atSelected) {
      return [...byId.values()]
    }

    for (const loc of locations) {
      if (loc.id === selectedLocationId) continue
      const profIds = locationProfessionals[loc.id] ?? []
      if (!profIds.includes(professionalId)) continue
      if (!professionalHasScheduleOnDate(scheduleRows, loc.id, anchorYmd, dateIso)) continue
      if (!byId.has(loc.id)) {
        byId.set(loc.id, { locationId: loc.id, locationName: loc.name, reason: 'recurring' })
      }
    }

    return [...byId.values()]
  }

  const closedAtSelected =
    locationProfessionalClosedWeekdays[selectedLocationId]?.[professionalId] ?? []
  const worksAtSelectedWeekday = !closedAtSelected.includes(dayOfWeek)

  if (worksAtSelectedWeekday) {
    return [...byId.values()]
  }

  for (const loc of locations) {
    if (loc.id === selectedLocationId) continue
    const profIds = locationProfessionals[loc.id] ?? []
    if (!profIds.includes(professionalId)) continue

    const closedAtLoc = locationProfessionalClosedWeekdays[loc.id]?.[professionalId] ?? []
    if (closedAtLoc.includes(dayOfWeek)) continue

    if (!byId.has(loc.id)) {
      byId.set(loc.id, { locationId: loc.id, locationName: loc.name, reason: 'recurring' })
    }
  }

  return [...byId.values()]
}

export function formatOtherLocationWarning(locations: OtherLocationOnDay[]): string {
  if (locations.length === 0) return ''
  const names = locations.map((l) => l.locationName)
  if (names.length === 1) {
    return `neste dia você tem agenda configurada na unidade ${names[0]}`
  }
  const last = names.pop()!
  return `neste dia você tem agenda configurada nas unidades ${names.join(', ')} e ${last}`
}
