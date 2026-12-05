'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  type ActiveSession,
  type BookingRequest,
} from '@/lib/actions/booking-request'
import { getClinicalEditorContext } from '@/lib/actions/clinical-editor-context'
import type { ClinicalEditorContext } from '@/lib/actions/clinical-editor-context'
import type { PatientProntuario } from '@/lib/actions/prontuario'
import type { PatientNotificationLogEntry } from '@/lib/actions/patient-notifications'
import type { PatientActivityTimelineEntry } from '@/lib/actions/patient-activity'
import type { PatientPrefillInput } from '@/lib/clinical-documents/mappers/patient-prefill'
import type { CheckoutReturnReminderOptions } from '@/lib/actions/return-reminders'
import { isClinicalSchemaKind } from '@/lib/clinical-documents/types/clinical-schema-config'
import { UnifyPatientModal } from '@/components/patients/UnifyPatientModal'
import type { WalkInFormOptions } from '@/components/walk-in/WalkInSessionLauncher'
import { PatientNotificationLogPanel } from '@/app/(dashboard)/p/dashboard/patients/PatientNotificationLogPanel'
import { PatientActivityTimelinePanel } from '@/app/(dashboard)/p/dashboard/patients/PatientActivityTimelinePanel'
import { PatientConsultationsPanel } from '@/components/clinical-documents/patient-clinical/PatientConsultationsPanel'
import { SessionPanel } from '@/app/(dashboard)/p/dashboard/session/SessionPageClient'
import { useLinkedDelegationNav } from '@/app/(dashboard)/LinkedDelegationNavContext'
import { useProfessionalFilter } from '@/app/(dashboard)/ProfessionalFilterContext'
import { normalizePatientNameForKey } from '@/lib/patients/normalize-patient-name'
import { isBookingPaused } from '@/lib/booking/booking-waiting-state'
import { formatCPF } from '@/lib/validation/br-format'
import type { ClientRecord } from '@/app/(dashboard)/p/dashboard/patients/patient-client-types'
import { PatientIdentityHeader } from './PatientIdentityHeader'
import { PatientPersonalInfoSection } from './PatientPersonalInfoSection'

export type PatientWorkspaceClientProps = {
  client: ClientRecord
  focusBooking: BookingRequest | null
  returnReminderOptions: CheckoutReturnReminderOptions
  prontuarios: PatientProntuario[]
  businessId: string
  notificationEntries: PatientNotificationLogEntry[]
  activityEntries: PatientActivityTimelineEntry[]
  walkInFormOptions: WalkInFormOptions
  activeSession: ActiveSession | null
  patientsBasePath: string
  readOnly?: boolean
  clinicalEditorContext?: ClinicalEditorContext | null
  scopeProfessionalId?: string | null
  clinicalPatientPrefill?: PatientPrefillInput | null
  archiveProfId?: string | null
}

type WorkspaceTab = 'consultas' | 'historico' | 'avisos'

const TABS: { id: WorkspaceTab; label: string }[] = [
  { id: 'consultas', label: 'Consultas' },
  { id: 'historico', label: 'Histórico' },
  { id: 'avisos', label: 'Avisos' },
]

/** Página unificada: paciente + atendimento em uma composição. */
export function PatientWorkspaceClient({
  client,
  focusBooking,
  returnReminderOptions,
  prontuarios,
  businessId,
  notificationEntries,
  activityEntries,
  walkInFormOptions,
  activeSession,
  patientsBasePath,
  readOnly = false,
  clinicalEditorContext = null,
  scopeProfessionalId = null,
  clinicalPatientPrefill = null,
  archiveProfId: _archiveProfId = null,
}: PatientWorkspaceClientProps) {
  const router = useRouter()
  const { isTempProfessional } = useLinkedDelegationNav()
  const { selectedProfId, lockedProfId, professionals } = useProfessionalFilter()
  const effectiveClinicalProfId =
    scopeProfessionalId ?? selectedProfId ?? lockedProfId ?? professionals[0]?.id ?? null
  const [unifyOpen, setUnifyOpen] = useState(false)
  const [tab, setTab] = useState<WorkspaceTab>('consultas')
  const [clinicalEditorActive, setClinicalEditorActive] = useState(false)

  // Contexto de edição clínica resolvido de forma assíncrona (depende do
  // profissional ativo no filtro). Só é buscado quando o contexto recebido
  // via props não corresponde mais ao profissional selecionado.
  const [fetchedClinicalContext, setFetchedClinicalContext] =
    useState<ClinicalEditorContext | null>(null)
  const [fetchedForProfId, setFetchedForProfId] = useState<string | null>(null)

  const patientNameKey = normalizePatientNameForKey(client.name)
  const activeBelongsToPatient = Boolean(
    activeSession &&
      (client.bookings.some((b) => b.id === activeSession.id) ||
        normalizePatientNameForKey(activeSession.patient_name) === patientNameKey),
  )
  const pausedBooking = client.bookings.find((b) => isBookingPaused(b)) ?? null
  const continueSessionId = activeBelongsToPatient
    ? activeSession!.id
    : pausedBooking?.id ?? null

  const fallbackBooking =
    focusBooking ??
    (continueSessionId
      ? client.bookings.find((b) => b.id === continueSessionId) ?? null
      : client.lastBooking)

  // Estado local otimista (checkin/início/fim de sessão, mudança de status),
  // ressincronizado sempre que o agendamento de referência muda de
  // identidade (nova busca no servidor). Ajuste feito durante a
  // renderização (padrão recomendado pelo React) em vez de em um efeito,
  // evitando o "flash" de um render extra.
  const [syncedBooking, setSyncedBooking] = useState(fallbackBooking)
  const [focusStatus, setFocusStatus] = useState(fallbackBooking?.status ?? 'pending')
  const [checkedInAt, setCheckedInAt] = useState(fallbackBooking?.checked_in_at ?? null)
  const [sessionStartedAt, setSessionStartedAt] = useState(
    fallbackBooking?.session_started_at ?? null,
  )
  const [sessionEndedAt, setSessionEndedAt] = useState(fallbackBooking?.session_ended_at ?? null)

  if (syncedBooking !== fallbackBooking) {
    setSyncedBooking(fallbackBooking)
    setFocusStatus(fallbackBooking?.status ?? 'pending')
    setCheckedInAt(fallbackBooking?.checked_in_at ?? null)
    setSessionStartedAt(fallbackBooking?.session_started_at ?? null)
    setSessionEndedAt(fallbackBooking?.session_ended_at ?? null)
  }

  const resolvedClinicalContext =
    !effectiveClinicalProfId
      ? null
      : clinicalEditorContext?.professionalId === effectiveClinicalProfId
        ? clinicalEditorContext
        : fetchedForProfId === effectiveClinicalProfId
          ? fetchedClinicalContext
          : null

  const focusLocationId = fallbackBooking?.location_id ?? null

  useEffect(() => {
    if (!effectiveClinicalProfId) return
    if (clinicalEditorContext?.professionalId === effectiveClinicalProfId) return
    let cancelled = false
    void getClinicalEditorContext(effectiveClinicalProfId, {
      locationId: focusLocationId,
    }).then((result) => {
      if (cancelled) return
      setFetchedClinicalContext(result.context ?? null)
      setFetchedForProfId(effectiveClinicalProfId)
    })
    return () => {
      cancelled = true
    }
  }, [
    businessId,
    clinicalEditorContext,
    effectiveClinicalProfId,
    focusLocationId,
  ])

  const modularProntuarios = useMemo(
    () => prontuarios.filter((p) => !isClinicalSchemaKind(p.schema.schema_kind)),
    [prontuarios],
  )

  const contactPhoneAvailable = client.phone.trim()
    ? client.lastBooking?.contact_phone_available !== false
    : false

  const selected = fallbackBooking

  const canStartSession =
    selected && focusStatus !== 'cancelled' && focusStatus !== 'done' && !sessionEndedAt
  // Barra só no fluxo ativo (check-in / em andamento). Sessão encerrada:
  // duração fica no card da consulta correspondente, não no topo da página.
  const sessionInProgress = Boolean(sessionStartedAt && !sessionEndedAt && focusStatus !== 'done')
  const showSessionBar = Boolean(selected && (canStartSession || sessionInProgress))

  return (
    <div className="mx-auto w-full max-w-5xl pb-12">
      {!clinicalEditorActive ? (
        <>
          {showSessionBar && selected && !readOnly ? (
            <div className="mb-3">
              <SessionPanel
                bookingId={selected.id}
                billingRequest={selected}
                patientName={client.name}
                requestId={selected.id}
                preferredDate={selected.preferred_date ?? null}
                checkedInAt={checkedInAt}
                sessionStartedAt={sessionStartedAt}
                sessionEndedAt={sessionEndedAt}
                bookingStatus={focusStatus}
                returnReminderOptions={returnReminderOptions}
                onCheckedIn={() => {
                  setCheckedInAt(new Date().toISOString())
                  router.refresh()
                }}
                onSessionStarted={() => {
                  setSessionStartedAt(new Date().toISOString())
                  setSessionEndedAt(null)
                  router.push(`/p/atendimento/${selected.id}`)
                }}
                onSessionEnded={() => {
                  setSessionEndedAt(new Date().toISOString())
                  router.refresh()
                }}
                onStatusChange={setFocusStatus}
                onBillingCharged={() => undefined}
                onBillingSaved={() => router.refresh()}
              />
            </div>
          ) : null}

          <PatientIdentityHeader
            client={client}
            readOnly={readOnly}
            patientsBasePath={patientsBasePath}
            continueSessionId={continueSessionId}
            startBooking={
              continueSessionId || !canStartSession || !selected
                ? null
                : {
                    id: selected.id,
                    preferredDate: selected.preferred_date,
                    preferredTime: selected.preferred_time,
                    serviceName: selected.service_name,
                  }
            }
            walkInFormOptions={walkInFormOptions}
            activeSession={activeSession}
            isTempProfessional={isTempProfessional}
            onUnifyClick={() => setUnifyOpen(true)}
          />

          <PatientPersonalInfoSection
            prontuarios={modularProntuarios}
            patientPhone={client.phone}
            patientName={client.name}
            businessPatientId={client.businessPatientId}
            contactPhoneAvailable={contactPhoneAvailable}
            readOnly={readOnly}
          />

          {unifyOpen && client.businessPatientId ? (
            <UnifyPatientModal
              source={{
                id: client.businessPatientId,
                name: client.name,
                phone: client.phone,
                cpfDigits: client.cpfDigits,
                bookingCount: client.totalBookings,
              }}
              professionalId={effectiveClinicalProfId}
              onClose={() => setUnifyOpen(false)}
            />
          ) : null}

          <nav
            className="mt-5 flex gap-1 border-b border-outline-variant/40"
            aria-label="Seções do paciente"
          >
            {TABS.filter(
              (t) => (t.id !== 'avisos' && t.id !== 'historico') || !readOnly,
            ).map((t) => {
              const active = tab === t.id
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`cursor-pointer border-b-2 px-3 py-2.5 text-sm font-semibold transition-colors ${
                    active
                      ? 'border-primary text-primary'
                      : 'border-transparent text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  {t.label}
                </button>
              )
            })}
          </nav>
        </>
      ) : null}

      <div className={clinicalEditorActive ? undefined : 'pt-4'}>
        {tab === 'consultas' || clinicalEditorActive ? (
          !client.businessPatientId ? (
            <p className="py-6 text-sm text-on-surface-variant">
              Cadastro sem vínculo canônico — documentos clínicos indisponíveis.
            </p>
          ) : resolvedClinicalContext && effectiveClinicalProfId ? (
            <PatientConsultationsPanel
              businessId={businessId}
              businessPatientId={client.businessPatientId}
              professionalId={effectiveClinicalProfId}
              patient={
                clinicalPatientPrefill ?? {
                  fullName: client.name,
                  phone: client.phone,
                  cpf: client.cpfDigits ? formatCPF(client.cpfDigits) : null,
                  city: client.city,
                }
              }
              patientPhone={client.phone}
              patientName={client.name}
              bookings={client.bookings}
              modularProntuarios={modularProntuarios}
              contactPhoneAvailable={contactPhoneAvailable}
              editorContext={resolvedClinicalContext}
              isSecretariado={isTempProfessional}
              readOnly={readOnly}
              onEditorActiveChange={setClinicalEditorActive}
            />
          ) : (
            <p className="py-6 text-sm text-on-surface-variant">
              Selecione um profissional no filtro para ver documentos clínicos.
            </p>
          )
        ) : null}

        {tab === 'historico' && !readOnly && !clinicalEditorActive ? (
          <PatientActivityTimelinePanel entries={activityEntries} />
        ) : null}

        {tab === 'avisos' && !readOnly && !clinicalEditorActive ? (
          <PatientNotificationLogPanel
            patientPhone={client.phone}
            patientName={client.name}
            entries={notificationEntries}
          />
        ) : null}
      </div>
    </div>
  )
}
