'use server'

import { revalidatePath } from 'next/cache'
import { createAdminClient } from '@/lib/db-client/admin'
import { createClient } from '@/lib/db-client/server'
import { resolveOperationalCallerCtx } from '@/lib/dashboard/caller-scope'
import { scopeBookingRequestQuery } from '@/lib/dashboard/operational-booking-scope'
import { attachServiceLocationIds } from '@/lib/actions/services'
import { isServiceAvailableAtLocation } from '@/lib/booking/service-location-scope'
import { isProfessionalLinkedToServiceAtLocation } from '@/lib/booking/effective-services'

export type ScheduleOverrideDTO = {
  id: string
  business_id: string
  professional_id: string
  location_id: string
  override_date: string
  segment_index: number
  start_time: string
  end_time: string
  break_start: string | null
  break_end: string | null
  note: string | null
  is_day_block?: boolean
}

export type ScheduleOverrideBlockedWindowInput = {
  start_time: string
  end_time: string
  label?: string | null
}

export type ScheduleOverrideDayGroup = {
  override_date: string
  location_id: string
  note: string | null
  is_day_block: boolean
  only_this_schedule: boolean
  segments: Array<{
    segment_index: number
    start_time: string
    end_time: string
    break_start: string | null
    break_end: string | null
    blocked_windows: ScheduleOverrideBlockedWindowInput[]
  }>
}

export type ScheduleOverrideSegmentInput = {
  start_time: string
  end_time: string
  break_start?: string | null
  break_end?: string | null
  blocked_windows?: ScheduleOverrideBlockedWindowInput[]
}

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
}

function normalizeHm(t: unknown): string {
  const s = String(t ?? '').trim()
  const m = s.match(/^(\d{1,2}):(\d{2})/)
  if (!m) return ''
  const h = String(Math.min(23, Math.max(0, parseInt(m[1], 10)))).padStart(2, '0')
  const mm = String(Math.min(59, Math.max(0, parseInt(m[2], 10)))).padStart(2, '0')
  return `${h}:${mm}`
}

function parseMinutes(value: string): number {
  const [h, m] = value.split(':').map(Number)
  if (!Number.isFinite(h) || !Number.isFinite(m)) return -1
  return h * 60 + m
}

function parseBlockedWindows(raw: unknown): ScheduleOverrideBlockedWindowInput[] {
  if (!Array.isArray(raw)) return []
  const out: ScheduleOverrideBlockedWindowInput[] = []
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue
    const start = normalizeHm((item as { start_time?: unknown }).start_time)
    const end = normalizeHm((item as { end_time?: unknown }).end_time)
    if (!start || !end) continue
    const labelRaw = (item as { label?: unknown }).label
    const label =
      typeof labelRaw === 'string' && labelRaw.trim() ? labelRaw.trim().slice(0, 80) : null
    out.push({ start_time: start, end_time: end, label })
  }
  return out
}

function validateSegments(segments: ScheduleOverrideSegmentInput[]): string | null {
  if (segments.length === 0) return 'Informe ao menos um período.'
  if (segments.length > 6) return 'No máximo 6 períodos por data.'
  const intervals: { start: number; end: number }[] = []
  for (const seg of segments) {
    const s = parseMinutes(seg.start_time)
    const e = parseMinutes(seg.end_time)
    if (s < 0 || e < 0) return 'Horário inválido.'
    if (e <= s) return 'A saída deve ser depois da entrada em cada período.'
    const hasBreak = Boolean(seg.break_start || seg.break_end)
    if (hasBreak) {
      if (!seg.break_start || !seg.break_end) return 'Informe início e fim da pausa, ou desative a pausa.'
      const bs = parseMinutes(seg.break_start)
      const be = parseMinutes(seg.break_end)
      if (bs < 0 || be < 0) return 'Horário de pausa inválido.'
      if (be <= bs) return 'O fim da pausa deve ser depois do início.'
      if (bs < s || be > e) return 'A pausa deve ficar dentro do período de trabalho.'
    }
    const blockIntervals: { start: number; end: number }[] = []
    for (const block of seg.blocked_windows ?? []) {
      const bs = parseMinutes(block.start_time)
      const be = parseMinutes(block.end_time)
      if (bs < 0 || be < 0) return 'Horário de bloqueio inválido.'
      if (be <= bs) return 'O fim do bloqueio deve ser depois do início.'
      if (bs < s || be > e) return 'Cada bloqueio deve ficar dentro do período de trabalho.'
      if (hasBreak && seg.break_start && seg.break_end) {
        const breakS = parseMinutes(seg.break_start)
        const breakE = parseMinutes(seg.break_end)
        if (bs < breakE && be > breakS) {
          return 'Bloqueios não podem sobrepor a pausa (almoço).'
        }
      }
      blockIntervals.push({ start: bs, end: be })
    }
    for (let i = 0; i < blockIntervals.length; i++) {
      for (let j = i + 1; j < blockIntervals.length; j++) {
        const a = blockIntervals[i]!
        const b = blockIntervals[j]!
        if (a.start < b.end && b.start < a.end) {
          return 'Bloqueios de horário no mesmo período não podem se sobrepor.'
        }
      }
    }
    intervals.push({ start: s, end: e })
  }
  for (let i = 0; i < intervals.length; i++) {
    for (let j = i + 1; j < intervals.length; j++) {
      if (intervals[i]!.start < intervals[j]!.end && intervals[j]!.start < intervals[i]!.end) {
        return 'Períodos do mesmo dia não podem se sobrepor.'
      }
    }
  }
  return null
}

async function assertCanMutateProfessionalAgenda(
  professionalId: string,
): Promise<{ businessId: string } | { error: string }> {
  const { assertGestaoProfessionalAccess } = await import('@/lib/secretariado/gestao-access')
  const gate = await assertGestaoProfessionalAccess(professionalId)
  if ('error' in gate) return { error: gate.error }
  return { businessId: gate.businessId }
}

/**
 * O RLS impede o secretário de gravar professional_schedule_overrides.
 * Depois da checagem de gestão, a escrita usa o cliente admin, sempre filtrada
 * pelo negócio e pelo profissional já autorizados.
 */
async function scheduleOverrideWriter(): Promise<Awaited<ReturnType<typeof createClient>>> {
  const { resolveSecretariadoAccessCtx } = await import('@/lib/secretariado/access')
  const access = await resolveSecretariadoAccessCtx()
  if (access?.isSecretariado) return createAdminClient()
  return createClient()
}

async function assertCanReadProfessional(professionalId: string): Promise<{ businessId: string } | null> {
  const { resolveGestaoProfessionalReadAccess } = await import('@/lib/secretariado/gestao-access')
  return resolveGestaoProfessionalReadAccess(professionalId)
}

function mapRowsToGroups(rows: Record<string, unknown>[]): ScheduleOverrideDayGroup[] {
  const byKey = new Map<string, ScheduleOverrideDayGroup>()
  for (const row of rows) {
    const date = String(row.override_date).slice(0, 10)
    const locationId = String(row.location_id)
    const key = `${date}|${locationId}`
    const note = (row.note as string | null) ?? null
    const isDayBlock = Boolean(row.is_day_block)
    const onlyThisSchedule = Boolean(row.only_this_schedule)
    let group = byKey.get(key)
    if (!group) {
      group = {
        override_date: date,
        location_id: locationId,
        note,
        is_day_block: isDayBlock,
        only_this_schedule: onlyThisSchedule,
        segments: [],
      }
      byKey.set(key, group)
    }
    if (onlyThisSchedule) group.only_this_schedule = true
    if (isDayBlock) {
      group.is_day_block = true
      continue
    }
    group.segments.push({
      segment_index: Number(row.segment_index ?? 0),
      start_time: normalizeHm(row.start_time),
      end_time: normalizeHm(row.end_time),
      break_start: row.break_start != null ? normalizeHm(row.break_start) : null,
      break_end: row.break_end != null ? normalizeHm(row.break_end) : null,
      blocked_windows: parseBlockedWindows(row.blocked_windows),
    })
  }
  return [...byKey.values()]
    .map(g => ({
      ...g,
      segments: g.segments.sort((a, b) => a.segment_index - b.segment_index),
    }))
    .sort((a, b) => a.override_date.localeCompare(b.override_date) || a.location_id.localeCompare(b.location_id))
}

export async function getProfessionalScheduleOverrides(
  professionalId: string,
  opts?: { from?: string; to?: string },
): Promise<{ error: string } | { groups: ScheduleOverrideDayGroup[] }> {
  if (!isUuid(professionalId)) return { error: 'Profissional inválido.' }
  const ctx = await assertCanReadProfessional(professionalId)
  if (!ctx) return { error: 'Acesso negado.' }

  const supabase = await createClient()
  let query = supabase
    .from('professional_schedule_overrides')
    .select(
      'id, business_id, professional_id, location_id, override_date, segment_index, start_time, end_time, break_start, break_end, blocked_windows, is_day_block, only_this_schedule, note',
    )
    .eq('professional_id', professionalId)
    .order('override_date')
    .order('segment_index')

  const from = opts?.from?.slice(0, 10)
  const to = opts?.to?.slice(0, 10)
  if (from && /^\d{4}-\d{2}-\d{2}$/.test(from)) query = query.gte('override_date', from)
  if (to && /^\d{4}-\d{2}-\d{2}$/.test(to)) query = query.lte('override_date', to)

  const { data, error } = await query
  if (error) return { error: 'Não foi possível carregar os atendimentos temporários.' }
  return { groups: mapRowsToGroups((data ?? []) as Record<string, unknown>[]) }
}

export async function getScheduleOverridesForDashboardDateRange(
  startDate: string,
  endDate: string,
): Promise<ScheduleOverrideDTO[]> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) return []

  const ctx = await resolveOperationalCallerCtx()
  if (!ctx) return []

  const supabase = await createClient()
  let query = supabase
    .from('professional_schedule_overrides')
    .select(
      'id, business_id, professional_id, location_id, override_date, segment_index, start_time, end_time, break_start, break_end, note, is_day_block',
    )
    .eq('business_id', ctx.businessId)
    .gte('override_date', startDate)
    .lte('override_date', endDate)
    .order('override_date')
    .order('segment_index')

  query = scopeBookingRequestQuery(query, ctx)

  const { data, error } = await query
  if (error || !data) return []

  return (data as Record<string, unknown>[]).map(row => ({
    id: String(row.id),
    business_id: String(row.business_id),
    professional_id: String(row.professional_id),
    location_id: String(row.location_id),
    override_date: String(row.override_date).slice(0, 10),
    segment_index: Number(row.segment_index ?? 0),
    start_time: normalizeHm(row.start_time),
    end_time: normalizeHm(row.end_time),
    break_start: row.break_start != null ? normalizeHm(row.break_start) : null,
    break_end: row.break_end != null ? normalizeHm(row.break_end) : null,
    note: (row.note as string | null) ?? null,
  }))
}

export type PublicOverrideSchedulingContext = {
  /** locationId → profissionais com override futuro nessa unidade */
  locationProfessionals: Record<string, string[]>
  /** locationId → profId → datas YYYY-MM-DD */
  overrideDatesByLocation: Record<string, Record<string, string[]>>
  /** profId → datas (todas as unidades — legado) */
  overrideDatesByProfessional: Record<string, string[]>
}

function setsToSortedArrays(map: Record<string, Set<string>>): Record<string, string[]> {
  const out: Record<string, string[]> = {}
  for (const [key, set] of Object.entries(map)) {
    out[key] = [...set].sort()
  }
  return out
}

/** Contexto público de overrides: unidades, datas por unidade e por profissional. */
export async function getPublicOverrideSchedulingContext(
  professionalIds: string[],
): Promise<PublicOverrideSchedulingContext> {
  if (professionalIds.length === 0) {
    return {
      locationProfessionals: {},
      overrideDatesByLocation: {},
      overrideDatesByProfessional: {},
    }
  }

  const supabase = await createClient()
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const todayYmd = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`

  const { data } = await supabase
    .from('professional_schedule_overrides')
    .select('professional_id, override_date, location_id, is_day_block')
    .in('professional_id', professionalIds)
    .gte('override_date', todayYmd)

  const locationProfSets: Record<string, Set<string>> = {}
  const byLocationProfSets: Record<string, Record<string, Set<string>>> = {}
  const byProfSets: Record<string, Set<string>> = {}

  for (const row of (data ?? []) as Array<{
    professional_id: string
    override_date: string
    location_id: string
    is_day_block?: boolean
  }>) {
    if (row.is_day_block) continue
    const pid = row.professional_id
    const locId = String(row.location_id)
    const d = String(row.override_date).slice(0, 10)
    if (!isUuid(locId)) continue

    if (!locationProfSets[locId]) locationProfSets[locId] = new Set()
    locationProfSets[locId].add(pid)

    if (!byLocationProfSets[locId]) byLocationProfSets[locId] = {}
    if (!byLocationProfSets[locId][pid]) byLocationProfSets[locId][pid] = new Set()
    byLocationProfSets[locId][pid].add(d)

    if (!byProfSets[pid]) byProfSets[pid] = new Set()
    byProfSets[pid].add(d)
  }

  const locationProfessionals: Record<string, string[]> = {}
  for (const [locId, set] of Object.entries(locationProfSets)) {
    locationProfessionals[locId] = [...set]
  }

  const overrideDatesByLocation: Record<string, Record<string, string[]>> = {}
  for (const [locId, profMap] of Object.entries(byLocationProfSets)) {
    overrideDatesByLocation[locId] = setsToSortedArrays(profMap)
  }

  return {
    locationProfessionals,
    overrideDatesByLocation,
    overrideDatesByProfessional: setsToSortedArrays(byProfSets),
  }
}

/** Mapa profId → datas YYYY-MM-DD com override (para calendário público). */
export async function getPublicProfessionalOverrideDates(
  professionalIds: string[],
  locationId?: string,
): Promise<Record<string, string[]>> {
  if (professionalIds.length === 0) return {}

  if (locationId && isUuid(locationId)) {
    const ctx = await getPublicOverrideSchedulingContext(professionalIds)
    return ctx.overrideDatesByLocation[locationId] ?? {}
  }

  const ctx = await getPublicOverrideSchedulingContext(professionalIds)
  return ctx.overrideDatesByProfessional
}

export async function saveProfessionalScheduleOverride(input: {
  professionalId: string
  locationId: string
  overrideDates: string[]
  segments: ScheduleOverrideSegmentInput[]
  note?: string | null
  isDayBlock?: boolean
  onlyThisSchedule?: boolean
}): Promise<{ error: string } | { success: true }> {
  const { professionalId, locationId, overrideDates, segments, note, isDayBlock, onlyThisSchedule } = input
  if (!isUuid(professionalId) || !isUuid(locationId)) return { error: 'Dados inválidos.' }

  const gate = await assertCanMutateProfessionalAgenda(professionalId)
  if ('error' in gate) return gate

  const dates = [...new Set(overrideDates.map(d => d.trim().slice(0, 10)))].filter(d =>
    /^\d{4}-\d{2}-\d{2}$/.test(d),
  )
  if (dates.length === 0) return { error: 'Informe ao menos uma data válida.' }

  const today = new Date()
  today.setHours(0, 0, 0, 0)
  for (const d of dates) {
    const dt = new Date(`${d}T12:00:00`)
    if (dt < today) return { error: 'Não é possível criar atendimento temporário em datas passadas.' }
  }

  const normalizedSegments = isDayBlock
    ? []
    : segments.map((seg, idx) => ({
        segment_index: idx,
        start_time: normalizeHm(seg.start_time),
        end_time: normalizeHm(seg.end_time),
        break_start: seg.break_start ? normalizeHm(seg.break_start) : null,
        break_end: seg.break_end ? normalizeHm(seg.break_end) : null,
        blocked_windows: (seg.blocked_windows ?? []).map(b => ({
          start_time: normalizeHm(b.start_time),
          end_time: normalizeHm(b.end_time),
          label: b.label?.trim().slice(0, 80) || null,
        })),
      }))
  if (!isDayBlock) {
    const segErr = validateSegments(normalizedSegments)
    if (segErr) return { error: segErr }
  }

  const supabase = await createClient()
  const { data: loc } = await supabase
    .from('business_locations')
    .select('id')
    .eq('id', locationId)
    .eq('business_id', gate.businessId)
    .maybeSingle()
  if (!loc) return { error: 'Unidade inválida.' }

  if (!isDayBlock) {
    const { data: rawServices } = await supabase
      .from('business_services')
      .select('id, is_active, location_id')
      .eq('business_id', gate.businessId)
      .eq('is_active', true)

    const services = await attachServiceLocationIds(supabase, rawServices ?? [])
    const catalogAtLocation = services.filter(s => isServiceAvailableAtLocation(s, locationId))

    if (catalogAtLocation.length === 0) {
      return {
        error: 'Não há serviços vinculados a esta unidade. Cadastre ou associe um serviço antes de salvar.',
      }
    }

    const { data: profLinks } = await supabase
      .from('professional_services')
      .select('service_id, location_id')
      .eq('professional_id', professionalId)

    const linkRows = (profLinks ?? []).map(
      (r: { service_id: string; location_id: string | null }) => ({
        professional_id: professionalId,
        service_id: r.service_id,
        location_id: r.location_id,
      }),
    )

    const hasEnabledService = catalogAtLocation.some(s =>
      isProfessionalLinkedToServiceAtLocation(professionalId, s.id, locationId, linkRows),
    )

    if (!hasEnabledService) {
      return {
        error: 'Este profissional não tem serviços habilitados nesta unidade. Configure na aba Serviços.',
      }
    }
  }

  const writer = await scheduleOverrideWriter()

  for (const overrideDate of dates) {
    const { error: deleteError } = await writer
      .from('professional_schedule_overrides')
      .delete()
      .eq('business_id', gate.businessId)
      .eq('professional_id', professionalId)
      .eq('location_id', locationId)
      .eq('override_date', overrideDate)
    if (deleteError) return { error: 'Não foi possível salvar o atendimento temporário.' }

    const rows = isDayBlock
      ? [
          {
            business_id: gate.businessId,
            professional_id: professionalId,
            location_id: locationId,
            override_date: overrideDate,
            segment_index: 0,
            start_time: '00:00:00',
            end_time: '23:59:00',
            break_start: null,
            break_end: null,
            blocked_windows: [],
            is_day_block: true,
            only_this_schedule: false,
            note: note?.trim().slice(0, 500) || null,
          },
        ]
      : normalizedSegments.map(seg => ({
          business_id: gate.businessId,
          professional_id: professionalId,
          location_id: locationId,
          override_date: overrideDate,
          segment_index: seg.segment_index,
          start_time: `${seg.start_time}:00`,
          end_time: `${seg.end_time}:00`,
          break_start: seg.break_start && seg.break_end ? `${seg.break_start}:00` : null,
          break_end: seg.break_start && seg.break_end ? `${seg.break_end}:00` : null,
          blocked_windows: seg.blocked_windows ?? [],
          is_day_block: false,
          only_this_schedule: onlyThisSchedule ?? false,
          note: note?.trim().slice(0, 500) || null,
        }))

    const { error } = await writer.from('professional_schedule_overrides').insert(rows)
    if (error) return { error: 'Não foi possível salvar o atendimento temporário.' }
  }

  revalidatePath('/p/dashboard/my-schedule')
  revalidatePath('/b/dashboard/professionals')
  revalidatePath('/p/dashboard/agenda')
  return { success: true }
}

export async function deleteProfessionalScheduleOverrideGroup(input: {
  professionalId: string
  locationId: string
  overrideDate: string
}): Promise<{ error: string } | { success: true }> {
  const { professionalId, locationId, overrideDate } = input
  if (!isUuid(professionalId) || !isUuid(locationId)) return { error: 'Dados inválidos.' }
  const date = overrideDate.trim().slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { error: 'Data inválida.' }

  const gate = await assertCanMutateProfessionalAgenda(professionalId)
  if ('error' in gate) return gate

  const writer = await scheduleOverrideWriter()
  const { error } = await writer
    .from('professional_schedule_overrides')
    .delete()
    .eq('business_id', gate.businessId)
    .eq('professional_id', professionalId)
    .eq('location_id', locationId)
    .eq('override_date', date)

  if (error) return { error: 'Não foi possível remover o atendimento temporário.' }

  revalidatePath('/p/dashboard/my-schedule')
  revalidatePath('/b/dashboard/professionals')
  revalidatePath('/p/dashboard/agenda')
  return { success: true }
}
