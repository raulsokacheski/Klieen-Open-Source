export type ClinicalTimelineBookingMeta = {
  preferredDate: string | null
  preferredTime: string | null
  serviceName: string | null
  professionalName: string | null
  sessionEndedAt: string | null
}

export type BookingTimelineRow = {
  id: string
  preferred_date: string | null
  preferred_time: string | null
  service_name: string | null
  professional_name: string | null
  session_ended_at: string | null
}

/** Monta rótulo legível do grupo de atendimento. */
export function formatClinicalTimelineBookingLabel(
  meta: ClinicalTimelineBookingMeta,
): string {
  const parts: string[] = ['Atendimento']
  const date = meta.preferredDate?.trim()
  if (date) {
    parts.push(new Date(`${date}T12:00:00`).toLocaleDateString('pt-BR'))
  }
  const time = meta.preferredTime?.trim().slice(0, 5)
  if (time) parts.push(time)
  const service = meta.serviceName?.trim()
  if (service) parts.push(service)
  return parts.join(' · ')
}

export function mapBookingRowToMeta(row: BookingTimelineRow): ClinicalTimelineBookingMeta {
  return {
    preferredDate: row.preferred_date,
    preferredTime: row.preferred_time,
    serviceName: row.service_name,
    professionalName: row.professional_name,
    sessionEndedAt: row.session_ended_at,
  }
}
