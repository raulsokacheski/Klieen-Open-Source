import 'server-only'

import { createAdminClient } from '@/lib/db-client/admin'

export type PatientActivityEventType =
  | 'patient_registered'
  | 'patient_edited'
  | 'patient_merged'
  | 'booking_created'
  | 'booking_status_changed'
  | 'booking_checked_in'

export type PatientActivityActorKind = 'user' | 'system' | 'public_patient'

export type PatientActivityBookingSource = 'public' | 'dashboard_scheduled' | 'walk_in'

export type PatientActivityRegisterSource = 'manual' | 'booking' | 'merged'

export type RecordPatientActivityEventParams = {
  businessId: string
  businessPatientId: string
  eventType: PatientActivityEventType
  summary: string
  actorKind: PatientActivityActorKind
  actorUserId?: string | null
  bookingRequestId?: string | null
  metadata?: Record<string, unknown> | null
}

const BOOKING_STATUS_LABELS: Record<string, string> = {
  pending: 'pendente',
  contacted: 'contatado',
  scheduled: 'aceito',
  cancelled: 'cancelado',
  done: 'concluído',
  late: 'atrasado',
}

const BOOKING_SOURCE_LABELS: Record<PatientActivityBookingSource, string> = {
  public: 'link público',
  dashboard_scheduled: 'agenda manual',
  walk_in: 'atender agora',
}

export function patientActivityBookingSourceLabel(
  source: string | null | undefined,
): string | null {
  if (!source) return null
  return BOOKING_SOURCE_LABELS[source as PatientActivityBookingSource] ?? source
}

export function patientActivityStatusLabel(status: string | null | undefined): string {
  if (!status) return '—'
  return BOOKING_STATUS_LABELS[status] ?? status
}

export function summaryPatientRegistered(source: PatientActivityRegisterSource): string {
  if (source === 'manual') return 'Paciente cadastrado manualmente'
  if (source === 'merged') return 'Paciente unificado (merge)'
  return 'Paciente cadastrado via agendamento'
}

export function summaryBookingCreated(source: PatientActivityBookingSource): string {
  return `Agendamento criado (${BOOKING_SOURCE_LABELS[source]})`
}

export function summaryBookingStatusChanged(from: string, to: string): string {
  return `Status: ${patientActivityStatusLabel(from)} → ${patientActivityStatusLabel(to)}`
}

/** Fire-and-forget; falhas só em console para não travar o fluxo principal. */
export async function recordPatientActivityEvent(
  params: RecordPatientActivityEventParams,
): Promise<void> {
  const summary = params.summary.trim().slice(0, 500)
  if (!params.businessId || !params.businessPatientId || !summary) return

  try {
    const admin = createAdminClient()
    const { error } = await admin.from('patient_activity_events').insert({
      business_id: params.businessId,
      business_patient_id: params.businessPatientId,
      event_type: params.eventType,
      actor_user_id: params.actorUserId ?? null,
      actor_kind: params.actorKind,
      booking_request_id: params.bookingRequestId ?? null,
      summary,
      metadata: params.metadata ?? null,
    })
    if (error) console.error('[recordPatientActivityEvent]', error.message)
  } catch (e) {
    console.error('[recordPatientActivityEvent]', e)
  }
}

export async function resolveActorDisplayName(
  actorUserId: string | null | undefined,
): Promise<string | null> {
  if (!actorUserId) return null
  try {
    const admin = createAdminClient()
    const { data } = await admin
      .from('user_profiles')
      .select('full_name')
      .eq('user_id', actorUserId)
      .maybeSingle()
    const name = (data?.full_name as string | null)?.trim()
    return name || null
  } catch {
    return null
  }
}

export function actorKindFallbackLabel(kind: PatientActivityActorKind): string {
  if (kind === 'public_patient') return 'Paciente (link público)'
  if (kind === 'system') return 'Sistema'
  return 'Usuário da equipe'
}
