'use client'

import { useState } from 'react'
import Link from 'next/link'
import {
  Calendar,
  ChevronDown,
  ChevronUp,
  Clock,
  MessageSquare,
  Play,
} from 'lucide-react'
import type { BookingRequest } from '@/lib/actions/booking-request'
import type { ClinicalTimelineEntry, ClinicalTimelineGroup } from '@/lib/actions/clinical-timeline'
import type { EncounterClinicalBundle, PatientProntuario } from '@/lib/actions/prontuario'
import {
  EncounterModulesBody,
  encounterHasClinicalContent,
} from '@/components/prontuario/PatientEncounterTimeline'
import { TimelineEntryRow } from './ClinicalTimelineAccordion'
import { BookingStatusBadge } from '@/app/(dashboard)/p/dashboard/paciente/BookingStatusBadge'
import {
  formatDate,
  formatSessionDurationLabel,
  formatTimeHHMM,
  stripDependentPrefix,
} from '@/app/(dashboard)/p/dashboard/paciente/patient-workspace-status'

export type ConsultationEncounterEntry = {
  prontuario: PatientProntuario
  encounter: EncounterClinicalBundle
}

type ConsultationCardProps = {
  booking: BookingRequest
  group: ClinicalTimelineGroup | null
  encounterEntries: ConsultationEncounterEntry[]
  readOnly: boolean
  defaultExpanded?: boolean
  loadingItemId: string | null
  onOpenEntry: (entry: ClinicalTimelineEntry) => void
  patientPhone: string
  patientName: string
  businessId: string
  businessPatientId?: string | null
  contactPhoneAvailable?: boolean
}

function countEntries(items: ClinicalTimelineEntry[]): number {
  return items.reduce((total, item) => total + 1 + countEntries(item.addenda), 0)
}

/**
 * Um card por consulta: cabeçalho com data/serviço/profissional/status
 * + atalho para o atendimento + corpo com observação, documentos e ficha.
 */
export function ConsultationCard({
  booking,
  group,
  encounterEntries,
  readOnly,
  defaultExpanded = false,
  loadingItemId,
  onOpenEntry,
  patientPhone,
  patientName,
  businessId,
  businessPatientId,
  contactPhoneAvailable,
}: ConsultationCardProps) {
  const [expanded, setExpanded] = useState(defaultExpanded)
  const notes = stripDependentPrefix(booking.notes)
  const docCount = group ? countEntries(group.items) : 0
  const visibleEncounters = encounterEntries.filter(({ prontuario, encounter }) =>
    encounterHasClinicalContent(encounter, prontuario.schema),
  )
  const hasBody = Boolean(notes) || docCount > 0 || visibleEncounters.length > 0
  const sessionDuration = formatSessionDurationLabel(
    booking.session_started_at,
    booking.session_ended_at,
    booking.session_pause_accumulated_seconds,
  )
  const sessionInProgress =
    Boolean(booking.session_started_at) &&
    !booking.session_ended_at &&
    booking.status !== 'done'
  const sessionPaused = sessionInProgress && Boolean(booking.session_paused_at)
  const sessionPreReady = sessionPaused && Boolean(booking.pre_attendance_ready_at)
  const sessionRange =
    booking.session_started_at && booking.session_ended_at
      ? `${formatTimeHHMM(booking.session_started_at)} → ${formatTimeHHMM(booking.session_ended_at)}`
      : null
  const showAtendimentoLink =
    booking.status !== 'cancelled' && (!readOnly || sessionInProgress || booking.status === 'done')

  return (
    <section className="overflow-hidden rounded-2xl border border-outline-variant/40 bg-surface-container-lowest">
      <div className="flex w-full flex-col gap-2.5 px-3 py-3 sm:flex-row sm:items-center sm:gap-3 sm:py-2.5">
        <button
          type="button"
          onClick={() => {
            if (!hasBody) return
            setExpanded((v) => !v)
          }}
          disabled={!hasBody}
          className={`flex min-w-0 flex-1 items-center gap-3 text-left ${
            hasBody
              ? 'cursor-pointer'
              : 'cursor-default'
          }`}
        >
          {hasBody ? (
            expanded ? (
              <ChevronUp className="h-3.5 w-3.5 shrink-0 text-outline" aria-hidden />
            ) : (
              <ChevronDown className="h-3.5 w-3.5 shrink-0 text-outline" aria-hidden />
            )
          ) : (
            <span className="h-3.5 w-3.5 shrink-0" aria-hidden />
          )}
          <div className="min-w-0 flex-1">
            <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm font-semibold text-on-surface">
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5 shrink-0 text-outline" aria-hidden />
                {formatDate(booking.preferred_date)}
                {booking.preferred_time ? (
                  <span className="font-normal text-outline">
                    {booking.preferred_time.slice(0, 5)}
                  </span>
                ) : null}
              </span>
              {booking.service_name ? (
                <span className="font-normal text-on-surface-variant">
                  · {booking.service_name}
                </span>
              ) : null}
            </p>
            {booking.professional_name ? (
              <p className="truncate text-[11px] text-outline">{booking.professional_name}</p>
            ) : null}
            {sessionDuration || sessionInProgress ? (
              <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-on-surface-variant">
                <Clock className="h-3 w-3 shrink-0 text-outline" aria-hidden />
                {sessionInProgress ? (
                  <span className="font-semibold text-primary">
                    {sessionPreReady
                      ? 'Pré pronto'
                      : sessionPaused
                        ? 'Pausado'
                        : 'Em atendimento'}
                  </span>
                ) : (
                  <>
                    <span className="font-semibold tabular-nums text-on-surface">
                      {sessionDuration}
                    </span>
                    {sessionRange ? (
                      <span className="text-outline">· {sessionRange}</span>
                    ) : null}
                  </>
                )}
              </p>
            ) : null}
            {notes ? (
              <p className="mt-0.5 flex items-start gap-1 truncate text-[11px] text-on-surface-variant">
                <MessageSquare className="mt-0.5 h-3 w-3 shrink-0 text-outline" aria-hidden />
                <span className="truncate">{notes}</span>
              </p>
            ) : null}
          </div>
        </button>

        <div className="flex shrink-0 items-center justify-between gap-2 pl-7 sm:justify-end sm:pl-0">
          <div className="flex items-center gap-2">
            {docCount > 0 ? (
              <span className="rounded bg-surface-container-high px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-on-surface-variant">
                {docCount} doc{docCount === 1 ? '' : 's'}
              </span>
            ) : null}
            <BookingStatusBadge current={booking.status} />
          </div>
          {showAtendimentoLink ? (
            <Link
              href={`/p/atendimento/${booking.id}`}
              className="inline-flex h-9 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-on-surface px-3 text-xs font-semibold text-surface transition-opacity hover:opacity-90"
            >
              {sessionInProgress ? (
                <>
                  <Play className="h-3.5 w-3.5 fill-surface" aria-hidden />
                  Continuar
                </>
              ) : (
                'Ver atendimento'
              )}
            </Link>
          ) : null}
        </div>
      </div>

      {expanded && hasBody ? (
        <div className="space-y-5 border-t border-outline-variant/25 px-3 py-4">
          {notes ? (
            <p className="flex items-start gap-1.5 text-xs italic text-on-surface-variant">
              <MessageSquare className="mt-0.5 h-3 w-3 shrink-0 text-outline" aria-hidden />
              {notes}
            </p>
          ) : null}

          {docCount > 0 && group ? (
            <div>
              <p className="mb-2 text-[10px] font-bold uppercase tracking-widest text-primary/60">
                Documentos clínicos
              </p>
              <ul className="rounded border border-outline-variant/25 bg-surface-container-low px-2">
                {group.items.map((item) => (
                  <TimelineEntryRow
                    key={`${item.kind}-${item.id}`}
                    entry={item}
                    loadingItemId={loadingItemId}
                    onOpen={onOpenEntry}
                  />
                ))}
              </ul>
            </div>
          ) : null}

          {visibleEncounters.map(({ prontuario, encounter }) => (
            <div key={prontuario.schema_id}>
              <p className="mb-2 text-[10px] font-bold uppercase tracking-widest text-primary/60">
                Ficha customizada · {prontuario.schema.name}
              </p>
              <div className="space-y-4">
                <EncounterModulesBody
                  encounter={encounter}
                  schema={prontuario.schema}
                  patientPhone={patientPhone}
                  patientName={patientName}
                  businessId={businessId}
                  businessPatientId={businessPatientId}
                  contactPhoneAvailable={contactPhoneAvailable}
                  readOnly={readOnly}
                />
              </div>
            </div>
          ))}
        </div>
      ) : null}
    </section>
  )
}
