import {
  buildBusinessPatientClientKey,
  buildPatientClientKey,
} from '@/lib/patients/patient-identity'

export type PatientWorkspaceBookingRef = {
  business_patient_id?: string | null
  patient_phone: string
  patient_name: string
}

/** Chave `clientid` a partir de um booking (canônico ou phone:name). */
export function clientKeyFromBooking(booking: PatientWorkspaceBookingRef): string {
  if (booking.business_patient_id) {
    return buildBusinessPatientClientKey(booking.business_patient_id)
  }
  return buildPatientClientKey(booking.patient_phone, booking.patient_name)
}

export type PatientWorkspaceUrlOptions = {
  clientKey: string
  bookingId?: string | null
  archiveProfId?: string | null
}

/** URL da página unificada do paciente. */
export function patientWorkspaceUrl(opts: PatientWorkspaceUrlOptions): string {
  const q = new URLSearchParams()
  q.set('clientid', opts.clientKey)
  if (opts.bookingId) q.set('booking', opts.bookingId)
  if (opts.archiveProfId) q.set('archiveProf', opts.archiveProfId)
  return `/p/dashboard/paciente?${q.toString()}`
}

/** URL da página unificada a partir de um booking. */
export function patientWorkspaceUrlFromBooking(
  booking: PatientWorkspaceBookingRef & { id: string },
  opts?: { archiveProfId?: string | null },
): string {
  return patientWorkspaceUrl({
    clientKey: clientKeyFromBooking(booking),
    bookingId: booking.id,
    archiveProfId: opts?.archiveProfId,
  })
}

/** Tela de atendimento da consulta. Se a sessão ainda não começou, pede confirmação do paciente. */
export function attendanceSessionUrl(bookingId: string): string {
  return `/p/atendimento/${bookingId}`
}
