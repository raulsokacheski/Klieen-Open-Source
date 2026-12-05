'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/db-client/server'
import { createAdminClient } from '@/lib/db-client/admin'
import { resolvePatientCallerCtx } from '@/lib/actions/patient-records'
import { verifyPatientAccess } from '@/lib/patients/verify-patient-access'
import { normalizeBrazilPhoneDigits } from '@/lib/phone/normalize-brazil-phone'
import { patientNamesMatch } from '@/lib/patients/patient-identity'
import {
  patientNotificationEventLabel,
  patientNotificationStatusDetail,
} from '@/lib/notifications/patient-notification-labels'

export type PatientNotificationLogEntry = {
  id: string
  occurredAt: string
  channel: 'whatsapp' | 'manual'
  label: string
  status?: 'success' | 'error' | 'skipped'
  detail?: string | null
}

function phoneDigits(phone: string): string {
  return phone.replace(/\D/g, '')
}

function phonesMatch(a: string, b: string): boolean {
  const da = phoneDigits(a)
  const db = phoneDigits(b)
  if (!da || !db) return false
  if (da === db) return true
  const stripCountry = (d: string) =>
    d.startsWith('55') && (d.length === 12 || d.length === 13) ? d.slice(2) : d
  return stripCountry(da) === stripCountry(db)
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

async function fetchWhatsAppNotificationEntries(params: {
  businessId: string
  linkedProfId: string | null
  patientPhone: string
  patientName: string
}): Promise<PatientNotificationLogEntry[]> {
  const supabase = await createClient()
  const admin = createAdminClient()

  let bookingQuery = supabase
    .from('booking_requests')
    .select('id, patient_phone, patient_name')
    .eq('business_id', params.businessId)

  if (params.linkedProfId) {
    bookingQuery = bookingQuery.eq('professional_id', params.linkedProfId) as typeof bookingQuery
  }

  let recallQuery = supabase
    .from('consultation_recalls')
    .select('id, patient_phone, patient_name')
    .eq('business_id', params.businessId)

  if (params.linkedProfId) {
    recallQuery = recallQuery.eq('professional_id', params.linkedProfId) as typeof recallQuery
  }

  const [{ data: bookings }, { data: recalls }] = await Promise.all([
    bookingQuery,
    recallQuery,
  ])

  const relatedIds = new Set<string>()
  for (const row of bookings ?? []) {
    if (
      phonesMatch(String(row.patient_phone ?? ''), params.patientPhone) &&
      patientNamesMatch(String(row.patient_name ?? ''), params.patientName)
    ) {
      relatedIds.add(String(row.id))
    }
  }
  for (const row of recalls ?? []) {
    if (
      phonesMatch(String(row.patient_phone ?? ''), params.patientPhone) &&
      patientNamesMatch(String(row.patient_name ?? ''), params.patientName)
    ) {
      relatedIds.add(String(row.id))
    }
  }

  if (relatedIds.size === 0) return []

  const idList = [...relatedIds]
  const { data: logs, error } = await admin
    .from('booking_native_notification_logs')
    .select('id, created_at, webhook_event, status, error_message, booking_request_id')
    .eq('business_id', params.businessId)
    .eq('audience', 'patient')
    .in('booking_request_id', idList)
    .order('created_at', { ascending: false })
    .limit(50)

  if (error) {
    console.error('[getPatientNotificationLog] whatsapp logs', error.message)
    return []
  }

  return (logs ?? []).map((row) => ({
    id: `wa:${row.id}`,
    occurredAt: row.created_at as string,
    channel: 'whatsapp' as const,
    label: patientNotificationEventLabel(String(row.webhook_event ?? '')),
    status: row.status as 'success' | 'error' | 'skipped',
    detail: patientNotificationStatusDetail(
      String(row.status ?? ''),
      row.error_message as string | null,
    ),
  }))
}

async function fetchManualNotificationEntries(params: {
  businessId: string
  phone: string
  patientName: string
}): Promise<PatientNotificationLogEntry[]> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('patient_manual_notifications')
    .select('id, created_at, note, patient_name')
    .eq('business_id', params.businessId)
    .eq('patient_phone', params.phone)
    .order('created_at', { ascending: false })
    .limit(50)

  if (error) {
    console.error('[getPatientNotificationLog] manual logs', error.message)
    return []
  }

  return (data ?? [])
    .filter(row => patientNamesMatch(String(row.patient_name ?? ''), params.patientName))
    .map((row) => ({
      id: `manual:${row.id}`,
      occurredAt: row.created_at as string,
      channel: 'manual' as const,
      label: 'Aviso manual',
      detail: (row.note as string | null)?.trim() || null,
    }))
}

export async function getPatientNotificationLog(
  patientPhone: string,
  patientName: string,
): Promise<{ error?: string; entries?: PatientNotificationLogEntry[] }> {
  const access = await assertPatientAccess(patientPhone, patientName)
  if ('error' in access && access.error) return { error: access.error }

  const { ctx, phone, name } = access as {
    ctx: { businessId: string; linkedProfId: string | null }
    phone: string
    name: string
  }

  const [whatsappEntries, manualEntries] = await Promise.all([
    fetchWhatsAppNotificationEntries({
      businessId: ctx.businessId,
      linkedProfId: ctx.linkedProfId,
      patientPhone: phone,
      patientName: name,
    }),
    fetchManualNotificationEntries({ businessId: ctx.businessId, phone, patientName: name }),
  ])

  const entries = [...whatsappEntries, ...manualEntries]
    .sort((a, b) => new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime())
    .slice(0, 50)

  return { entries }
}

export async function registerManualPatientNotification(
  patientPhone: string,
  patientName: string,
  note?: string,
): Promise<{ error?: string } | { success: true }> {
  const access = await assertPatientAccess(patientPhone, patientName)
  if ('error' in access && access.error) return { error: access.error }

  const { ctx, phone, name } = access as {
    ctx: { businessId: string; linkedProfId: string | null }
    phone: string
    name: string
  }

  const trimmedNote = note?.trim() ?? ''
  if (trimmedNote.length > 500) return { error: 'Observação muito longa (máximo 500 caracteres).' }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { error: 'Não autenticado.' }

  const { error } = await supabase.from('patient_manual_notifications').insert({
    business_id: ctx.businessId,
    professional_id: ctx.linkedProfId,
    patient_phone: phone,
    patient_name: name,
    note: trimmedNote || null,
    created_by: user.id,
  })

  if (error) return { error: 'Não foi possível registrar o aviso manual.' }

  revalidatePath('/p/dashboard/patients')
  return { success: true }
}
