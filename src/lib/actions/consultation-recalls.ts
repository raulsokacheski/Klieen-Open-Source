'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/db-client/server'
import { createAdminClient } from '@/lib/db-client/admin'
import { resolveAdminCallerCtx, resolveOperationalCallerCtx } from '@/lib/dashboard/caller-scope'
import {
  assertOperationalProfessionalAllowed,
  scopeBookingRequestQuery,
  scopeScheduleBlockQuery,
} from '@/lib/dashboard/operational-booking-scope'
import {
  computeReturnDueDate,
  formatDueDatePt,
  periodLabelMonths,
  type ConsultationRecallStatus,
  type ReturnReminderIntervalMonths,
} from '@/lib/notifications/return-reminder-utils'
import { getReturnReminderSettingsForProfessional } from '@/lib/actions/return-reminders'
import { requireUpdatedRowId } from '@/lib/actions/require-updated-row'

const RECALL_NOT_OPEN = 'Retorno não encontrado ou já encerrado.'

export type ConsultationRecallRow = {
  id: string
  business_id: string
  professional_id: string | null
  source_booking_request_id: string
  patient_name: string
  patient_phone: string
  professional_name: string | null
  interval_months: ReturnReminderIntervalMonths
  consultation_at: string
  due_date: string
  status: ConsultationRecallStatus
  whatsapp_sent_at: string | null
  completed_at: string | null
  cancelled_at: string | null
  created_at: string
}

export type ConsultationRecallFilter = 'upcoming' | 'overdue' | 'notified' | 'completed'

function todayIsoBrt(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' })
}

function addDaysIso(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number)
  const dt = new Date(y, m - 1, d)
  dt.setDate(dt.getDate() + days)
  const yy = dt.getFullYear()
  const mm = String(dt.getMonth() + 1).padStart(2, '0')
  const dd = String(dt.getDate()).padStart(2, '0')
  return `${yy}-${mm}-${dd}`
}

const RECALL_PATHS = [
  '/b/dashboard/reports/retornos',
  '/b/dashboard/home',
  '/b/dashboard/reports',
  '/p/dashboard/reports/retornos',
  '/p/dashboard/reports',
  '/p/dashboard/home',
] as const

function revalidateRecallPaths(): void {
  for (const path of RECALL_PATHS) {
    revalidatePath(path)
  }
}

export async function upsertConsultationRecallFromCheckout(input: {
  bookingRequestId: string
  intervalMonths: ReturnReminderIntervalMonths | null
}): Promise<{ error?: string }> {
  const ctx =
    (await resolveOperationalCallerCtx()) ?? (await resolveAdminCallerCtx())
  if (!ctx) return { error: 'Negócio não encontrado.' }

  const { businessOwnerHasFeature } = await import('@/lib/plans/plan-gates')
  const hasFeature = await businessOwnerHasFeature(ctx.businessId, 'return_reminders')
  if (!hasFeature) return {}

  const supabase = await createClient()

  let bookingQuery = supabase
    .from('booking_requests')
    .select(
      'id, business_id, professional_id, professional_name, patient_name, patient_phone, person_profile_id, session_ended_at, preferred_date, status',
    )
    .eq('id', input.bookingRequestId)
    .eq('business_id', ctx.businessId)
  bookingQuery = scopeBookingRequestQuery(bookingQuery, ctx)

  const { data: booking, error: bookingErr } = await bookingQuery.single()
  if (bookingErr || !booking) return { error: 'Consulta não encontrada.' }
  if (booking.status !== 'done') return { error: 'Consulta ainda não concluída.' }

  if (input.intervalMonths == null) {
    const { error: cancelErr } = await supabase
      .from('consultation_recalls')
      .update({ status: 'cancelled', cancelled_at: new Date().toISOString() })
      .eq('source_booking_request_id', input.bookingRequestId)
      .eq('business_id', ctx.businessId)
      .in('status', ['scheduled', 'due', 'notified'])

    if (cancelErr) return { error: 'Não foi possível atualizar o retorno.' }
    revalidateRecallPaths()
    return {}
  }

  const settings = await getReturnReminderSettingsForProfessional(booking.professional_id)
  if (!settings?.return_reminders_enabled) return {}
  if (!settings.return_reminder_intervals.includes(input.intervalMonths)) {
    return { error: 'Intervalo de retorno não permitido.' }
  }

  const consultationAtRaw =
    (booking.session_ended_at as string | null) ??
    (booking.preferred_date ? `${booking.preferred_date}T12:00:00.000Z` : null)
  if (!consultationAtRaw) return { error: 'Data da consulta indisponível.' }

  const consultationAt = new Date(consultationAtRaw)
  const dueDate = computeReturnDueDate(consultationAt, input.intervalMonths)

  const { error: upsertErr } = await supabase.from('consultation_recalls').upsert(
    {
      business_id: ctx.businessId,
      professional_id: booking.professional_id,
      source_booking_request_id: booking.id,
      patient_name: booking.patient_name,
      patient_phone: booking.patient_phone,
      person_profile_id: booking.person_profile_id,
      interval_months: input.intervalMonths,
      consultation_at: consultationAt.toISOString(),
      due_date: dueDate,
      status: 'scheduled',
      whatsapp_sent_at: null,
      completed_at: null,
      cancelled_at: null,
    },
    { onConflict: 'source_booking_request_id' },
  )

  if (upsertErr) return { error: 'Não foi possível programar o retorno.' }
  revalidateRecallPaths()
  return {}
}

export async function getConsultationRecallsReport(
  filter: ConsultationRecallFilter,
  opts?: {
    /** Escopo explícito no painel do profissional (ignora ctx amplo de dono do negócio). */
    professionalId?: string
  },
): Promise<
  | { error: string }
  | { rows: ConsultationRecallRow[]; overdueCount: number; upcomingCount: number }
> {
  const ctx = await resolveAdminCallerCtx()
  if (!ctx) return { error: 'Negócio não encontrado.' }

  const { businessOwnerHasFeature } = await import('@/lib/plans/plan-gates')
  const hasFeature = await businessOwnerHasFeature(ctx.businessId, 'return_reminders')
  if (!hasFeature) return { error: 'Recurso disponível no plano Pro.' }

  const supabase = await createClient()
  const today = todayIsoBrt()
  const in30 = addDaysIso(today, 30)
  const explicitProfId = opts?.professionalId?.trim()
  if (explicitProfId) {
    const gate = assertOperationalProfessionalAllowed(ctx, explicitProfId)
    if (!gate.ok) return { error: gate.error }
  }

  let query = supabase
    .from('consultation_recalls')
    .select(
      'id, business_id, professional_id, source_booking_request_id, patient_name, patient_phone, interval_months, consultation_at, due_date, status, whatsapp_sent_at, completed_at, cancelled_at, created_at, business_professionals(name)',
    )
    .eq('business_id', ctx.businessId)
    .order('due_date', { ascending: true })
    .limit(200)

  if (explicitProfId) {
    query = query.eq('professional_id', explicitProfId) as typeof query
  } else {
    query = scopeScheduleBlockQuery(query, ctx)
  }

  if (filter === 'upcoming') {
    query = query
      .eq('status', 'scheduled')
      .gt('due_date', today)
      .lte('due_date', in30) as typeof query
  } else if (filter === 'overdue') {
    query = query.in('status', ['scheduled', 'due']).lte('due_date', today) as typeof query
  } else if (filter === 'notified') {
    query = query.eq('status', 'notified') as typeof query
  } else {
    query = query.eq('status', 'completed') as typeof query
  }

  const { data, error } = await query
  if (error) return { error: 'Não foi possível carregar os retornos.' }

  const rows: ConsultationRecallRow[] = (data ?? []).map((row) => {
    const profJoin = row.business_professionals as { name?: string } | { name?: string }[] | null
    const profName = Array.isArray(profJoin) ? profJoin[0]?.name : profJoin?.name
    return {
      id: row.id,
      business_id: row.business_id,
      professional_id: row.professional_id,
      source_booking_request_id: row.source_booking_request_id,
      patient_name: row.patient_name,
      patient_phone: row.patient_phone,
      professional_name: profName ?? null,
      interval_months: row.interval_months as ReturnReminderIntervalMonths,
      consultation_at: row.consultation_at,
      due_date: row.due_date,
      status: row.status as ConsultationRecallStatus,
      whatsapp_sent_at: row.whatsapp_sent_at,
      completed_at: row.completed_at,
      cancelled_at: row.cancelled_at,
      created_at: row.created_at,
    }
  })

  const scopeRecallCounts = <T>(q: T): T => {
    if (explicitProfId) {
      return (q as { eq: (c: string, v: string) => T }).eq('professional_id', explicitProfId)
    }
    return scopeScheduleBlockQuery(q, ctx)
  }

  const [{ count: overdueCount }, { count: upcomingCount }] = await Promise.all([
    (() => {
      let q = supabase
        .from('consultation_recalls')
        .select('id', { count: 'exact', head: true })
        .eq('business_id', ctx.businessId)
        .in('status', ['scheduled', 'due'])
        .lte('due_date', today)
      q = scopeRecallCounts(q)
      return q.then((r) => ({ count: r.count ?? 0 }))
    })(),
    (() => {
      let q = supabase
        .from('consultation_recalls')
        .select('id', { count: 'exact', head: true })
        .eq('business_id', ctx.businessId)
        .eq('status', 'scheduled')
        .gt('due_date', today)
        .lte('due_date', in30)
      q = scopeRecallCounts(q)
      return q.then((r) => ({ count: r.count ?? 0 }))
    })(),
  ])

  return { rows, overdueCount, upcomingCount }
}

export async function getOverdueRecallCount(opts?: {
  /** Escopo explícito no painel do profissional (ignora ctx amplo de dono do negócio). */
  professionalId?: string
}): Promise<number> {
  const ctx = await resolveAdminCallerCtx()
  if (!ctx) return 0

  const { businessOwnerHasFeature } = await import('@/lib/plans/plan-gates')
  const hasFeature = await businessOwnerHasFeature(ctx.businessId, 'return_reminders')
  if (!hasFeature) return 0

  const supabase = await createClient()
  const today = todayIsoBrt()

  let query = supabase
    .from('consultation_recalls')
    .select('id', { count: 'exact', head: true })
    .eq('business_id', ctx.businessId)
    .in('status', ['scheduled', 'due'])
    .lte('due_date', today)

  const explicitProfId = opts?.professionalId?.trim()
  if (explicitProfId) {
    const gate = assertOperationalProfessionalAllowed(ctx, explicitProfId)
    if (!gate.ok) return 0
    query = query.eq('professional_id', explicitProfId) as typeof query
  } else {
    query = scopeScheduleBlockQuery(query, ctx)
  }

  const { count } = await query
  return count ?? 0
}

export async function markConsultationRecallCompleted(
  recallId: string,
): Promise<{ error?: string } | { success: true }> {
  const ctx = await resolveAdminCallerCtx()
  if (!ctx) return { error: 'Negócio não encontrado.' }

  const supabase = await createClient()
  let query = supabase
    .from('consultation_recalls')
    .update({ status: 'completed', completed_at: new Date().toISOString() })
    .eq('id', recallId)
    .eq('business_id', ctx.businessId)
    .in('status', ['scheduled', 'due', 'notified'])

  query = scopeScheduleBlockQuery(query, ctx)

  const updated = await requireUpdatedRowId(query, RECALL_NOT_OPEN, () => 'Não foi possível atualizar.')
  if (updated.error) return { error: updated.error }
  revalidateRecallPaths()
  return { success: true }
}

export async function cancelConsultationRecall(
  recallId: string,
): Promise<{ error?: string } | { success: true }> {
  const ctx = await resolveAdminCallerCtx()
  if (!ctx) return { error: 'Negócio não encontrado.' }

  const supabase = await createClient()
  let query = supabase
    .from('consultation_recalls')
    .update({ status: 'cancelled', cancelled_at: new Date().toISOString() })
    .eq('id', recallId)
    .eq('business_id', ctx.businessId)
    .in('status', ['scheduled', 'due', 'notified'])

  query = scopeScheduleBlockQuery(query, ctx)

  const updated = await requireUpdatedRowId(query, RECALL_NOT_OPEN, () => 'Não foi possível cancelar.')
  if (updated.error) return { error: updated.error }
  revalidateRecallPaths()
  return { success: true }
}

export async function loadRecallRowForCron(recallId: string): Promise<ConsultationRecallRow | null> {
  const admin = createAdminClient()
  const { data } = await admin
    .from('consultation_recalls')
    .select(
      'id, business_id, professional_id, source_booking_request_id, patient_name, patient_phone, interval_months, consultation_at, due_date, status, whatsapp_sent_at, completed_at, cancelled_at, created_at, business_professionals(name)',
    )
    .eq('id', recallId)
    .maybeSingle()

  if (!data) return null
  const profJoin = data.business_professionals as { name?: string } | null
  return {
    id: data.id,
    business_id: data.business_id,
    professional_id: data.professional_id,
    source_booking_request_id: data.source_booking_request_id,
    patient_name: data.patient_name,
    patient_phone: data.patient_phone,
    professional_name: profJoin?.name ?? null,
    interval_months: data.interval_months as ReturnReminderIntervalMonths,
    consultation_at: data.consultation_at,
    due_date: data.due_date,
    status: data.status as ConsultationRecallStatus,
    whatsapp_sent_at: data.whatsapp_sent_at,
    completed_at: data.completed_at,
    cancelled_at: data.cancelled_at,
    created_at: data.created_at,
  }
}
