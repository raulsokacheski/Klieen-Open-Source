import type { ScheduleOverrideDTO } from '@/lib/actions/schedule-overrides'
import type { PublicProfessionalRotationEntry } from '@/lib/actions/professionals'
import {
  isAppointmentWithinWorkingRanges,
  resolveWorkingRangesForManualBooking,
} from '@/lib/booking/manual-schedule-hours'
import { isNonWorkingConfiguredDay } from '@/lib/booking/manual-schedule-other-location'
import { resolveManualBookingLocationId } from '@/lib/booking/manual-schedule-location'
import { resolveProfessionalClosedWeekdays } from '@/lib/booking/closed-weekdays'

const DEFAULT_DURATION_MIN = 30

type LocationRef = { id: string; is_main?: boolean }

/**
 * Mensagem para window.confirm antes de abrir "Nova consulta" com horário da grade.
 * null = horário ok (ou dados insuficientes para checar) — abre sem confirmar.
 */
export function getOutsideHoursConfirmMessage(params: {
  isoDate: string
  preferredTime: string
  professionalId: string | null | undefined
  locations: LocationRef[]
  locationProfessionals: Record<string, string[]>
  locationSchedules: Record<string, { closedWeekdays: number[]; closedDates: { date: string }[] }>
  businessClosedWeekdays: number[]
  businessClosedDates: { date: string }[]
  professionalClosedWeekdays: Record<string, number[]>
  locationProfessionalClosedWeekdays: Record<string, Record<string, number[]>>
  professionalRotationContext: Record<string, PublicProfessionalRotationEntry>
  scheduleOverrides: ScheduleOverrideDTO[]
  durationMin?: number
}): string | null {
  const professionalId = params.professionalId?.trim() ?? ''
  const preferredTime = params.preferredTime.trim().slice(0, 5)
  const isoDate = params.isoDate.slice(0, 10)
  if (!professionalId || !/^\d{2}:\d{2}$/.test(preferredTime) || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) {
    return null
  }

  const locationId = resolveManualBookingLocationId({
    locations: params.locations,
    locationProfessionals: params.locationProfessionals,
    professionalId,
  })
  if (!locationId) return null

  const locationSchedule = params.locationSchedules[locationId]
  const closedWeekdays = resolveProfessionalClosedWeekdays({
    professionalId,
    businessClosedWeekdays: locationSchedule?.closedWeekdays ?? params.businessClosedWeekdays,
    professionalClosedWeekdays: params.professionalClosedWeekdays,
    locationProfessionalClosedWeekdays: params.locationProfessionalClosedWeekdays,
    locationId,
  })
  const closedDates = locationSchedule?.closedDates ?? params.businessClosedDates

  const rotationEntry = params.professionalRotationContext[professionalId]
  const rotation =
    rotationEntry && rotationEntry.rows.length > 0
      ? {
          rows: rotationEntry.rows,
          anchorYmd: rotationEntry.anchorYmd,
          locationId,
        }
      : undefined

  const nonWorking = isNonWorkingConfiguredDay(isoDate, closedWeekdays, closedDates, rotation, {
    professionalId,
    locationId,
    scheduleOverrides: params.scheduleOverrides,
  })

  if (nonWorking) {
    return `${preferredTime} está em um dia sem agenda configurada nesta unidade. Deseja continuar mesmo assim?`
  }

  const ranges = resolveWorkingRangesForManualBooking({
    selectedDate: isoDate,
    selectedLocationId: locationId,
    professionalId,
    scheduleRows: rotationEntry?.rows ?? [],
    anchorYmd: rotationEntry?.anchorYmd ?? null,
    scheduleOverrides: params.scheduleOverrides,
  })

  // Sem ranges do profissional: ainda assim avisa — a grade do dia pode vir do
  // horário do negócio; o fluxo principal usa getAvailableSlots no calendário.
  if (ranges.length === 0) {
    return `${preferredTime} pode estar fora do expediente configurado neste dia. Deseja continuar mesmo assim?`
  }

  const durationMin = Math.max(1, params.durationMin ?? DEFAULT_DURATION_MIN)
  if (isAppointmentWithinWorkingRanges(preferredTime, durationMin, ranges)) {
    return null
  }

  return `${preferredTime} não está na grade de horários disponíveis neste dia. Deseja continuar mesmo assim?`
}
