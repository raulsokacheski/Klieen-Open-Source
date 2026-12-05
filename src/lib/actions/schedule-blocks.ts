'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/db-client/server'
import { resolveOperationalCallerCtx } from '@/lib/dashboard/caller-scope'
import type { OperationalCallerCtx } from '@/lib/dashboard/operational-booking-scope'
import {
  assertOperationalLocationAllowed,
  assertOperationalProfessionalAllowed,
  scopeScheduleBlockQuery,
} from '@/lib/dashboard/operational-booking-scope'
import { normalizeBrazilPhoneDigits } from '@/lib/phone/normalize-brazil-phone'
import { requireUpdatedRowId } from '@/lib/actions/require-updated-row'

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
}

/** Contexto para mutações na agenda/bloqueios (donos do negócio ou profissional vinculado). */
export async function resolveCallerCtx(): Promise<OperationalCallerCtx | null> {
  return resolveOperationalCallerCtx()
}

/** `block` = bloqueio; `hold` = pré-reserva interna (sem notificações). */
export type ScheduleBlockKind = 'block' | 'hold'

export type ScheduleBlockDTO = {
  id: string
  business_id: string
  location_id: string | null
  professional_id: string | null
  blocked_date: string
  /** HH:mm */
  start_time: string
  /** HH:mm */
  end_time: string
  reason: string | null
  block_kind: ScheduleBlockKind
  /** Pré-reserva: nome (opcional). */
  hold_contact_name: string | null
  /** Pré-reserva: telefone normalizado (opcional). */
  hold_contact_phone: string | null
  /** Pré-reserva: convênio (opcional). */
  hold_convenio: string | null
}

const BLOCK_KINDS: ScheduleBlockKind[] = ['block', 'hold']

export type ScheduleBlockMutationState =
  | { success: true }
  | { error: string }

function normalizeHm(t: unknown): string {
  const s = String(t ?? '').trim()
  const m = s.match(/^(\d{1,2}):(\d{2})/)
  if (!m) return ''
  const h = String(Math.min(23, Math.max(0, parseInt(m[1], 10)))).padStart(2, '0')
  const mm = String(Math.min(59, Math.max(0, parseInt(m[2], 10)))).padStart(2, '0')
  return `${h}:${mm}`
}

function isFiveMinuteStep(hm: string): boolean {
  const [, m] = hm.split(':').map((x) => parseInt(x, 10))
  return Number.isFinite(m) && m % 5 === 0
}

function hmToMinutes(hm: string): number {
  const [h, m] = hm.split(':').map((x) => parseInt(x, 10))
  return (h || 0) * 60 + (m || 0)
}

function trimOptionalText(raw: unknown, maxLen: number): string | null {
  const t = String(raw ?? '').trim().slice(0, maxLen)
  return t || null
}

function validateOptionalHoldPhone(
  raw: unknown,
): { ok: true; value: string | null } | { ok: false; error: string } {
  const t = String(raw ?? '').trim()
  if (!t) return { ok: true, value: null }
  const normalized = normalizeBrazilPhoneDigits(t)
  if (!normalized || normalized.length < 12) {
    return { ok: false, error: 'Informe um telefone válido com DDD ou deixe em branco.' }
  }
  return { ok: true, value: normalized }
}

/** Blocks intersecting `[startDate, endDate]` for the dashboard user's active business (RLS). */
export async function getScheduleBlocksForDashboardDateRange(
  startDate: string,
  endDate: string,
): Promise<ScheduleBlockDTO[]> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) return []

  const ctx = await resolveOperationalCallerCtx()
  if (!ctx) return []

  const supabase = await createClient()
  let query = supabase
    .from('business_schedule_blocks')
    .select(
      'id, business_id, location_id, professional_id, blocked_date, start_time, end_time, reason, block_kind, hold_contact_name, hold_contact_phone, hold_convenio',
    )
    .eq('business_id', ctx.businessId)
    .gte('blocked_date', startDate)
    .lte('blocked_date', endDate)

  query = scopeScheduleBlockQuery(query, ctx) as typeof query

  const { data, error } = await query

  if (error || !data) return []

  const toHm = (t: unknown) => normalizeHm(String(t ?? '').slice(0, 8))

  return (data as Record<string, unknown>[]).map((row) => ({
    id: String(row.id),
    business_id: String(row.business_id),
    location_id: (row.location_id as string | null) ?? null,
    professional_id: (row.professional_id as string | null) ?? null,
    blocked_date: String(row.blocked_date).slice(0, 10),
    start_time: toHm(row.start_time),
    end_time: toHm(row.end_time),
    reason: (row.reason as string | null) ?? null,
    block_kind: BLOCK_KINDS.includes(row.block_kind as ScheduleBlockKind)
      ? (row.block_kind as ScheduleBlockKind)
      : 'block',
    hold_contact_name: (row.hold_contact_name as string | null) ?? null,
    hold_contact_phone: (row.hold_contact_phone as string | null) ?? null,
    hold_convenio: (row.hold_convenio as string | null) ?? null,
  }))
}

/** Create block; times as HH:mm. */
export async function createScheduleBlock(formData: FormData): Promise<ScheduleBlockMutationState> {
  const ctx = await resolveCallerCtx()
  if (!ctx) return { error: 'Negócio não encontrado.' }

  const blockedDate = String(formData.get('blocked_date') ?? '').trim().slice(0, 10)
  const startTime = normalizeHm(formData.get('start_time'))
  const endTime = normalizeHm(formData.get('end_time'))
  const reason = String(formData.get('reason') ?? '').trim().slice(0, 500) || null
  const blockKindRaw = String(formData.get('block_kind') ?? 'block').trim()
  const blockKind: ScheduleBlockKind = blockKindRaw === 'hold' ? 'hold' : 'block'
  const locationIdRaw = String(formData.get('location_id') ?? '').trim()
  const locationId =
    locationIdRaw && isUuid(locationIdRaw) ? locationIdRaw : null

  const professionalRaw = String(formData.get('professional_id') ?? '').trim()
  const professionalId =
    professionalRaw && isUuid(professionalRaw) ? professionalRaw : null

  if (!professionalId) {
    return {
      error: 'O bloqueio deve ser sempre de um profissional específico. Selecione o profissional na agenda antes de criar o bloqueio.',
    }
  }

  const profGate = assertOperationalProfessionalAllowed(ctx, professionalId)
  if (!profGate.ok) return { error: profGate.error }
  const locGate = assertOperationalLocationAllowed(ctx, locationId)
  if (!locGate.ok) return { error: locGate.error }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(blockedDate)) return { error: 'Data inválida.' }
  if (!startTime || !endTime) return { error: 'Informe horário inicial e final.' }
  if (!isFiveMinuteStep(startTime) || !isFiveMinuteStep(endTime)) {
    return { error: 'Use horários em intervalos de 5 minutos (ex.: 09:00, 09:05, 09:10).' }
  }
  const startMins = hmToMinutes(startTime)
  const endMins = hmToMinutes(endTime)
  if (startMins >= endMins) return { error: 'O horário inicial deve ser antes do horário final.' }

  let holdContactName: string | null = null
  let holdContactPhone: string | null = null
  let holdConvenio: string | null = null

  if (blockKind === 'hold') {
    holdContactName = trimOptionalText(formData.get('hold_contact_name'), 120)
    const phoneCheck = validateOptionalHoldPhone(formData.get('hold_contact_phone'))
    if (!phoneCheck.ok) return { error: phoneCheck.error }
    holdContactPhone = phoneCheck.value
    holdConvenio = trimOptionalText(formData.get('hold_convenio'), 200)
  }

  const supabase = await createClient()
  const { error } = await supabase.from('business_schedule_blocks').insert({
    business_id: ctx.businessId,
    blocked_date: blockedDate,
    start_time: `${startTime}:00`,
    end_time: `${endTime}:00`,
    reason,
    block_kind: blockKind,
    hold_contact_name: holdContactName,
    hold_contact_phone: holdContactPhone,
    hold_convenio: holdConvenio,
    location_id: locationId,
    professional_id: professionalId,
  })

  if (error) return { error: 'Não foi possível criar o bloqueio.' }
  revalidatePath('/p/dashboard/agenda')
  revalidatePath('/p/dashboard/config/schedule')
  revalidatePath('/p/dashboard', 'layout')
  return { success: true }
}

export async function deleteScheduleBlock(formData: FormData): Promise<ScheduleBlockMutationState> {
  const ctx = await resolveCallerCtx()
  if (!ctx) return { error: 'Negócio não encontrado.' }

  const id = String(formData.get('id') ?? '').trim()
  if (!id || !isUuid(id)) return { error: 'Bloqueio inválido.' }

  const supabase = await createClient()
  let deleteQuery = supabase
    .from('business_schedule_blocks')
    .delete()
    .eq('id', id)
    .eq('business_id', ctx.businessId)

  deleteQuery = scopeScheduleBlockQuery(deleteQuery, ctx) as typeof deleteQuery

  const deleted = await requireUpdatedRowId(
    deleteQuery,
    'Bloqueio não encontrado.',
    () => 'Não foi possível remover o bloqueio.',
  )
  if (deleted.error) return { error: deleted.error }
  revalidatePath('/p/dashboard/agenda')
  revalidatePath('/p/dashboard/config/schedule')
  revalidatePath('/p/dashboard', 'layout')
  return { success: true }
}
