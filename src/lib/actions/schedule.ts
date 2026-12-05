'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/db-client/server'
import { resolveCallerCtx } from './schedule-blocks'
import { getOwnedBusinessById, getUserBusiness } from './business'
import { requireUpdatedRowId } from './require-updated-row'
import {
  assertOperationalBookingRowAllowed,
  assertOperationalLocationAllowed,
  assertOperationalProfessionalAllowed,
  scopeBookingRequestQuery,
} from '@/lib/dashboard/operational-booking-scope'

const CLOSED_DATE_NOT_FOUND = 'Data não encontrada.'
const CLOSED_DATE_SAVE_FAILED = 'Não foi possível salvar a data fechada. Tente de novo.'
const CLOSED_DATE_DELETE_FAILED = 'Não foi possível reabrir a data fechada.'
const WORKING_DAYS_SAVE_FAILED = 'Não foi possível salvar o horário de funcionamento. Tente de novo.'
const BREAKS_SAVE_FAILED = 'Não foi possível salvar os intervalos. Tente de novo.'

export type WorkingDay = {
  day_of_week: number // 0=Sun, 1=Mon … 6=Sat
  is_open: boolean
  open_time: string   // 'HH:MM'
  close_time: string  // 'HH:MM'
}

export type ClosedDate = {
  id: string
  date: string // YYYY-MM-DD
  reason: string | null
  /** Null = fechamento para o negócio/unidade; caso contrário, apenas a agenda daquele profissional. */
  professional_id: string | null
}

export type DayBreak = {
  id: string
  day_of_week: number
  start_time: string  // 'HH:MM'
  end_time: string    // 'HH:MM'
  label: string | null
}

export type ClosedDateFormState = { error: string } | { success: true } | undefined
export type ClosedDateActionResult = { error: string } | { success: true }
export type PublicSchedule = {
  closedWeekdays: number[]
  closedDates: {
    id: string
    date: string
    reason: string | null
    professional_id: string | null
  }[]
}

function isProfessionalUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
}

/** Bloqueio de dia não pode ser registrado para datas já passadas (calendário local do servidor). */
function isClosedDateInThePast(isoDay: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDay)) return true
  const n = new Date()
  const today = `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`
  return isoDay < today
}

/** Fechamento do negócio inteiro (professional_id nulo) é exclusivo do dono. */
async function canManageClosedDateScope(
  businessId: string,
  professionalId: string | null,
): Promise<boolean> {
  if (professionalId) return true
  return (await getOwnedBusinessById(businessId)) !== null
}

// Default: Mon–Sat open 08:00–18:00, Sunday closed
function defaultWorkingDays(): WorkingDay[] {
  return [0, 1, 2, 3, 4, 5, 6].map(d => ({
    day_of_week: d,
    is_open: d >= 1,
    open_time: '08:00',
    close_time: '18:00',
  }))
}

// ── Dashboard (authenticated) ─────────────────────────────────────────────────

export async function getBusinessSchedule(locationId?: string): Promise<{
  workingDays: WorkingDay[]
  closedDates: ClosedDate[]
  breaks: DayBreak[]
}> {
  const business = await getUserBusiness()
  if (!business) return { workingDays: defaultWorkingDays(), closedDates: [], breaks: [] }

  const supabase = await createClient()

  const wdQuery = supabase
    .from('business_working_days')
    .select('day_of_week, is_open, open_time, close_time')
    .eq('business_id', business.id)
    .order('day_of_week')
  const cdQuery = supabase
    .from('business_closed_dates')
    .select('id, date, reason, professional_id')
    .eq('business_id', business.id)
    .is('professional_id', null)
    .order('date', { ascending: true })
  const brQuery = supabase
    .from('business_day_breaks')
    .select('id, day_of_week, start_time, end_time, label')
    .eq('business_id', business.id)
    .order('day_of_week')
    .order('start_time')

  if (locationId) {
    wdQuery.eq('location_id', locationId)
    cdQuery.eq('location_id', locationId)
    brQuery.eq('location_id', locationId)
  } else {
    wdQuery.is('location_id', null)
    cdQuery.is('location_id', null)
    brQuery.is('location_id', null)
  }

  const [{ data: wd }, { data: cd }, { data: br }] = await Promise.all([
    wdQuery,
    cdQuery,
    brQuery,
  ])

  // Normalise Postgres `time` values ('HH:MM:SS') to 'HH:MM'
  const toHHMM = (t: unknown) => String(t ?? '').slice(0, 5) || '08:00'

  return {
    workingDays:
      wd && wd.length === 7
        ? (wd as { day_of_week: number; is_open: boolean; open_time: unknown; close_time: unknown }[]).map(
            d => ({
              day_of_week: d.day_of_week,
              is_open: d.is_open,
              open_time:  toHHMM(d.open_time),
              close_time: toHHMM(d.close_time),
            })
          )
        : defaultWorkingDays(),
    closedDates: (cd ?? []) as ClosedDate[],
    breaks: br
      ? (br as { id: string; day_of_week: number; start_time: unknown; end_time: unknown; label: string | null }[]).map(
          b => ({
            id: b.id,
            day_of_week: b.day_of_week,
            start_time: toHHMM(b.start_time),
            end_time: toHHMM(b.end_time),
            label: b.label,
          })
        )
      : [],
  }
}

/** Save all 7 working days (called directly from client via useTransition) */
export async function saveWorkingDays(
  days: WorkingDay[],
  locationId?: string
): Promise<{ error?: string }> {
  if (!Array.isArray(days) || days.length !== 7) return { error: 'Dados inválidos.' }

  const business = await getUserBusiness()
  if (!business) return { error: 'Negócio não encontrado.' }

  const supabase = await createClient()

  // Full-replace strategy to support nullable location_id cleanly
  const delQuery = supabase
    .from('business_working_days')
    .delete()
    .eq('business_id', business.id)
  if (locationId) delQuery.eq('location_id', locationId)
  else delQuery.is('location_id', null)

  const { error: delError } = await delQuery
  if (delError) {
    console.error('[saveWorkingDays] delete', delError.message)
    return { error: WORKING_DAYS_SAVE_FAILED }
  }

  const { error } = await supabase
    .from('business_working_days')
    .insert(
      days.map(d => ({
        business_id: business.id,
        location_id: locationId ?? null,
        day_of_week: d.day_of_week,
        is_open:     d.is_open,
        open_time:   d.open_time,
        close_time:  d.close_time,
      }))
    )

  if (error) {
    console.error('[saveWorkingDays] insert', error.message)
    return { error: WORKING_DAYS_SAVE_FAILED }
  }
  revalidatePath('/p/dashboard/config/schedule')
  return {}
}

/**
 * Replace all break windows for this business with the given list.
 * Called together with saveWorkingDays — only includes breaks for open days.
 */
export async function saveAllBreaks(
  breaks: Omit<DayBreak, 'id'>[],
  locationId?: string
): Promise<{ error?: string }> {
  const business = await getUserBusiness()
  if (!business) return { error: 'Negócio não encontrado.' }

  const supabase = await createClient()

  // Full replace scoped to this business+location
  const delQuery = supabase
    .from('business_day_breaks')
    .delete()
    .eq('business_id', business.id)
  if (locationId) delQuery.eq('location_id', locationId)
  else delQuery.is('location_id', null)

  const { error: delError } = await delQuery
  if (delError) {
    console.error('[saveAllBreaks] delete', delError.message)
    return { error: BREAKS_SAVE_FAILED }
  }

  if (breaks.length === 0) {
    revalidatePath('/p/dashboard/config/schedule')
    return {}
  }

  const { error } = await supabase
    .from('business_day_breaks')
    .insert(
      breaks.map(b => ({
        business_id: business.id,
        location_id: locationId ?? null,
        day_of_week: b.day_of_week,
        start_time:  b.start_time,
        end_time:    b.end_time,
        label:       b.label || null,
      }))
    )

  if (error) {
    console.error('[saveAllBreaks] insert', error.message)
    return { error: BREAKS_SAVE_FAILED }
  }
  revalidatePath('/p/dashboard/config/schedule')
  return {}
}

/** Add or update a specific closed date (useActionState form action) */
export async function addClosedDate(
  _prev: ClosedDateFormState,
  formData: FormData
): Promise<ClosedDateFormState> {
  const date   = (formData.get('date')   as string | null)?.trim() ?? ''
  const reason = (formData.get('reason') as string | null)?.trim() ?? ''
  const profRaw = (formData.get('professional_id') as string | null)?.trim() ?? ''

  if (!date) return { error: 'Selecione uma data.' }
  if (isClosedDateInThePast(date)) {
    return { error: 'Não é possível fechar datas que já passaram.' }
  }

  const ctx = await resolveCallerCtx()
  if (!ctx) return { error: 'Negócio não encontrado.' }

  const locationIdRaw = (formData.get('location_id') as string | null)?.trim() || undefined
  const locationId =
    locationIdRaw && isProfessionalUuid(locationIdRaw) ? locationIdRaw : undefined

  const professionalUuid = profRaw && isProfessionalUuid(profRaw) ? profRaw : null

  const profGate = assertOperationalProfessionalAllowed(ctx, professionalUuid)
  if (!profGate.ok) return { error: profGate.error }
  const locGate = assertOperationalLocationAllowed(ctx, locationId ?? null)
  if (!locGate.ok) return { error: locGate.error }
  if (!(await canManageClosedDateScope(ctx.businessId, professionalUuid))) {
    return { error: 'Acesso negado.' }
  }

  const supabase = await createClient()

  if (professionalUuid) {
    const { data: bpOk } = await supabase
      .from('business_professionals')
      .select('id')
      .eq('business_id', ctx.businessId)
      .eq('id', professionalUuid)
      .maybeSingle()
    if (!bpOk) return { error: 'Profissional inválido neste negócio.' }
  }

  /** Bloqueios de dia inteiro não podem conflitar com consultas já agendadas ou em triagem nesta data. */
  const STATUS_BLOCKING_CLOSED_DAY = ['pending', 'contacted', 'scheduled'] as const
  let conflictQ = supabase
    .from('booking_requests')
    .select('id', { count: 'exact', head: true })
    .eq('business_id', ctx.businessId)
    .eq('preferred_date', date)
    .in('status', [...STATUS_BLOCKING_CLOSED_DAY])
  if (professionalUuid) {
    conflictQ = conflictQ.eq('professional_id', professionalUuid)
  }
  conflictQ = scopeBookingRequestQuery(conflictQ, ctx)
  const { count: conflictingCount, error: conflictErr } = await conflictQ

  if (conflictErr) return { error: 'Não foi possível validar os agendamentos desta data. Tente de novo.' }
  if ((conflictingCount ?? 0) > 0) {
    return {
      error:
        'Não é possível fechar o dia: existem consultas ou solicitações em aberto nesta data (pendente, contatado ou agendado). Reagende, cancele ou conclua antes.',
    }
  }

  let sel = supabase
    .from('business_closed_dates')
    .select('id')
    .eq('business_id', ctx.businessId)
    .eq('date', date)
  if (locationId) {
    sel = sel.eq('location_id', locationId)
  } else {
    sel = sel.is('location_id', null)
  }
  if (professionalUuid) {
    sel = sel.eq('professional_id', professionalUuid)
  } else {
    sel = sel.is('professional_id', null)
  }
  const { data: existingRow, error: selErr } = await sel.maybeSingle()
  if (selErr) {
    console.error('[addClosedDate] select', selErr.message)
    return { error: CLOSED_DATE_SAVE_FAILED }
  }

  if (existingRow?.id) {
    const { error } = await supabase
      .from('business_closed_dates')
      .update({ reason: reason || null })
      .eq('id', existingRow.id)
      .eq('business_id', ctx.businessId)
    if (error) {
      console.error('[addClosedDate] update', error.message)
      return { error: CLOSED_DATE_SAVE_FAILED }
    }
  } else {
    const { error } = await supabase.from('business_closed_dates').insert({
      business_id: ctx.businessId,
      location_id: locationId ?? null,
      date,
      reason: reason || null,
      professional_id: professionalUuid,
    })
    if (error) {
      console.error('[addClosedDate] insert', error.message)
      return { error: CLOSED_DATE_SAVE_FAILED }
    }
  }

  revalidatePath('/p/dashboard/config/schedule')
  revalidatePath('/p/dashboard/agenda')
  return { success: true }
}

export async function deleteClosedDate(formData: FormData): Promise<ClosedDateActionResult> {
  const id = (formData.get('id') as string | null)?.trim()
  if (!id || !isProfessionalUuid(id)) return { error: 'Data inválida.' }

  const ctx = await resolveCallerCtx()
  if (!ctx) return { error: 'Negócio não encontrado.' }

  const supabase = await createClient()
  const { data: row, error: rowErr } = await supabase
    .from('business_closed_dates')
    .select('id, professional_id, location_id')
    .eq('id', id)
    .eq('business_id', ctx.businessId)
    .maybeSingle()
  if (rowErr) {
    console.error('[deleteClosedDate] select', rowErr.message)
    return { error: CLOSED_DATE_DELETE_FAILED }
  }
  // Mesmos gates de profissional/unidade que addClosedDate exige para criar esta linha.
  if (
    !row ||
    !assertOperationalBookingRowAllowed(ctx, row).ok ||
    !(await canManageClosedDateScope(ctx.businessId, row.professional_id))
  ) {
    return { error: CLOSED_DATE_NOT_FOUND }
  }

  let deleteQuery = supabase
    .from('business_closed_dates')
    .delete()
    .eq('id', id)
    .eq('business_id', ctx.businessId)
  deleteQuery = row.professional_id
    ? deleteQuery.eq('professional_id', row.professional_id)
    : deleteQuery.is('professional_id', null)
  deleteQuery = row.location_id
    ? deleteQuery.eq('location_id', row.location_id)
    : deleteQuery.is('location_id', null)

  const deleted = await requireUpdatedRowId(deleteQuery, CLOSED_DATE_NOT_FOUND, (error) => {
    console.error('[deleteClosedDate] delete', error.message)
    return CLOSED_DATE_DELETE_FAILED
  })
  if (deleted.error) return { error: deleted.error }

  revalidatePath('/p/dashboard/config/schedule')
  revalidatePath('/p/dashboard/agenda')
  return { success: true }
}

// ── Public (no auth, for booking page) ───────────────────────────────────────

export async function getPublicSchedule(
  businessId: string,
  locationId?: string
): Promise<PublicSchedule> {
  const supabase = await createClient()
  const today = new Date().toISOString().slice(0, 10)

  const fetchForLocation = async (loc: string | null) => {
    const wdQuery = supabase
      .from('business_working_days')
      .select('day_of_week, is_open')
      .eq('business_id', businessId)

    const cdQuery = supabase
      .from('business_closed_dates')
      .select('id, date, reason, professional_id')
      .eq('business_id', businessId)
      .gte('date', today)
      .order('date', { ascending: true })

    if (loc) {
      wdQuery.eq('location_id', loc)
      cdQuery.eq('location_id', loc)
    } else {
      wdQuery.is('location_id', null)
      cdQuery.is('location_id', null)
    }

    const [{ data: wd }, { data: cd }] = await Promise.all([wdQuery, cdQuery])
    return { wd: wd ?? [], cd: cd ?? [] }
  }

  let { wd, cd } = await fetchForLocation(locationId ?? null)
  if (locationId && wd.length === 0 && cd.length === 0) {
    const fallback = await fetchForLocation(null)
    wd = fallback.wd
    cd = fallback.cd
  }

  // Sem linhas em business_working_days: nenhum weekday fechado no nível do negócio.
  // O calendário do profissional usa professional_schedules (vazio = todos fechados).
  // Não fechar os 7 dias aqui — isso se combinaria com a agenda do profissional e
  // bloquearia quem já tem horário próprio em contas sem expediente do negócio.
  const closedWeekdays: number[] =
    wd && wd.length > 0
      ? (wd as WorkingDay[]).filter(d => !d.is_open).map(d => d.day_of_week)
      : []

  return {
    closedWeekdays,
    closedDates: (cd ?? []) as PublicSchedule['closedDates'],
  }
}

function buildPublicScheduleFromRows(
  wd: { day_of_week: number; is_open: boolean }[],
  cd: PublicSchedule['closedDates'],
): PublicSchedule {
  const closedWeekdays: number[] =
    wd && wd.length > 0
      ? wd.filter((d) => !d.is_open).map((d) => d.day_of_week)
      : []

  return {
    closedWeekdays,
    closedDates: cd,
  }
}

/** Busca schedules de várias unidades em batch (2 queries + fallback global). */
export async function getPublicSchedulesForLocations(
  businessId: string,
  locationIds: string[],
): Promise<Record<string, PublicSchedule>> {
  if (locationIds.length === 0) return {}

  const supabase = await createClient()
  const today = new Date().toISOString().slice(0, 10)

  const [{ data: allWd }, { data: allCd }, globalSchedule] = await Promise.all([
    supabase
      .from('business_working_days')
      .select('day_of_week, is_open, location_id')
      .eq('business_id', businessId),
    supabase
      .from('business_closed_dates')
      .select('id, date, reason, professional_id, location_id')
      .eq('business_id', businessId)
      .gte('date', today)
      .order('date', { ascending: true }),
    getPublicSchedule(businessId),
  ])

  const result: Record<string, PublicSchedule> = {}
  for (const locationId of locationIds) {
    const wd =
      (allWd ?? []).filter(
        (row) => (row as { location_id: string | null }).location_id === locationId,
      ) ?? []
    const cd = ((allCd ?? []).filter(
      (row) => (row as { location_id: string | null }).location_id === locationId,
    ) ?? []) as PublicSchedule['closedDates']

    if (wd.length === 0 && cd.length === 0) {
      result[locationId] = globalSchedule
    } else {
      result[locationId] = buildPublicScheduleFromRows(wd, cd)
    }
  }

  return result
}
