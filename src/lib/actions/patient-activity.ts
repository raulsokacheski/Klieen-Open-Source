'use server'

import { createClient } from '@/lib/db-client/server'
import { createAdminClient } from '@/lib/db-client/admin'
import { resolvePatientCallerCtx } from '@/lib/actions/patient-records'
import { verifyPatientAccess } from '@/lib/patients/verify-patient-access'
import { normalizeBrazilPhoneDigits } from '@/lib/phone/normalize-brazil-phone'
import { getPatientNotificationLog } from '@/lib/actions/patient-notifications'
import {
  actorKindFallbackLabel,
  patientActivityBookingSourceLabel,
  resolveActorDisplayName,
  type PatientActivityActorKind,
  type PatientActivityEventType,
} from '@/lib/patients/patient-activity-log'

export type PatientActivityTimelineEntry = {
  id: string
  occurredAt: string
  kind: 'activity' | 'whatsapp' | 'manual_notice'
  label: string
  actorLabel: string
  detail?: string | null
  status?: 'success' | 'error' | 'skipped'
  bookingSourceLabel?: string | null
}

type ActivityRow = {
  id: string
  created_at: string
  event_type: PatientActivityEventType
  actor_user_id: string | null
  actor_kind: PatientActivityActorKind
  summary: string
  metadata: Record<string, unknown> | null
}

async function assertPatientAccess(
  patientPhone: string,
  patientName: string,
): Promise<
  | { error: string }
  | { ctx: { businessId: string; linkedProfId: string | null }; phone: string; name: string }
> {
  const ctx = await resolvePatientCallerCtx()
  if (!ctx) return { error: 'Negócio não encontrado.' }

  const phone = normalizeBrazilPhoneDigits(patientPhone)
  if (!phone) return { error: 'Telefone inválido.' }

  const name = patientName.trim()
  if (!name) return { error: 'Nome do paciente inválido.' }

  if (
    ctx.linkedProfId &&
    !(await verifyPatientAccess(ctx.businessId, ctx.linkedProfId, patientPhone, name))
  ) {
    return { error: 'Acesso negado a este paciente.' }
  }

  return { ctx, phone, name }
}

async function resolveBusinessPatientId(params: {
  businessId: string
  businessPatientId?: string | null
  phone: string
  name: string
}): Promise<string | null> {
  if (params.businessPatientId) return params.businessPatientId

  const supabase = await createClient()
  const { data } = await supabase
    .from('business_patients')
    .select('id')
    .eq('business_id', params.businessId)
    .eq('canonical_phone', params.phone)
    .ilike('canonical_name', params.name)
    .limit(1)
    .maybeSingle()

  return (data?.id as string | undefined) ?? null
}

async function fetchActivityEntries(params: {
  businessId: string
  businessPatientId: string
}): Promise<PatientActivityTimelineEntry[]> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('patient_activity_events')
    .select('id, created_at, event_type, actor_user_id, actor_kind, summary, metadata')
    .eq('business_id', params.businessId)
    .eq('business_patient_id', params.businessPatientId)
    .order('created_at', { ascending: false })
    .limit(80)

  if (error) {
    console.error('[getPatientActivityTimeline] activity', error.message)
    return []
  }

  const rows = (data ?? []) as ActivityRow[]
  const actorIds = [...new Set(rows.map((r) => r.actor_user_id).filter(Boolean))] as string[]
  const nameByUserId = new Map<string, string>()

  if (actorIds.length > 0) {
    const admin = createAdminClient()
    const { data: profiles } = await admin
      .from('user_profiles')
      .select('user_id, full_name')
      .in('user_id', actorIds)
    for (const p of profiles ?? []) {
      const uid = String(p.user_id)
      const full = (p.full_name as string | null)?.trim()
      if (full) nameByUserId.set(uid, full)
    }
  }

  return rows.map((row) => {
    const meta = row.metadata ?? {}
    const source =
      typeof meta.source === 'string'
        ? meta.source
        : typeof meta.register_source === 'string'
          ? meta.register_source
          : null
    const actorFromUser = row.actor_user_id
      ? nameByUserId.get(row.actor_user_id) ?? null
      : null

    return {
      id: `act:${row.id}`,
      occurredAt: row.created_at,
      kind: 'activity' as const,
      label: row.summary,
      actorLabel: actorFromUser ?? actorKindFallbackLabel(row.actor_kind),
      bookingSourceLabel: patientActivityBookingSourceLabel(source),
      detail: null,
    }
  })
}

export async function getPatientActivityTimeline(input: {
  patientPhone: string
  patientName: string
  businessPatientId?: string | null
}): Promise<{ error?: string; entries?: PatientActivityTimelineEntry[] }> {
  const access = await assertPatientAccess(input.patientPhone, input.patientName)
  if ('error' in access && access.error) return { error: access.error }

  const { ctx, phone, name } = access as {
    ctx: { businessId: string; linkedProfId: string | null }
    phone: string
    name: string
  }

  const businessPatientId = await resolveBusinessPatientId({
    businessId: ctx.businessId,
    businessPatientId: input.businessPatientId,
    phone,
    name,
  })

  const [activityEntries, notificationLog] = await Promise.all([
    businessPatientId
      ? fetchActivityEntries({ businessId: ctx.businessId, businessPatientId })
      : Promise.resolve([] as PatientActivityTimelineEntry[]),
    getPatientNotificationLog(phone, name),
  ])

  const noticeEntries: PatientActivityTimelineEntry[] = (notificationLog.entries ?? []).map(
    (entry) => ({
      id: entry.id,
      occurredAt: entry.occurredAt,
      kind: entry.channel === 'whatsapp' ? ('whatsapp' as const) : ('manual_notice' as const),
      label: entry.label,
      actorLabel: entry.channel === 'whatsapp' ? 'Sistema' : 'Equipe',
      detail: entry.detail ?? null,
      status: entry.status,
    }),
  )

  // Enriquece avisos manuais com created_by quando disponível
  try {
    const supabase = await createClient()
    const { data: manuals } = await supabase
      .from('patient_manual_notifications')
      .select('id, created_by')
      .eq('business_id', ctx.businessId)
      .eq('patient_phone', phone)
      .order('created_at', { ascending: false })
      .limit(50)

    const byId = new Map(
      (manuals ?? []).map((m) => [String(m.id), (m.created_by as string | null) ?? null]),
    )
    const actorIds = [...new Set([...byId.values()].filter(Boolean))] as string[]
    const names = new Map<string, string>()
    await Promise.all(
      actorIds.map(async (uid) => {
        const n = await resolveActorDisplayName(uid)
        if (n) names.set(uid, n)
      }),
    )

    for (const entry of noticeEntries) {
      if (entry.kind !== 'manual_notice') continue
      const rawId = entry.id.startsWith('manual:') ? entry.id.slice('manual:'.length) : entry.id
      const uid = byId.get(rawId)
      if (uid && names.get(uid)) entry.actorLabel = names.get(uid)!
    }
  } catch {
    // best-effort
  }

  const entries = [...activityEntries, ...noticeEntries]
    .sort((a, b) => new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime())
    .slice(0, 80)

  return { entries }
}
