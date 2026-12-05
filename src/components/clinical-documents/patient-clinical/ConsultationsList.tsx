'use client'

import type { BookingRequest } from '@/lib/actions/booking-request'
import type { ClinicalTimelineEntry, ClinicalTimelineGroup } from '@/lib/actions/clinical-timeline'
import type { PatientProntuario } from '@/lib/actions/prontuario'
import { ConsultationCard, type ConsultationEncounterEntry } from './ConsultationCard'
import { AvulsosCard } from './AvulsosCard'

type ConsultationsListProps = {
  bookings: BookingRequest[]
  groups: ClinicalTimelineGroup[]
  modularProntuarios: PatientProntuario[]
  readOnly: boolean
  loadingItemId: string | null
  onOpenEntry: (entry: ClinicalTimelineEntry) => void
  patientPhone: string
  patientName: string
  businessId: string
  businessPatientId?: string | null
  contactPhoneAvailable?: boolean
}

/**
 * Junta três fontes independentes (agendamentos, documentos clínicos e
 * fichas customizadas por atendimento) em um card por consulta — a lista
 * mestra é `bookings`, então nenhum agendamento "desaparece" mesmo sem
 * nenhum documento vinculado.
 */
export function ConsultationsList({
  bookings,
  groups,
  modularProntuarios,
  readOnly,
  loadingItemId,
  onOpenEntry,
  patientPhone,
  patientName,
  businessId,
  businessPatientId,
  contactPhoneAvailable,
}: ConsultationsListProps) {
  const groupByBookingId = new Map(
    groups.filter((g) => g.bookingId).map((g) => [g.bookingId as string, g]),
  )
  const standaloneGroup = groups.find((g) => g.bookingId === null) ?? null

  if (bookings.length === 0 && !standaloneGroup) {
    return <p className="py-6 text-sm text-on-surface-variant">Nenhuma consulta ainda.</p>
  }

  return (
    <div className="flex flex-col gap-2">
      {bookings.map((booking, index) => {
        const encounterEntries: ConsultationEncounterEntry[] = modularProntuarios
          .map((prontuario) => ({
            prontuario,
            encounter: prontuario.encounters.find((e) => e.bookingId === booking.id),
          }))
          .filter(
            (e): e is ConsultationEncounterEntry => Boolean(e.encounter),
          )

        return (
          <ConsultationCard
            key={booking.id}
            booking={booking}
            group={groupByBookingId.get(booking.id) ?? null}
            encounterEntries={encounterEntries}
            readOnly={readOnly}
            defaultExpanded={index === 0}
            loadingItemId={loadingItemId}
            onOpenEntry={onOpenEntry}
            patientPhone={patientPhone}
            patientName={patientName}
            businessId={businessId}
            businessPatientId={businessPatientId}
            contactPhoneAvailable={contactPhoneAvailable}
          />
        )
      })}

      <AvulsosCard
        group={standaloneGroup}
        modularProntuarios={modularProntuarios}
        loadingItemId={loadingItemId}
        onOpenEntry={onOpenEntry}
        patientPhone={patientPhone}
        patientName={patientName}
        businessId={businessId}
        businessPatientId={businessPatientId}
        contactPhoneAvailable={contactPhoneAvailable}
      />
    </div>
  )
}
