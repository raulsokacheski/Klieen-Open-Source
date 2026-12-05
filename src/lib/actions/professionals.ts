'use server'

import { revalidatePath } from 'next/cache'
import { resolveAutoAcceptRequests } from '@/lib/booking/auto-accept-default'
import { getServerUser } from '@/lib/auth/server-user'
import { createClient } from '@/lib/db-client/server'
import { createAdminClient } from '@/lib/db-client/admin'
import { sendAuthInviteEmail } from '@/lib/auth/send-auth-invite-email'
import { sendProfessionalInviteNoticeEmail } from '@/lib/email/professional-invite-notice'
import { getUserBusiness, switchBusiness } from './business'
import { getLocations } from './locations'
import { requireUpdatedRowId } from './require-updated-row'
import { professionalOneLineLabel, normalizePracticeAreas } from '@/lib/professional-display'
import { PUBLIC_DESCRIPTION_MAX_LENGTH } from '@/lib/public-description-paragraphs'
import { normalizeBrazilPhoneDigits } from '@/lib/phone/normalize-brazil-phone'
import { PROFESSIONAL_TYPE_SECRETARIADO } from '@/lib/professional-type'
import { normalizeLogoLayout } from '@/lib/logo-layout'
import type { ScheduleCycleWeeks, SchedulePhase } from '@/lib/scheduling/fortnight'
import {
  normalizeFacebookUrl,
  normalizeInstagramHandle,
  normalizeLinkedinUrl,
} from '@/lib/social-links'
import {
  normalizeProfessionalRegistry,
  professionalRegistryValidationError,
} from '@/lib/constants/profession-registry'
import {
  BUSINESS_ASSETS_BUCKET,
  removeMediaUrlsBestEffort,
  removeReplacedMediaBestEffort,
} from '@/lib/storage/media-cleanup'
import { buildClosedWeekdaysMap } from '@/lib/booking/closed-weekdays'
import {
  resolveSecretariadoPermissions,
  sanitizeSecretariadoOverrides,
  isSecretariadoTemplate,
  type SecretariadoModuleOverrides,
  type SecretariadoPermissions,
  type SecretariadoTemplate,
} from '@/lib/secretariado/permissions'

export type { SecretariadoTemplate, SecretariadoModuleOverrides, SecretariadoPermissions } from '@/lib/secretariado/permissions'

/** Evita expor mensagens internas do PostgREST/Postgres ao cliente; registra no servidor. */
function mapProfessionalPersistError(
  operation: string,
  error: { message?: string; code?: string; details?: string | null },
): string {
  const code = error.code ?? ''
  const msg = (error.message ?? '').toLowerCase()
  const details = (error.details ?? '').toLowerCase()
  const haystack = `${code} ${msg} ${details}`

  if (
    code === '23503' ||
    haystack.includes('foreign key') ||
    haystack.includes('violates foreign key constraint') ||
    haystack.includes('chave estrangeira')
  ) {
    return 'Não foi possível salvar: falta um vínculo válido (por exemplo, negócio inexistente ou sessão desatualizada). Recarregue a página e tente de novo.'
  }

  if (code === 'PGRST116') {
    return 'O registro não pôde ser confirmado após salvar. Recarregue a página e tente novamente.'
  }

  if (
    code === 'PGRST200' ||
    haystack.includes('recurso relacionado') ||
    haystack.includes('related resource') ||
    haystack.includes('could not find') ||
    haystack.includes('relationship') ||
    haystack.includes('embedding')
  ) {
    return 'Erro ao consultar dados relacionados. Recarregue a página. Se continuar (por exemplo após migração), contacte o suporte para atualizar o cache da API.'
  }

  console.error(`[${operation}]`, code, error.message, error.details)
  return 'Não foi possível salvar o profissional. Tente novamente.'
}

export type ProfessionalData = {
  id: string
  name: string
  profession: string | null
  /** Registro no conselho (CRM, CROO, COREN…). */
  professional_registry: string | null
  practice_areas: string[]
  /** Linha única derivada (profissão · áreas); útil para UI e convites. */
  specialty: string | null
  avatar_url: string | null
  logo_url: string | null
  logo_layout: 'square' | 'horizontal'
  /** Texto opcional na página pública de agendamento (modal Ver perfil). */
  public_description: string | null
  instagram: string | null
  facebook: string | null
  linkedin: string | null
  is_active: boolean
  /** Quando false, ativo no painel mas oculto na página pública de agendamento. */
  show_on_public_page: boolean
  linked_user_email: string | null
  /** Telefone interno (painel); armazenado em `business_professional_private`. */
  phone: string | null
  /** Telefone opcional no cabeçalho de receita/documentos clínicos. */
  prescription_phone: string | null
  /** Quando false, trava geral: sem WhatsApp transacional/automático (manual permitido). */
  booking_notifications_enabled: boolean
  /** Quando false, sem lembretes automáticos 24h/perto. */
  advance_reminders_enabled: boolean
  /** Quando false, sem aviso automático da agenda de amanhã (18h). */
  agenda_preview_enabled: boolean
}

export type ProfessionalInviteData = {
  id: string
  professionalId: string
  businessId: string
  businessName: string
  professionalName: string
  professionalSpecialty: string | null
  professionalAvatarUrl: string | null
  invitedEmail: string
  status: 'pending' | 'accepted' | 'rejected'
  createdAt: string
}

export type ProfessionalFormState =
  | { error: string }
  | {
      success: true
      professional: ProfessionalData
      inviteError?: string
      pendingInvite?: { id: string; invited_email: string } | null
    }
  | undefined

// ── Professional schedule type ─────────────────────────────────────────────

export type ProfScheduleSegment = {
  segment_index: number
  start_time: string // 'HH:MM'
  end_time: string
  /** Pausa dentro deste período (ex.: almoço). Ambos nulos = sem pausa. */
  break_start: string | null
  break_end: string | null
}

export type ProfScheduleDay = {
  day_of_week: number // 0=Sun … 6=Sat
  is_working: boolean
  /** Períodos ordenados; vazio quando o dia está desligado. */
  segments: ProfScheduleSegment[]
  /**
   * -1 = todas as semanas (padrão).
   * 0..3 = fase A/B/C/D conforme `schedule_cycle_weeks` e `fortnight_anchor_date`.
   */
  fortnight_phase: SchedulePhase
  /** 1 = semanal; 2 = quinzenal A/B; 3 = A/B/C; 4 = mensal A/B/C/D. */
  schedule_cycle_weeks: ScheduleCycleWeeks
  /** Fases marcadas para receber o horário ao salvar (multi-seleção na UI). */
  cycle_phases?: SchedulePhase[]
  /** Horários distintos por fase ao alternar o editor (somente UI). */
  segments_by_phase?: Partial<Record<SchedulePhase, ProfScheduleSegment[]>>
}

export type ProfessionalLocationScheduleRow = {
  day_of_week: number
  segment_index: number
  start_time: string
  end_time: string
  location_id: string | null
  location_name: string | null
  fortnight_phase: SchedulePhase
  schedule_cycle_weeks: ScheduleCycleWeeks
}

/** Bloco somente leitura: horários por unidade (painel profissional). */
export type ProfessionalScheduleOverviewSegment = {
  start_time: string
  end_time: string
  break_start: string | null
  break_end: string | null
}

export type ProfessionalScheduleOverviewDay = {
  day_of_week: number
  segments: ProfessionalScheduleOverviewSegment[]
  fortnight_phase: SchedulePhase
  schedule_cycle_weeks: ScheduleCycleWeeks
}

export type ProfessionalScheduleOverviewBlock = {
  locationId: string | null
  locationLabel: string
  workingDays: ProfessionalScheduleOverviewDay[]
}

function coerceSchedulePhase(v: unknown): SchedulePhase {
  const n = Number(v)
  if (n === 0 || n === 1 || n === 2 || n === 3) return n
  return -1
}

function coerceScheduleCycleWeeks(v: unknown, phase: SchedulePhase): ScheduleCycleWeeks {
  const n = Number(v)
  if (n === 4) return 4
  if (n === 3) return 3
  if (n === 2) return 2
  if (phase >= 0) {
    if (phase <= 1) return 2
    if (phase === 2) return 3
    return 4
  }
  return 1
}

function normalizeScheduleDayCycle(
  phase: SchedulePhase,
  cycleWeeks: ScheduleCycleWeeks,
): { fortnight_phase: SchedulePhase; schedule_cycle_weeks: ScheduleCycleWeeks } {
  if (phase === -1 || cycleWeeks <= 1) {
    return { fortnight_phase: -1, schedule_cycle_weeks: 1 }
  }
  const cycle: ScheduleCycleWeeks =
    cycleWeeks === 4 ? 4 : cycleWeeks === 3 ? 3 : 2
  const maxPhase = (cycle - 1) as SchedulePhase
  const clamped = Math.min(Math.max(phase, 0), maxPhase) as SchedulePhase
  return { fortnight_phase: clamped, schedule_cycle_weeks: cycle }
}

function profScheduleDaysFromDbRows(
  rows: Array<{
    day_of_week: number
    start_time: unknown
    end_time: unknown
    segment_index: number
    break_start: unknown
    break_end: unknown
    fortnight_phase?: unknown
    schedule_cycle_weeks?: unknown
  }>,
): ProfScheduleDay[] {
  const toHHMM = (t: unknown) => String(t ?? '').slice(0, 5) || '08:00'
  type PhaseKey = `${number}:${SchedulePhase}`
  const byDayPhase = new Map<PhaseKey, ProfScheduleSegment[]>()
  const cycleByDay = new Map<number, ScheduleCycleWeeks>()

  for (const row of rows) {
    const phase = coerceSchedulePhase(row.fortnight_phase)
    const cycle = coerceScheduleCycleWeeks(row.schedule_cycle_weeks, phase)
    const key = `${row.day_of_week}:${phase}` as PhaseKey
    if (!cycleByDay.has(row.day_of_week)) cycleByDay.set(row.day_of_week, cycle)
    const list = byDayPhase.get(key) ?? []
    list.push({
      segment_index: Number(row.segment_index ?? 0),
      start_time: toHHMM(row.start_time),
      end_time: toHHMM(row.end_time),
      break_start:
        row.break_start != null && String(row.break_start).length > 0 ? toHHMM(row.break_start) : null,
      break_end:
        row.break_end != null && String(row.break_end).length > 0 ? toHHMM(row.break_end) : null,
    })
    byDayPhase.set(key, list)
  }

  return [0, 1, 2, 3, 4, 5, 6].map(d => {
    const phaseKeys = [...byDayPhase.keys()].filter(k => k.startsWith(`${d}:`))
    if (phaseKeys.length === 0) {
      return {
        day_of_week: d,
        is_working: false,
        segments: [],
        fortnight_phase: -1 as SchedulePhase,
        schedule_cycle_weeks: 1 as ScheduleCycleWeeks,
      }
    }

    const segmentsByPhase: Partial<Record<SchedulePhase, ProfScheduleSegment[]>> = {}
    const phasesFound: SchedulePhase[] = []
    for (const key of phaseKeys) {
      const phase = Number(key.split(':')[1]) as SchedulePhase
      const segs = (byDayPhase.get(key) ?? []).sort((a, b) => a.segment_index - b.segment_index)
      segmentsByPhase[phase] = segs
      phasesFound.push(phase)
    }

    const rotatingPhases = phasesFound.filter(p => p >= 0).sort((a, b) => a - b)
    const viewPhase = (rotatingPhases[0] ?? phasesFound[0] ?? -1) as SchedulePhase
    const cycle = cycleByDay.get(d) ?? 1
    const normalized = normalizeScheduleDayCycle(viewPhase, cycle)

    return {
      day_of_week: d,
      is_working: true,
      segments: segmentsByPhase[viewPhase] ?? [],
      fortnight_phase: normalized.fortnight_phase,
      schedule_cycle_weeks: normalized.schedule_cycle_weeks,
      cycle_phases: rotatingPhases.length > 0 ? rotatingPhases : undefined,
      segments_by_phase: segmentsByPhase,
    }
  })
}

function defaultProfSchedule(): ProfScheduleDay[] {
  return [0, 1, 2, 3, 4, 5, 6].map(d => ({
    day_of_week: d,
    is_working: false,
    segments: [],
    fortnight_phase: -1 as SchedulePhase,
    schedule_cycle_weeks: 1 as ScheduleCycleWeeks,
  }))
}

function parseProfScheduleMinutes(value: string): number {
  const [h, m] = value.split(':').map(Number)
  if (!Number.isFinite(h) || !Number.isFinite(m)) return -1
  return h * 60 + m
}

function validateWorkingProfDay(d: ProfScheduleDay): string | null {
  if (!d.segments.length) return 'Cada dia ativo precisa de pelo menos um período.'
  if (d.segments.length > 6) return 'No máximo 6 períodos por dia.'
  const sorted = [...d.segments].sort(
    (a, b) =>
      parseProfScheduleMinutes(a.start_time) - parseProfScheduleMinutes(b.start_time) ||
      a.segment_index - b.segment_index,
  )
  const intervals: { start: number; end: number }[] = []
  for (const seg of sorted) {
    const s = parseProfScheduleMinutes(seg.start_time)
    const e = parseProfScheduleMinutes(seg.end_time)
    if (s < 0 || e < 0) return 'Horário inválido.'
    if (e <= s) return 'A saída deve ser depois da entrada em cada período.'
    const hasBreak = Boolean(seg.break_start || seg.break_end)
    if (hasBreak) {
      if (!seg.break_start || !seg.break_end) return 'Informe início e fim da pausa, ou desative a pausa.'
      const bs = parseProfScheduleMinutes(seg.break_start)
      const be = parseProfScheduleMinutes(seg.break_end)
      if (bs < 0 || be < 0) return 'Horário de pausa inválido.'
      if (be <= bs) return 'O fim da pausa deve ser depois do início.'
      if (bs < s || be > e) return 'A pausa deve ficar dentro do período de trabalho.'
    }
    intervals.push({ start: s, end: e })
  }
  for (let i = 0; i < intervals.length; i++) {
    for (let j = i + 1; j < intervals.length; j++) {
      if (intervals[i].start < intervals[j].end && intervals[j].start < intervals[i].end) {
        return 'Períodos do mesmo dia não podem se sobrepor.'
      }
    }
  }
  return null
}

function normalizeInviteEmailField(raw: string | null | undefined): string | null {
  const t = (raw ?? '').trim().toLowerCase()
  if (!t) return null
  if (!t.includes('@')) return null
  return t
}

function parsePracticeAreasFromForm(formData: FormData): string[] {
  const list = formData.getAll('practice_areas').map((v) => String(v).trim()).filter(Boolean)
  return [...new Set(list)]
}

function mapProfessionalDataRow(row: {
  id: string
  name: string
  profession?: string | null
  professional_registry?: string | null
  practice_areas?: unknown
  specialty?: string | null
  avatar_url: string | null
  logo_url?: string | null
  logo_layout?: string | null
  public_description?: string | null
  instagram?: string | null
  facebook?: string | null
  linkedin?: string | null
  is_active: boolean
  show_on_public_page?: boolean | null
  linked_user_email: string | null
  booking_notifications_enabled?: boolean | null
  advance_reminders_enabled?: boolean | null
  agenda_preview_enabled?: boolean | null
}): Omit<ProfessionalData, 'phone' | 'prescription_phone'> {
  const practice_areas = normalizePracticeAreas(row.practice_areas)
  const profession = row.profession ?? null
  const professional_registry =
    typeof row.professional_registry === 'string' && row.professional_registry.trim()
      ? row.professional_registry.trim()
      : null
  const rawDesc = row.public_description
  const public_description =
    typeof rawDesc === 'string' && rawDesc.trim() ? rawDesc.trim() : null
  return {
    id: row.id,
    name: row.name,
    profession,
    professional_registry,
    practice_areas,
    specialty: professionalOneLineLabel(
      profession,
      practice_areas,
      row.specialty ?? null,
      professional_registry,
    ),
    avatar_url: row.avatar_url,
    logo_url:
      typeof row.logo_url === 'string' && row.logo_url.trim() ? row.logo_url.trim() : null,
    logo_layout: normalizeLogoLayout(row.logo_layout),
    public_description,
    instagram:
      typeof row.instagram === 'string' && row.instagram.trim() ? row.instagram.trim() : null,
    facebook:
      typeof row.facebook === 'string' && row.facebook.trim() ? row.facebook.trim() : null,
    linkedin:
      typeof row.linkedin === 'string' && row.linkedin.trim() ? row.linkedin.trim() : null,
    is_active: row.is_active,
    show_on_public_page: row.show_on_public_page !== false,
    linked_user_email: row.linked_user_email,
    booking_notifications_enabled: row.booking_notifications_enabled !== false,
    advance_reminders_enabled: row.advance_reminders_enabled !== false,
    agenda_preview_enabled: row.agenda_preview_enabled !== false,
  }
}

async function upsertProfessionalPrivatePhone(
  supabase: Awaited<ReturnType<typeof createClient>>,
  professionalId: string,
  phone: string | null,
  prescriptionPhone: string | null,
): Promise<{ error: { message: string } | null }> {
  const { error } = await supabase.from('business_professional_private').upsert(
    {
      professional_id: professionalId,
      phone,
      prescription_phone: prescriptionPhone,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'professional_id' }
  )
  return { error }
}

/**
 * Resolves access context for a specific professional.
 * - Owner: professional must belong to their business.
 * - Linked professional: can only access their own profile.
 * Returns null if access is denied.
 */
async function resolveCallerCtxForProfId(professionalId: string): Promise<{ businessId: string } | null> {
  const { resolveGestaoProfessionalReadAccess } = await import('@/lib/secretariado/gestao-access')
  return resolveGestaoProfessionalReadAccess(professionalId)
}

/** Dono, profissional vinculado (própria linha) ou secretariado (profissionais assistidos). */
async function assertCallerCanSetProfessionalOwnPreference(
  professionalId: string,
): Promise<
  | { businessId: string; client: 'user' | 'admin' }
  | { error: string }
> {
  const { getAccountBusinessContext } = await import('@/lib/actions/account-context')
  const accountCtx = await getAccountBusinessContext()

  // Secretaria no negócio vinculado — prioridade sobre negócio próprio (actingAsLinked).
  if (accountCtx.actingAsLinked && accountCtx.linkedProf?.is_temp) {
    const linked = accountCtx.linkedProf
    const assistedIds = linked.assistedProfessionals.map((p) => p.id)
    if (assistedIds.length === 0 || !assistedIds.includes(professionalId)) {
      return { error: 'Acesso negado.' }
    }

    const supabase = await createClient()
    const { data: row } = await supabase
      .from('business_professionals')
      .select('id, professional_type')
      .eq('id', professionalId)
      .eq('business_id', linked.businessId)
      .maybeSingle()
    if (!row || row.professional_type === PROFESSIONAL_TYPE_SECRETARIADO) {
      return { error: 'Acesso negado.' }
    }

    return { businessId: linked.businessId, client: 'admin' }
  }

  const ownerBiz = accountCtx.ownedBusiness
  if (ownerBiz && !accountCtx.actingAsLinked) {
    const supabase = await createClient()
    const { data: row } = await supabase
      .from('business_professionals')
      .select('id')
      .eq('id', professionalId)
      .eq('business_id', ownerBiz.id)
      .maybeSingle()
    if (!row) return { error: 'Acesso negado.' }
    return { businessId: ownerBiz.id, client: 'user' }
  }

  const linked = accountCtx.linkedProf ?? (await getLinkedProfessionalContext())
  if (!linked || linked.professionalId !== professionalId) return { error: 'Acesso negado.' }
  return { businessId: linked.businessId, client: 'user' }
}

/**
 * Profissionais ativos (não secretariado) com agenda em alguma das unidades permitidas.
 */
export async function getAssistedProfessionalsForSecretariado(
  businessId: string,
  secretariadoProfessionalId: string,
  locationIds?: string[],
): Promise<ProfessionalSummary[]> {
  const { getProfessionalAgendaLocationIds } = await import('./professional-agenda-locations')
  const resolvedLocationIds =
    locationIds ?? (await getProfessionalAgendaLocationIds(secretariadoProfessionalId))
  if (resolvedLocationIds.length === 0) return []

  const supabase = await createClient()

  const [
    { data: scheduleAtLocations },
    { data: scheduleGlobal },
    { data: bookingRows },
  ] = await Promise.all([
    supabase
      .from('professional_schedules')
      .select('professional_id, location_id')
      .in('location_id', resolvedLocationIds),
    supabase
      .from('professional_schedules')
      .select('professional_id, location_id')
      .is('location_id', null),
    supabase
      .from('booking_requests')
      .select('professional_id')
      .eq('business_id', businessId)
      .in('location_id', resolvedLocationIds)
      .not('professional_id', 'is', null),
  ])

  const scheduleRows = [...(scheduleAtLocations ?? []), ...(scheduleGlobal ?? [])]

  const profIdSet = new Set<string>()
  for (const row of scheduleRows ?? []) {
    const id = row.professional_id as string
    if (!id || id === secretariadoProfessionalId) continue
    const locId = row.location_id as string | null
    if (locId == null || resolvedLocationIds.includes(locId)) {
      profIdSet.add(id)
    }
  }
  for (const row of bookingRows ?? []) {
    const id = row.professional_id as string
    if (id && id !== secretariadoProfessionalId) profIdSet.add(id)
  }

  const profIds = [...profIdSet]
  if (profIds.length === 0) return []

  const { data: profs } = await supabase
    .from('business_professionals')
    .select('id, name, profession, practice_areas, specialty, avatar_url, professional_type')
    .eq('business_id', businessId)
    .eq('is_active', true)
    .in('id', profIds)
    .neq('professional_type', PROFESSIONAL_TYPE_SECRETARIADO)
    .order('sort_order', { ascending: true })
    .order('name', { ascending: true })

  return (profs ?? []).map((p) => {
    const areas = normalizePracticeAreas((p as { practice_areas?: unknown }).practice_areas)
    const profession = (p as { profession?: string | null }).profession ?? null
    return {
      id: p.id,
      name: p.name,
      profession,
      practice_areas: areas,
      specialty: professionalOneLineLabel(profession, areas, (p as { specialty?: string | null }).specialty ?? null),
      avatar_url: p.avatar_url ?? null,
    }
  })
}

export async function setProfessionalAutoAccept(
  professionalId: string,
  enabled: boolean,
): Promise<{ error?: string }> {
  const auth = await assertCallerCanSetProfessionalOwnPreference(professionalId)
  if ('error' in auth) return { error: auth.error }

  const supabase =
    auth.client === 'admin' ? createAdminClient() : await createClient()
  const { error } = await supabase
    .from('business_professionals')
    .update({ auto_accept_requests: enabled })
    .eq('id', professionalId)
    .eq('business_id', auth.businessId)

  if (error) return { error: 'Não foi possível concluir a operação. Tente novamente.' }

  revalidatePath('/p/dashboard/requests')
  revalidatePath('/p/dashboard/config/geral')
  revalidatePath('/p/dashboard')
  return {}
}

/** Mapa professionalId → aceite automático ativo (profissionais ativos do negócio). */
export async function getProfessionalAutoAcceptMap(
  businessId: string,
): Promise<Record<string, boolean>> {
  const supabase = await createClient()
  const { data } = await supabase
    .from('business_professionals')
    .select('id, auto_accept_requests')
    .eq('business_id', businessId)
    .eq('is_active', true)

  const map: Record<string, boolean> = {}
  for (const row of (data ?? []) as { id: string; auto_accept_requests: boolean | null }[]) {
    map[row.id] = resolveAutoAcceptRequests(row.auto_accept_requests)
  }
  return map
}

export type CalendarDefaultView = 'week' | 'month'

export async function setProfessionalDefaultCalendarView(
  professionalId: string,
  view: CalendarDefaultView,
): Promise<{ error?: string }> {
  if (view !== 'week' && view !== 'month') {
    return { error: 'Modo de visualização inválido.' }
  }

  const auth = await assertCallerCanSetProfessionalOwnPreference(professionalId)
  if ('error' in auth) return { error: auth.error }

  const supabase = await createClient()
  const { error } = await supabase
    .from('business_professionals')
    .update({ default_calendar_view: view })
    .eq('id', professionalId)
    .eq('business_id', auth.businessId)

  if (error) return { error: 'Não foi possível concluir a operação. Tente novamente.' }

  revalidatePath('/p/dashboard/agenda')
  revalidatePath('/p/dashboard/config/geral')
  revalidatePath('/p/dashboard')
  revalidatePath('/b/dashboard/professionals')
  return {}
}

/** Mapa professionalId → visualização padrão da agenda. */
export async function getProfessionalDefaultCalendarViewMap(
  businessId: string,
): Promise<Record<string, CalendarDefaultView>> {
  const supabase = await createClient()
  const { data } = await supabase
    .from('business_professionals')
    .select('id, default_calendar_view')
    .eq('business_id', businessId)
    .eq('is_active', true)

  const map: Record<string, CalendarDefaultView> = {}
  for (const row of (data ?? []) as { id: string; default_calendar_view: string | null }[]) {
    map[row.id] = row.default_calendar_view === 'month' ? 'month' : 'week'
  }
  return map
}

/** Dono ou secretário com b_gestao no escopo do profissional assistido. */
async function assertCallerCanMutateProfessionalAgenda(professionalId: string): Promise<{ error?: string }> {
  const { assertGestaoProfessionalAccess } = await import('@/lib/secretariado/gestao-access')
  const gate = await assertGestaoProfessionalAccess(professionalId)
  if ('error' in gate) return { error: gate.error }
  return {}
}

/** Dono ou secretário com b_gestao no escopo do profissional assistido. */
async function assertCallerCanMutateProfessionalServices(professionalId: string): Promise<{ error?: string }> {
  const { assertGestaoProfessionalAccess } = await import('@/lib/secretariado/gestao-access')
  const gate = await assertGestaoProfessionalAccess(professionalId)
  if ('error' in gate) return { error: gate.error }
  return {}
}

/** Create or update a professional (used with useActionState) */
export async function saveProfessional(
  _prevState: ProfessionalFormState,
  formData: FormData
): Promise<ProfessionalFormState> {
  const business = await getUserBusiness()
  if (!business) return { error: 'Negócio não encontrado.' }

  const id = (formData.get('id') as string | null)?.trim() ?? ''
  const name = (formData.get('name') as string).trim()
  const profession = (formData.get('profession') as string | null)?.trim() ?? ''
  const professionalRegistryRaw =
    (formData.get('professional_registry') as string | null)?.trim() ?? ''
  const professional_registry = normalizeProfessionalRegistry(professionalRegistryRaw)
  if (professionalRegistryRaw && !professional_registry) {
    return { error: professionalRegistryValidationError() }
  }
  const practice_areas = parsePracticeAreasFromForm(formData)
  const avatar_url = (formData.get('avatar_url') as string | null)?.trim() || null
  const logo_url = (formData.get('logo_url') as string | null)?.trim() || null
  const logo_layout = normalizeLogoLayout(formData.get('logo_layout'))
  const phoneRaw = ((formData.get('phone') as string | null) ?? '').trim()
  let phone: string | null = null
  if (phoneRaw) {
    const n = normalizeBrazilPhoneDigits(phoneRaw)
    if (!n) return { error: 'Telefone interno inválido.' }
    phone = n
  }
  const prescriptionPhoneRaw = ((formData.get('prescription_phone') as string | null) ?? '').trim()
  let prescription_phone: string | null = null
  if (prescriptionPhoneRaw) {
    const n = normalizeBrazilPhoneDigits(prescriptionPhoneRaw)
    if (!n) return { error: 'Telefone para receita inválido.' }
    prescription_phone = n
  }
  const inviteEmailRaw = formData.get('invite_email') as string | null
  const inviteEmailConfirmRaw = formData.get('invite_email_confirm') as string | null
  const rawInviteTrim = (inviteEmailRaw ?? '').trim()
  const rawConfirmTrim = (inviteEmailConfirmRaw ?? '').trim()
  if (rawInviteTrim || rawConfirmTrim) {
    if (!rawInviteTrim || !rawConfirmTrim) {
      return { error: 'Preencha o e-mail de convite e a confirmação.' }
    }
    if (rawInviteTrim.toLowerCase() !== rawConfirmTrim.toLowerCase()) {
      return { error: 'Os e-mails de convite não coincidem.' }
    }
  }
  const inviteEmail = normalizeInviteEmailField(inviteEmailRaw)
  if (rawInviteTrim && !inviteEmail) {
    return { error: 'E-mail de convite inválido.' }
  }

  if (!name) return { error: 'Nome é obrigatório.' }

  const bookingNotificationsEnabled = formData.get('booking_notifications_enabled') != null

  const publicDescriptionRaw = ((formData.get('public_description') as string | null) ?? '').trim()
  if (publicDescriptionRaw.length > PUBLIC_DESCRIPTION_MAX_LENGTH) {
    return {
      error: `Descrição para o paciente deve ter no máximo ${PUBLIC_DESCRIPTION_MAX_LENGTH} caracteres.`,
    }
  }
  const public_description = publicDescriptionRaw ? publicDescriptionRaw : null

  const instagramRaw = ((formData.get('instagram') as string | null) ?? '').trim()
  const facebookRaw = ((formData.get('facebook') as string | null) ?? '').trim()
  const linkedinRaw = ((formData.get('linkedin') as string | null) ?? '').trim()

  const instagram = instagramRaw ? normalizeInstagramHandle(instagramRaw) : null
  if (instagramRaw && !instagram) {
    return { error: 'Instagram inválido. Use @usuario, usuario ou uma URL do Instagram.' }
  }

  const facebook = facebookRaw ? normalizeFacebookUrl(facebookRaw) : null
  if (facebookRaw && !facebook) {
    return { error: 'Facebook inválido. Use a URL completa ou algo como facebook.com/sua-pagina.' }
  }

  const linkedin = linkedinRaw ? normalizeLinkedinUrl(linkedinRaw) : null
  if (linkedinRaw && !linkedin) {
    return { error: 'LinkedIn inválido. Use a URL completa ou algo como linkedin.com/in/seu-nome.' }
  }

  if (!id) {
    const { canAddProfessional } = await import('@/lib/plans/plan-gates')
    const profGate = await canAddProfessional(business.id)
    if ('error' in profGate) return { error: profGate.error }
  }

  const supabase = await createClient()

  if (id) {
    const { data: current } = await supabase
      .from('business_professionals')
      .select('avatar_url, logo_url')
      .eq('id', id)
      .eq('business_id', business.id)
      .single()

    const { data: updated, error } = await supabase
      .from('business_professionals')
      .update({
        name,
        profession: profession || null,
        professional_registry,
        practice_areas,
        specialty: null,
        avatar_url,
        logo_url,
        logo_layout,
        public_description,
        instagram,
        facebook,
        linkedin,
        booking_notifications_enabled: bookingNotificationsEnabled,
      })
      .eq('id', id)
      .eq('business_id', business.id)
      .select(
        'id, name, profession, professional_registry, practice_areas, specialty, avatar_url, logo_url, logo_layout, public_description, instagram, facebook, linkedin, is_active, show_on_public_page, linked_user_email, booking_notifications_enabled, advance_reminders_enabled, agenda_preview_enabled',
      )
      .single()
    if (error) return { error: mapProfessionalPersistError('saveProfessional.update', error) }

    const { error: privErr } = await upsertProfessionalPrivatePhone(
      supabase,
      id,
      phone,
      prescription_phone,
    )
    if (privErr) return { error: 'Erro ao salvar telefone interno.' }

    removeReplacedMediaBestEffort(BUSINESS_ASSETS_BUCKET, [
      { previous: current?.avatar_url, next: avatar_url },
      { previous: current?.logo_url, next: logo_url },
    ])

    revalidatePath('/p/dashboard/config/professionals')
    revalidatePath('/b/dashboard/professionals')
    const slug = typeof business.slug === 'string' ? business.slug : ''
    if (slug) {
      revalidatePath(`/${slug}`)
      revalidatePath(`/${slug}/schedule`)
    }

    const profData: ProfessionalData = {
      ...mapProfessionalDataRow(updated as Parameters<typeof mapProfessionalDataRow>[0]),
      phone,
      prescription_phone,
    }

    if (inviteEmail) {
      const inv = await sendProfessionalInvite(id, inviteEmail)
      if ('error' in inv) {
        return {
          success: true,
          professional: profData,
          inviteError: inv.error,
          pendingInvite: inv.inviteId
            ? { id: inv.inviteId, invited_email: inviteEmail }
            : undefined,
        }
      }
      return {
        success: true,
        professional: profData,
        pendingInvite: { id: inv.inviteId, invited_email: inviteEmail },
      }
    }

    return { success: true, professional: profData }
  }

  const { data: inserted, error } = await supabase
    .from('business_professionals')
    .insert({
      business_id: business.id,
      name,
      profession: profession || null,
      professional_registry,
      practice_areas,
      specialty: null,
      avatar_url,
      logo_url,
      logo_layout,
      public_description,
      instagram,
      facebook,
      linkedin,
      auto_accept_requests: true,
    })
    .select(
      'id, name, profession, professional_registry, practice_areas, specialty, avatar_url, logo_url, logo_layout, public_description, instagram, facebook, linkedin, is_active, show_on_public_page, linked_user_email',
    )
    .single()
  if (error) return { error: mapProfessionalPersistError('saveProfessional.insert', error) }

  const { error: privErr } = await upsertProfessionalPrivatePhone(
    supabase,
    inserted.id,
    phone,
    prescription_phone,
  )
  if (privErr) return { error: 'Erro ao salvar telefone interno.' }

  revalidatePath('/b/dashboard/professionals')
  const insertSlug = typeof business.slug === 'string' ? business.slug : ''
  if (insertSlug) {
    revalidatePath(`/${insertSlug}`)
    revalidatePath(`/${insertSlug}/schedule`)
  }

  const profData: ProfessionalData = {
    ...mapProfessionalDataRow(inserted as Parameters<typeof mapProfessionalDataRow>[0]),
    phone,
    prescription_phone,
  }

  if (inviteEmail) {
    const inv = await sendProfessionalInvite(inserted.id, inviteEmail)
    if ('error' in inv) {
      return {
        success: true,
        professional: profData,
        inviteError: inv.error,
        pendingInvite: inv.inviteId
          ? { id: inv.inviteId, invited_email: inviteEmail }
          : undefined,
      }
    }
    return {
      success: true,
      professional: profData,
      pendingInvite: { id: inv.inviteId, invited_email: inviteEmail },
    }
  }

  return { success: true, professional: profData }
}

export type DeleteProfessionalResult =
  | { error: string }
  | { success: true; mode: 'removed' | 'archived' }

export type ArchivedProfessionalSummary = {
  id: string
  name: string
  avatar_url: string | null
  deleted_at: string
}

/** Atendimentos concluídos vinculados ao profissional (critério para arquivar em vez de apagar). */
async function professionalHasCompletedAttendances(
  supabase: Awaited<ReturnType<typeof createClient>>,
  businessId: string,
  professionalId: string,
): Promise<boolean> {
  const { count, error } = await supabase
    .from('booking_requests')
    .select('id', { count: 'exact', head: true })
    .eq('business_id', businessId)
    .eq('professional_id', professionalId)
    .eq('status', 'done')

  if (error) {
    console.error('[professionalHasCompletedAttendances]', error.message)
    return false
  }
  return (count ?? 0) > 0
}

async function clearProfessionalOperationalData(
  supabase: Awaited<ReturnType<typeof createClient>>,
  professionalId: string,
): Promise<void> {
  await Promise.all([
    supabase.from('professional_schedules').delete().eq('professional_id', professionalId),
    supabase.from('professional_services').delete().eq('professional_id', professionalId),
    supabase.from('professional_invites').delete().eq('professional_id', professionalId),
    supabase.from('professional_schedule_overrides').delete().eq('professional_id', professionalId),
    supabase.from('business_schedule_blocks').delete().eq('professional_id', professionalId),
    supabase.from('business_closed_dates').delete().eq('professional_id', professionalId),
    supabase.from('business_professional_private').delete().eq('professional_id', professionalId),
  ])
}

function revalidateProfessionalPaths(businessSlug: string | null | undefined) {
  revalidatePath('/p/dashboard/config/professionals')
  revalidatePath('/b/dashboard/professionals')
  revalidatePath('/p/dashboard/patients')
  const slug = typeof businessSlug === 'string' ? businessSlug : ''
  if (slug) {
    revalidatePath(`/${slug}`)
    revalidatePath(`/${slug}/schedule`)
  }
}

/** Exclui ou arquiva um profissional (arquiva se houver atendimentos concluídos). */
export async function deleteProfessionalById(id: string): Promise<DeleteProfessionalResult> {
  const business = await getUserBusiness()
  if (!business) return { error: 'Negócio não encontrado.' }

  const supabase = await createClient()

  const { data: prof, error: fetchError } = await supabase
    .from('business_professionals')
    .select('id, avatar_url, logo_url, deleted_at')
    .eq('id', id)
    .eq('business_id', business.id)
    .maybeSingle()

  if (fetchError || !prof) return { error: 'Profissional não encontrado.' }
  if (prof.deleted_at) return { error: 'Este profissional já está arquivado.' }

  const shouldArchive = await professionalHasCompletedAttendances(supabase, business.id, id)

  if (shouldArchive) {
    await clearProfessionalOperationalData(supabase, id)

    const { error } = await supabase
      .from('business_professionals')
      .update({
        deleted_at: new Date().toISOString(),
        is_active: false,
        linked_user_id: null,
        linked_user_email: null,
      })
      .eq('id', id)
      .eq('business_id', business.id)

    if (error) return { error: mapProfessionalPersistError('deleteProfessionalById', error) }

    revalidateProfessionalPaths(business.slug)
    return { success: true, mode: 'archived' }
  }

  const { error } = await supabase
    .from('business_professionals')
    .delete()
    .eq('id', id)
    .eq('business_id', business.id)

  if (error) return { error: mapProfessionalPersistError('deleteProfessionalById', error) }

  removeMediaUrlsBestEffort(BUSINESS_ASSETS_BUCKET, [prof.avatar_url, prof.logo_url])

  revalidateProfessionalPaths(business.slug)
  return { success: true, mode: 'removed' }
}

/** Profissionais arquivados (excluídos com histórico de atendimentos) — somente dono. */
export async function getArchivedProfessionals(): Promise<ArchivedProfessionalSummary[]> {
  const business = await getUserBusiness()
  if (!business) return []

  const supabase = await createClient()
  const { data } = await supabase
    .from('business_professionals')
    .select('id, name, avatar_url, deleted_at')
    .eq('business_id', business.id)
    .not('deleted_at', 'is', null)
    .order('deleted_at', { ascending: false })

  return (data ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    avatar_url:
      typeof row.avatar_url === 'string' && row.avatar_url.trim() ? row.avatar_url.trim() : null,
    deleted_at: String(row.deleted_at),
  }))
}

/** Valida acesso do dono ao histórico somente leitura de um profissional arquivado. */
export async function getArchivedProfessionalForOwner(
  professionalId: string,
): Promise<ArchivedProfessionalSummary | null> {
  const business = await getUserBusiness()
  if (!business) return null

  const supabase = await createClient()
  const { data } = await supabase
    .from('business_professionals')
    .select('id, name, avatar_url, deleted_at')
    .eq('id', professionalId)
    .eq('business_id', business.id)
    .not('deleted_at', 'is', null)
    .maybeSingle()

  if (!data) return null

  return {
    id: data.id,
    name: data.name,
    avatar_url:
      typeof data.avatar_url === 'string' && data.avatar_url.trim() ? data.avatar_url.trim() : null,
    deleted_at: String(data.deleted_at),
  }
}

/** Toggle is_active for a professional */
export async function toggleProfessionalById(
  id: string,
  current: boolean
): Promise<{ error: string } | { success: true }> {
  const business = await getUserBusiness()
  if (!business) return { error: 'Negócio não encontrado.' }

  const supabase = await createClient()
  const toggled = await requireUpdatedRowId(
    supabase
      .from('business_professionals')
      .update({ is_active: !current })
      .eq('id', id)
      .eq('business_id', business.id),
    'Profissional não encontrado.',
    (error) => mapProfessionalPersistError('toggleProfessionalById', error),
  )
  if (toggled.error) return { error: toggled.error }
  revalidatePath('/p/dashboard/config/professionals')
  revalidatePath('/b/dashboard/professionals')
  const toggleSlug = typeof business.slug === 'string' ? business.slug : ''
  if (toggleSlug) {
    revalidatePath(`/${toggleSlug}`)
    revalidatePath(`/${toggleSlug}/schedule`)
  }
  return { success: true }
}

/** Toggle visibilidade na página pública (sem desativar no painel). */
export async function toggleProfessionalPublicVisibilityById(
  id: string,
  currentShowOnPublic: boolean
): Promise<{ error: string } | { success: true }> {
  const business = await getUserBusiness()
  if (!business) return { error: 'Negócio não encontrado.' }

  const supabase = await createClient()
  const toggled = await requireUpdatedRowId(
    supabase
      .from('business_professionals')
      .update({ show_on_public_page: !currentShowOnPublic })
      .eq('id', id)
      .eq('business_id', business.id)
      .is('deleted_at', null),
    'Profissional não encontrado.',
    (error) => mapProfessionalPersistError('toggleProfessionalPublicVisibilityById', error),
  )
  if (toggled.error) return { error: toggled.error }
  revalidatePath('/p/dashboard/config/professionals')
  revalidatePath('/b/dashboard/professionals')
  const toggleSlug = typeof business.slug === 'string' ? business.slug : ''
  if (toggleSlug) {
    revalidatePath(`/${toggleSlug}`)
    revalidatePath(`/${toggleSlug}/schedule`)
    revalidatePath(`/${toggleSlug}/landing`)
  }
  return { success: true }
}

// ── Per-professional services ──────────────────────────────────────────────

export type ProfessionalServiceLink = {
  serviceId: string
  locationId: string | null
}

export type ProfessionalServiceLinkRow = {
  professional_id: string
  service_id: string
  location_id: string | null
}

/** Returns service links (with optional location) assigned to a professional */
export async function getProfessionalServiceLinks(
  professionalId: string
): Promise<ProfessionalServiceLink[]> {
  const ctx = await resolveCallerCtxForProfId(professionalId)
  if (!ctx) return []

  const supabase = await createClient()
  const { data } = await supabase
    .from('professional_services')
    .select('service_id, location_id')
    .eq('professional_id', professionalId)

  return (data ?? []).map((r: { service_id: string; location_id: string | null }) => ({
    serviceId: r.service_id,
    locationId: r.location_id,
  }))
}

/** Returns service IDs assigned to a professional (unique, ignores location) */
export async function getProfessionalServiceIds(professionalId: string): Promise<string[]> {
  const links = await getProfessionalServiceLinks(professionalId)
  return [...new Set(links.map(l => l.serviceId))]
}

/** Replace the service assignments for a professional (with optional per-location links) */
export async function saveProfessionalServiceLinks(
  professionalId: string,
  links: ProfessionalServiceLink[]
): Promise<{ error?: string }> {
  const ctx = await resolveCallerCtxForProfId(professionalId)
  if (!ctx) return { error: 'Acesso negado.' }

  const gate = await assertCallerCanMutateProfessionalServices(professionalId)
  if (gate.error) return gate

  const supabase = await createClient()

  const deduped = new Map<string, ProfessionalServiceLink>()
  for (const link of links) {
    const key = `${link.serviceId}::${link.locationId ?? ''}`
    deduped.set(key, link)
  }

  await supabase.from('professional_services').delete().eq('professional_id', professionalId)

  const rows = [...deduped.values()].map(link => ({
    professional_id: professionalId,
    service_id: link.serviceId,
    location_id: link.locationId,
  }))

  if (rows.length > 0) {
    const { error } = await supabase.from('professional_services').insert(rows)
    if (error) return { error: 'Não foi possível salvar os serviços.' }
  }

  revalidatePath('/p/dashboard/config/professionals')
  revalidatePath('/p/dashboard/config/my-services')
  revalidatePath('/p/dashboard/my-services')
  revalidatePath('/b/dashboard/professionals')
  revalidatePath('/b/dashboard/configuracao-inicial')
  const business = await getUserBusiness()
  const slug = typeof business?.slug === 'string' ? business.slug : ''
  if (slug) {
    revalidatePath(`/${slug}`)
    revalidatePath(`/${slug}/schedule`)
  }
  return {}
}

/** @deprecated Use saveProfessionalServiceLinks */
export async function saveProfessionalServices(
  professionalId: string,
  serviceIds: string[]
): Promise<{ error?: string }> {
  return saveProfessionalServiceLinks(
    professionalId,
    serviceIds.map(serviceId => ({ serviceId, locationId: null }))
  )
}

// ── Per-professional schedule ──────────────────────────────────────────────

/** Returns the 7-day working schedule for a professional.
 *  Days without a row in professional_schedules are returned with is_working=false.
 *  Pass locationId to get the location-specific schedule, or omit for the global one. */
export async function getProfessionalSchedule(
  professionalId: string,
  locationId?: string
): Promise<ProfScheduleDay[]> {
  const ctx = await resolveCallerCtxForProfId(professionalId)
  if (!ctx) return defaultProfSchedule()

  const supabase = await createClient()
  let query = supabase
    .from('professional_schedules')
    .select('day_of_week, start_time, end_time, segment_index, break_start, break_end, fortnight_phase, schedule_cycle_weeks')
    .eq('professional_id', professionalId)
    .order('day_of_week')
    .order('segment_index')

  if (locationId) {
    query = query.eq('location_id', locationId)
  } else {
    query = query.is('location_id', null)
  }

  const { data } = await query

  return profScheduleDaysFromDbRows(
    (data ?? []) as Array<{
      day_of_week: number
      start_time: unknown
      end_time: unknown
      segment_index: number
      break_start: unknown
      break_end: unknown
      fortnight_phase?: unknown
    }>,
  )
}

/** Save a professional's working schedule. Only working days are stored;
 *  rows for non-working days are deleted.
 *  Pass locationId to save a location-specific schedule, or omit for the global one. */
export async function saveProfessionalSchedule(
  professionalId: string,
  days: ProfScheduleDay[],
  locationId?: string
): Promise<{ error?: string }> {
  const ctx = await resolveCallerCtxForProfId(professionalId)
  if (!ctx) return { error: 'Acesso negado.' }

  const gate = await assertCallerCanMutateProfessionalAgenda(professionalId)
  if (gate.error) return gate

  for (const d of days) {
    if (!d.is_working) continue
    const err = validateWorkingProfDay(d)
    if (err) return { error: err }
  }

  const supabase = await createClient()

  const needsCycleAnchor = days.some(
    d =>
      d.is_working &&
      d.segments.length > 0 &&
      d.schedule_cycle_weeks > 1 &&
      d.fortnight_phase !== -1,
  )
  if (needsCycleAnchor) {
    const { data: profAnchorRow } = await supabase
      .from('business_professionals')
      .select('fortnight_anchor_date')
      .eq('id', professionalId)
      .maybeSingle()
    if (!profAnchorRow?.fortnight_anchor_date) {
      return {
        error:
          'Há dia(s) em modo quinzenal ou mensal, mas falta a data de referência. Abra o dia e use Ativar quinzenal/mensal (grava a data base) ou recarregue a página se já tinha configurado.',
      }
    }
  }

  // Delete rows for this scope (global or location-specific).
  // When saving to a specific location also remove legacy location_id=null rows
  // so old global data can't override the new per-location schedule.
  if (locationId) {
    await supabase
      .from('professional_schedules')
      .delete()
      .eq('professional_id', professionalId)
      .eq('location_id', locationId)

    // Clean up any legacy global rows for this professional
    await supabase
      .from('professional_schedules')
      .delete()
      .eq('professional_id', professionalId)
      .is('location_id', null)
  } else {
    await supabase
      .from('professional_schedules')
      .delete()
      .eq('professional_id', professionalId)
      .is('location_id', null)
  }

  const workingDays = days.filter(d => d.is_working && d.segments.length > 0)
  if (workingDays.length > 0) {
    const rows = workingDays.flatMap(d => {
      const sorted = [...d.segments].sort(
        (a, b) =>
          parseProfScheduleMinutes(a.start_time) - parseProfScheduleMinutes(b.start_time) ||
          a.segment_index - b.segment_index,
      )
      const normalizedCycle = normalizeScheduleDayCycle(d.fortnight_phase, d.schedule_cycle_weeks)
      const phasesToSave: SchedulePhase[] =
        normalizedCycle.schedule_cycle_weeks > 1 && normalizedCycle.fortnight_phase >= 0
          ? (d.cycle_phases?.filter(p => p >= 0).length
              ? [...new Set(d.cycle_phases!.filter(p => p >= 0))].sort((a, b) => a - b)
              : [normalizedCycle.fortnight_phase])
          : [-1 as SchedulePhase]

      return phasesToSave.flatMap(phase => {
        const phaseSorted = d.cycle_phases?.includes(phase)
          ? sorted
          : [...(d.segments_by_phase?.[phase] ?? sorted)].sort(
              (a, b) =>
                parseProfScheduleMinutes(a.start_time) - parseProfScheduleMinutes(b.start_time) ||
                a.segment_index - b.segment_index,
            )
        const normalized = normalizeScheduleDayCycle(phase, normalizedCycle.schedule_cycle_weeks)
        return phaseSorted.map((seg, idx) => ({
          professional_id: professionalId,
          day_of_week: d.day_of_week,
          segment_index: idx,
          start_time: seg.start_time,
          end_time: seg.end_time,
          break_start: seg.break_start && seg.break_end ? seg.break_start : null,
          break_end: seg.break_start && seg.break_end ? seg.break_end : null,
          location_id: locationId ?? null,
          fortnight_phase: normalized.fortnight_phase,
          schedule_cycle_weeks: normalized.schedule_cycle_weeks,
        }))
      })
    })
    const { error } = await supabase.from('professional_schedules').insert(rows)
    if (error) return { error: 'Não foi possível salvar o horário.' }
  }

  // âncora é por profissional; o payload costuma ser só UMA unidade. Não usar `days` para
  // decidir limpar a âncora — salvar outra unidade 100% semanal apagava a referência mesmo
  // com quinzenal ainda persistido em outra unidade.
  const { count: rotatingRowsCount, error: qCountErr } = await supabase
    .from('professional_schedules')
    .select('*', { count: 'exact', head: true })
    .eq('professional_id', professionalId)
    .in('schedule_cycle_weeks', [2, 3, 4])

  if (qCountErr) return { error: 'Não foi possível validar a agenda rotativa.' }

  if ((rotatingRowsCount ?? 0) === 0) {
    await supabase
      .from('business_professionals')
      .update({ fortnight_anchor_date: null })
      .eq('id', professionalId)
  }

  revalidatePath('/p/dashboard/config/professionals')
  revalidatePath('/p/dashboard/config/my-schedule')
  revalidatePath('/p/dashboard/my-schedule')
  revalidatePath('/b/dashboard/professionals')
  revalidatePath('/b/dashboard/configuracao-inicial')
  return {}
}

/** Data âncora quinzenal (definida pelo app, ex.: próxima ocorrência do weekday). */
export async function getProfessionalFortnightAnchor(
  professionalId: string,
): Promise<{ error: string } | { anchor: string | null }> {
  const ctx = await resolveCallerCtxForProfId(professionalId)
  if (!ctx) return { error: 'Não foi possível carregar a referência.' }

  const supabase = await createClient()
  const { data, error } = await supabase
    .from('business_professionals')
    .select('fortnight_anchor_date')
    .eq('id', professionalId)
    .maybeSingle()

  if (error) return { error: 'Não foi possível carregar a referência.' }
  const raw = data?.fortnight_anchor_date
  if (raw == null) return { anchor: null }
  const s = typeof raw === 'string' ? raw.slice(0, 10) : String(raw).slice(0, 10)
  return { anchor: s }
}

export async function saveProfessionalFortnightAnchor(
  professionalId: string,
  anchorYmd: string | null,
): Promise<{ error?: string }> {
  const ctx = await resolveCallerCtxForProfId(professionalId)
  if (!ctx) return { error: 'Acesso negado.' }

  const gate = await assertCallerCanMutateProfessionalAgenda(professionalId)
  if (gate.error) return gate

  const supabase = await createClient()

  if (anchorYmd == null || anchorYmd.trim() === '') {
    const { count, error: cntErr } = await supabase
      .from('professional_schedules')
      .select('*', { count: 'exact', head: true })
      .eq('professional_id', professionalId)
      .in('schedule_cycle_weeks', [2, 3, 4])

    if (cntErr) return { error: 'Não foi possível validar a agenda.' }
    if ((count ?? 0) > 0) {
      return {
        error:
          'Não é possível remover a referência enquanto houver dias em modo quinzenal, de 3 semanas ou mensal. Ajuste a agenda ou defina outra data.',
      }
    }

    const { error } = await supabase
      .from('business_professionals')
      .update({ fortnight_anchor_date: null })
      .eq('id', professionalId)

    if (error) return { error: 'Não foi possível salvar a referência.' }
  } else {
    const trimmed = anchorYmd.trim().slice(0, 10)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return { error: 'Data inválida.' }
    const { error } = await supabase
      .from('business_professionals')
      .update({ fortnight_anchor_date: trimmed })
      .eq('id', professionalId)

    if (error) return { error: 'Não foi possível salvar a referência.' }
  }

  revalidatePath('/p/dashboard/config/my-schedule')
  revalidatePath('/p/dashboard/my-schedule')
  revalidatePath('/b/dashboard/professionals')
  revalidatePath('/p/dashboard/config/professionals')
  return {}
}

/** Returns all persisted schedule rows for a professional (all locations).
 *  Used by My Schedule to warn about overlaps across units.
 *  location_name is intentionally omitted — clients resolve it from the locations prop. */
export async function getProfessionalLocationSchedules(
  professionalId: string
): Promise<ProfessionalLocationScheduleRow[]> {
  const ctx = await resolveCallerCtxForProfId(professionalId)
  if (!ctx) return []

  const supabase = await createClient()
  const { data } = await supabase
    .from('professional_schedules')
    .select('day_of_week, start_time, end_time, location_id, segment_index, fortnight_phase, schedule_cycle_weeks')
    .eq('professional_id', professionalId)
    .order('day_of_week')
    .order('segment_index')

  const toHHMM = (t: unknown) => String(t ?? '').slice(0, 5) || '08:00'

  return ((data ?? []) as Array<{
    day_of_week: number
    start_time: unknown
    end_time: unknown
    location_id: string | null
    segment_index: number
    fortnight_phase?: unknown
    schedule_cycle_weeks?: unknown
  }>).map((row) => {
    const phase = coerceSchedulePhase(row.fortnight_phase)
    return {
      day_of_week: row.day_of_week,
      segment_index: row.segment_index,
      start_time: toHHMM(row.start_time),
      end_time: toHHMM(row.end_time),
      location_id: row.location_id,
      location_name: null,
      fortnight_phase: phase,
      schedule_cycle_weeks: coerceScheduleCycleWeeks(row.schedule_cycle_weeks, phase),
    }
  })
}

/**
 * Visão agregada dos horários do profissional por unidade (somente leitura).
 * Dono e vinculado podem consultar; mutação segue `assertCallerCanMutateProfessionalAgenda`.
 */
export async function getProfessionalScheduleOverview(
  professionalId: string,
): Promise<
  | { error: string }
  | { success: true; blocks: ProfessionalScheduleOverviewBlock[] }
> {
  const ctx = await resolveCallerCtxForProfId(professionalId)
  if (!ctx) return { error: 'Não foi possível carregar os horários.' }

  const supabase = await createClient()
  const { data, error } = await supabase
    .from('professional_schedules')
    .select(
      'day_of_week, start_time, end_time, segment_index, break_start, break_end, location_id, fortnight_phase, schedule_cycle_weeks',
    )
    .eq('professional_id', professionalId)
    .order('location_id', { ascending: true, nullsFirst: true })
    .order('day_of_week')
    .order('segment_index')

  if (error) {
    console.error('[getProfessionalScheduleOverview]', error.message)
    return { error: 'Não foi possível carregar os horários.' }
  }

  const rows = (data ?? []) as Array<{
    day_of_week: number
    start_time: unknown
    end_time: unknown
    segment_index: number
    break_start: unknown
    break_end: unknown
    location_id: string | null
    fortnight_phase?: unknown
  }>

  const locations = await getLocations(ctx.businessId)
  const locationNameById = new Map(locations.map(l => [l.id, l.name]))

  const byLocation = new Map<string | null, typeof rows>()
  for (const row of rows) {
    const key = row.location_id
    const list = byLocation.get(key) ?? []
    list.push(row)
    byLocation.set(key, list)
  }

  const blocks: ProfessionalScheduleOverviewBlock[] = []

  const keysSorted = [...byLocation.keys()].sort((a, b) => {
    if (a === null && b !== null) return -1
    if (a !== null && b === null) return 1
    if (a === null || b === null) return 0
    const na = locationNameById.get(a) ?? a
    const nb = locationNameById.get(b) ?? b
    return na.localeCompare(nb, 'pt-BR')
  })

  for (const locKey of keysSorted) {
    const locRows = byLocation.get(locKey) ?? []
    const daysFull = profScheduleDaysFromDbRows(locRows)
    const workingDays: ProfessionalScheduleOverviewDay[] = daysFull
      .filter(d => d.is_working && d.segments.length > 0)
      .map(d => ({
        day_of_week: d.day_of_week,
        fortnight_phase: d.fortnight_phase,
        schedule_cycle_weeks: d.schedule_cycle_weeks,
        segments: d.segments.map(s => ({
          start_time: s.start_time,
          end_time: s.end_time,
          break_start: s.break_start,
          break_end: s.break_end,
        })),
      }))

    if (workingDays.length === 0) continue

    const locationLabel =
      locKey === null
        ? 'Padrão (todas as unidades)'
        : (locationNameById.get(locKey) ?? 'Unidade')

    blocks.push({
      locationId: locKey,
      locationLabel,
      workingDays,
    })
  }

  return { success: true, blocks }
}

// ── Dashboard list ─────────────────────────────────────────────────────────

export type ProfessionalSummary = {
  id: string
  name: string
  profession: string | null
  practice_areas: string[]
  specialty: string | null
  avatar_url: string | null
}

// ── Linked-account types ───────────────────────────────────────────────────

export type LinkedProfessionalContext = {
  professionalId: string
  professionalName: string
  auto_accept_requests: boolean
  default_calendar_view: CalendarDefaultView
  profession: string | null
  practice_areas: string[]
  specialty: string | null
  avatarUrl: string | null
  businessId: string
  businessName: string
  businessSlug: string
  businessCity: string
  businessState: string
  businessAvatarUrl: string | null
  /** 'local' | 'linked' | 'temp' — 'temp' means agenda-only access. */
  professional_type: string
  /** ISO timestamp after which temp access expires; null = no expiry. */
  temp_access_expires_at: string | null
  /** True quando o perfil é Secretariado (`professional_type` = temp no banco). */
  is_temp: boolean
  /** Unidades em que o secretariado pode operar a agenda (vazio se não for temp ou sem vínculo). */
  agendaLocationIds: string[]
  /** Profissionais reais cuja agenda o secretariado pode operar (nas unidades permitidas). */
  assistedProfessionals: ProfessionalSummary[]
  /** E-mail da conta vinculada ao painel (somente leitura no perfil). */
  linkedUserEmail: string | null
  /** Telefone interno para notificações; definido pelo responsável do negócio. */
  internalNotificationPhone: string | null
  /** Template de permissões (secretariado). */
  secretariadoTemplate: SecretariadoTemplate
  /** Overrides sobre o preset do template. */
  secretariadoModuleOverrides: SecretariadoModuleOverrides
  /** Permissões efetivas (preset + overrides, hard deny aplicado). */
  permissions: SecretariadoPermissions
}

export type LinkedBusinessSummary = {
  id: string
  name: string
  city: string
  state: string
  avatar_url: string | null
}

function isActiveLinkedProfessionalAccess(
  professional_type: string | undefined,
  temp_access_expires_at: string | null | undefined,
): boolean {
  if (professional_type === PROFESSIONAL_TYPE_SECRETARIADO && temp_access_expires_at) {
    if (new Date(temp_access_expires_at) <= new Date()) return false
  }
  return true
}

// ── Linked-account actions ─────────────────────────────────────────────────

/**
 * Link a user account (identified by email) to a professional profile.
 * Only the business owner can do this.
 */
export async function linkProfessionalAccount(
  professionalId: string,
  email: string
): Promise<{ error: string } | { success: true; linkedEmail: string }> {
  const business = await getUserBusiness()
  if (!business) return { error: 'Negócio não encontrado.' }

  const trimmedEmail = email.trim().toLowerCase()
  if (!trimmedEmail) return { error: 'Informe um e-mail válido.' }

  // Verify professional belongs to this business
  const supabase = await createClient()
  const { data: prof } = await supabase
    .from('business_professionals')
    .select('id, linked_user_id')
    .eq('id', professionalId)
    .eq('business_id', business.id)
    .maybeSingle()
  if (!prof) return { error: 'Profissional não encontrado.' }

  // Look up user by email (requires admin client)
  const admin = createAdminClient()
  const { data: userList, error: listErr } = await admin.auth.admin.listUsers()
  if (listErr) return { error: 'Erro ao buscar usuário.' }

  const targetUser = userList.users.find(
    (u) => (u.email ?? '').toLowerCase() === trimmedEmail
  )
  if (!targetUser) return { error: 'Nenhuma conta encontrada com esse e-mail.' }
  if (targetUser.id === (await supabase.auth.getUser()).data.user?.id) {
    return { error: 'Você não pode vincular sua própria conta.' }
  }

  // Check if target user is already linked to someone else in this business
  const { data: conflict } = await supabase
    .from('business_professionals')
    .select('id')
    .eq('business_id', business.id)
    .eq('linked_user_id', targetUser.id)
    .neq('id', professionalId)
    .maybeSingle()
  if (conflict) return { error: 'Este usuário já está vinculado a outro profissional deste negócio.' }

  const { error: updateErr } = await supabase
    .from('business_professionals')
    .update({ linked_user_id: targetUser.id, linked_user_email: trimmedEmail })
    .eq('id', professionalId)
    .eq('business_id', business.id)
  if (updateErr) return { error: 'Erro ao vincular conta.' }

  revalidatePath('/b/dashboard/professionals')
  return { success: true, linkedEmail: trimmedEmail }
}

/**
 * Remove the linked account from a professional.
 * Only the business owner can do this.
 */
export async function unlinkProfessionalAccount(
  professionalId: string
): Promise<{ error: string } | { success: true }> {
  const business = await getUserBusiness()
  if (!business) return { error: 'Negócio não encontrado.' }

  const supabase = await createClient()
  const { data: prof } = await supabase
    .from('business_professionals')
    .select('id, linked_user_id, linked_user_email')
    .eq('id', professionalId)
    .eq('business_id', business.id)
    .maybeSingle()

  if (!prof) return { error: 'Profissional não encontrado.' }
  if (!prof.linked_user_id && !prof.linked_user_email) {
    return { error: 'Este profissional não tem conta vinculada.' }
  }

  const admin = createAdminClient()
  const { error } = await admin
    .from('business_professionals')
    .update({ linked_user_id: null, linked_user_email: null })
    .eq('id', professionalId)
    .eq('business_id', business.id)

  if (error) return { error: 'Erro ao desvincular conta.' }

  revalidatePath('/b/dashboard/professionals')
  revalidatePath(`/b/dashboard/professionals/${professionalId}/manage`)
  revalidatePath('/p/dashboard', 'layout')
  return { success: true }
}

type LinkedProfessionalRow = {
  id: string
  name: string
  profession: string | null
  practice_areas: unknown
  specialty: string | null
  avatar_url: string | null
  business_id: string
  professional_type?: string
  temp_access_expires_at?: string | null
  secretariado_template?: string | null
  secretariado_module_overrides?: unknown
  auto_accept_requests?: boolean | null
  default_calendar_view?: string | null
  linked_user_email?: string | null
  business_professional_private?:
    | { phone: string | null }
    | { phone: string | null }[]
    | null
  businesses:
    | { id: string; name: string; slug: string; city: string | null; state: string | null; avatar_url: string | null }
    | { id: string; name: string; slug: string; city: string | null; state: string | null; avatar_url: string | null }[]
    | null
}

const LINKED_CONTEXT_SELECT_FULL =
  'id, name, profession, practice_areas, specialty, avatar_url, business_id, professional_type, temp_access_expires_at, secretariado_template, secretariado_module_overrides, auto_accept_requests, default_calendar_view, linked_user_email, business_professional_private(phone), businesses:business_id(id, name, slug, city, state, avatar_url)'

/** Sem telefone interno (migration 027) e colunas novas — ainda libera o painel. */
const LINKED_CONTEXT_SELECT_CORE =
  'id, name, profession, practice_areas, specialty, avatar_url, business_id, professional_type, temp_access_expires_at, linked_user_email, businesses:business_id(id, name, slug, city, state, avatar_url)'

/** Mínimo se 022/024/026 ainda não rodaram — só exige vínculo + negócio. */
const LINKED_CONTEXT_SELECT_MINIMAL =
  'id, name, profession, practice_areas, specialty, avatar_url, business_id, linked_user_email, businesses:business_id(id, name, slug, city, state, avatar_url)'

function isMissingOptionalProfessionalColumn(error: { message?: string } | null): boolean {
  const msg = error?.message?.toLowerCase() ?? ''
  return (
    msg.includes('temp_access_expires_at') ||
    msg.includes('auto_accept_requests') ||
    msg.includes('default_calendar_view') ||
    msg.includes('professional_type') ||
    msg.includes('secretariado_template') ||
    msg.includes('secretariado_module_overrides') ||
    msg.includes('business_professional_private')
  )
}

function mapLinkedProfessionalRow(data: LinkedProfessionalRow): LinkedProfessionalContext | null {
  const bizRaw = data.businesses
  const biz = Array.isArray(bizRaw) ? bizRaw[0] : bizRaw
  if (!biz) return null

  const professional_type = data.professional_type ?? 'local'
  const temp_access_expires_at = data.temp_access_expires_at ?? null
  if (!isActiveLinkedProfessionalAccess(professional_type, temp_access_expires_at)) return null

  const practice_areas = normalizePracticeAreas(data.practice_areas)
  const profession = data.profession ?? null
  const priv = data.business_professional_private
  const phoneRow = Array.isArray(priv) ? priv[0] : priv

  const is_temp = professional_type === PROFESSIONAL_TYPE_SECRETARIADO
  const secretariadoTemplate: SecretariadoTemplate = isSecretariadoTemplate(data.secretariado_template)
    ? data.secretariado_template
    : 'recepcao'
  const rawOverrides =
    data.secretariado_module_overrides && typeof data.secretariado_module_overrides === 'object'
      ? (data.secretariado_module_overrides as SecretariadoModuleOverrides)
      : {}
  const secretariadoModuleOverrides = sanitizeSecretariadoOverrides(rawOverrides)
  const permissions = is_temp
    ? resolveSecretariadoPermissions(secretariadoTemplate, secretariadoModuleOverrides)
    : resolveSecretariadoPermissions('recepcao', {})

  return {
    professionalId: data.id,
    professionalName: data.name,
    auto_accept_requests: resolveAutoAcceptRequests(data.auto_accept_requests),
    default_calendar_view: data.default_calendar_view === 'month' ? 'month' : 'week',
    profession,
    practice_areas,
    specialty: professionalOneLineLabel(profession, practice_areas, data.specialty ?? null),
    avatarUrl: data.avatar_url ?? null,
    businessId: biz.id,
    businessName: biz.name,
    businessSlug: biz.slug,
    businessCity: biz.city ?? '',
    businessState: biz.state ?? '',
    businessAvatarUrl: biz.avatar_url ?? null,
    professional_type,
    temp_access_expires_at,
    is_temp,
    agendaLocationIds: [],
    assistedProfessionals: [],
    linkedUserEmail: data.linked_user_email ?? null,
    internalNotificationPhone: phoneRow?.phone ?? null,
    secretariadoTemplate,
    secretariadoModuleOverrides,
    permissions,
  }
}

const LINKED_BUSINESS_SUMMARY_SELECT_FULL =
  'business_id, professional_type, temp_access_expires_at, businesses:business_id(id, name, slug, city, state, avatar_url)'

const LINKED_BUSINESS_SUMMARY_SELECT_CORE =
  'business_id, temp_access_expires_at, businesses:business_id(id, name, slug, city, state, avatar_url)'

const LINKED_BUSINESS_SUMMARY_SELECT_MINIMAL =
  'business_id, businesses:business_id(id, name, slug, city, state, avatar_url)'

async function queryLinkedProfessionalRow(
  userId: string,
  businessId: string | null,
): Promise<LinkedProfessionalRow | null> {
  const supabase = await createClient()
  const selects = [LINKED_CONTEXT_SELECT_FULL, LINKED_CONTEXT_SELECT_CORE, LINKED_CONTEXT_SELECT_MINIMAL]

  for (const select of selects) {
    let query = supabase
      .from('business_professionals')
      .select(select)
      .eq('linked_user_id', userId)
      .eq('is_active', true)

    if (businessId) {
      query = query.eq('business_id', businessId) as typeof query
    }

    const { data: rows, error } = await query
      .order('created_at', { ascending: true })
      .limit(1)

    if (!error && rows?.[0]) {
      return rows[0] as unknown as LinkedProfessionalRow
    }
    if (!isMissingOptionalProfessionalColumn(error)) break
  }

  return null
}

/** Negócios em que o usuário tem vínculo ativo (profissional ou secretariado). */
export async function getLinkedProfessionalBusinessSummaries(): Promise<LinkedBusinessSummary[]> {
  const supabase = await createClient()
  const user = await getServerUser()
  if (!user) return []

  const selects = [
    LINKED_BUSINESS_SUMMARY_SELECT_FULL,
    LINKED_BUSINESS_SUMMARY_SELECT_CORE,
    LINKED_BUSINESS_SUMMARY_SELECT_MINIMAL,
  ]

  for (const select of selects) {
    const { data: rows, error } = await supabase
      .from('business_professionals')
      .select(select)
      .eq('linked_user_id', user.id)
      .eq('is_active', true)
      .order('created_at', { ascending: true })

    if (error) {
      if (!isMissingOptionalProfessionalColumn(error)) break
      continue
    }

    const seen = new Set<string>()
    const summaries: LinkedBusinessSummary[] = []

    for (const raw of rows ?? []) {
      const row = raw as unknown as {
        business_id: string
        professional_type?: string
        temp_access_expires_at?: string | null
        businesses:
          | { id: string; name: string; city: string | null; state: string | null; avatar_url: string | null }
          | { id: string; name: string; city: string | null; state: string | null; avatar_url: string | null }[]
          | null
      }

      if (!isActiveLinkedProfessionalAccess(row.professional_type, row.temp_access_expires_at ?? null)) {
        continue
      }

      const bizRaw = row.businesses
      const biz = Array.isArray(bizRaw) ? bizRaw[0] : bizRaw
      if (!biz || seen.has(biz.id)) continue

      seen.add(biz.id)
      summaries.push({
        id: biz.id,
        name: biz.name,
        city: biz.city ?? '',
        state: biz.state ?? '',
        avatar_url: biz.avatar_url ?? null,
      })
    }

    return summaries
  }

  return []
}

/**
 * If the current user is a linked professional (not a business owner),
 * returns their professional + business context for the negócio ativo. Returns null otherwise.
 */
export async function getLinkedProfessionalContext(): Promise<LinkedProfessionalContext | null> {
  const supabase = await createClient()
  const user = await getServerUser()
  if (!user) return null

  const { cookies } = await import('next/headers')
  const activeBusinessId = (await cookies()).get('active_business_id')?.value ?? null

  const row = await queryLinkedProfessionalRow(user.id, activeBusinessId)
  if (!row) return null

  return finalizeLinkedProfessionalRow(row)
}

/**
 * ID do profissional ativo vinculado à conta do usuário neste negócio.
 * Cobre dono que também atua como profissional (escopo /p sem professionalId).
 */
export async function getCallerProfessionalIdInBusiness(businessId: string): Promise<string | null> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return null

  const row = await queryLinkedProfessionalRow(user.id, businessId)
  if (!row) return null

  const mapped = mapLinkedProfessionalRow(row)
  if (!mapped || mapped.is_temp) return null
  return mapped.professionalId
}

async function finalizeLinkedProfessionalRow(
  row: LinkedProfessionalRow,
): Promise<LinkedProfessionalContext | null> {
  const mapped = mapLinkedProfessionalRow(row)
  if (!mapped) return null
  if (mapped.is_temp) {
    const { getProfessionalAgendaLocationIds } = await import('./professional-agenda-locations')
    mapped.agendaLocationIds = await getProfessionalAgendaLocationIds(mapped.professionalId)
    mapped.assistedProfessionals = await getAssistedProfessionalsForSecretariado(
      mapped.businessId,
      mapped.professionalId,
      mapped.agendaLocationIds,
    )
  }
  return mapped
}

/** Dados de exibição do perfil profissional (configurações / painel). */
export type ProfessionalProfileDisplay = {
  professionalName: string
  specialty: string | null
  internalNotificationPhone: string | null
  linkedUserEmail: string | null
}

/** Mapa profissional → perfil para o dono do negócio (inclui telefone interno). */
export async function getBusinessProfessionalsProfileDisplayMap(
  businessId: string,
): Promise<Record<string, ProfessionalProfileDisplay>> {
  const business = await getUserBusiness()
  if (!business || business.id !== businessId) return {}

  const supabase = await createClient()
  const { data } = await supabase
    .from('business_professionals')
    .select(
      'id, name, profession, practice_areas, specialty, linked_user_email, business_professional_private(phone)',
    )
    .eq('business_id', businessId)
    .eq('is_active', true)
    .order('sort_order', { ascending: true })
    .order('name', { ascending: true })

  const map: Record<string, ProfessionalProfileDisplay> = {}
  for (const row of data ?? []) {
    const practice_areas = normalizePracticeAreas(row.practice_areas)
    const profession = row.profession ?? null
    const priv = row.business_professional_private as
      | { phone: string | null }
      | { phone: string | null }[]
      | null
      | undefined
    const phoneRow = Array.isArray(priv) ? priv[0] : priv

    map[row.id] = {
      professionalName: row.name,
      specialty: professionalOneLineLabel(profession, practice_areas, row.specialty ?? null),
      internalNotificationPhone: phoneRow?.phone ?? null,
      linkedUserEmail: row.linked_user_email ?? null,
    }
  }
  return map
}

/** Returns active professionals for the current business (for dashboard filters). */
export async function getProfessionals(): Promise<ProfessionalSummary[]> {
  const business = await getUserBusiness()
  if (!business) return []

  const supabase = await createClient()
  const { data } = await supabase
    .from('business_professionals')
    .select('id, name, profession, practice_areas, specialty, avatar_url')
    .eq('business_id', business.id)
    .eq('is_active', true)
    .is('deleted_at', null)
    .order('name')

  return ((data ?? []) as Array<{
    id: string
    name: string
    profession: string | null
    practice_areas: unknown
    specialty: string | null
    avatar_url: string | null
  }>).map((row) => ({
    id: row.id,
    name: row.name,
    profession: row.profession ?? null,
    practice_areas: normalizePracticeAreas(row.practice_areas),
    specialty: professionalOneLineLabel(row.profession, normalizePracticeAreas(row.practice_areas), row.specialty),
    avatar_url: row.avatar_url,
  }))
}

// ── Public (no auth) — for booking page ──────────────────────────────────────

/** Returns professional–service links for the given professional IDs (public booking) */
export async function getPublicProfessionalServiceLinks(
  professionalIds: string[]
): Promise<ProfessionalServiceLinkRow[]> {
  if (professionalIds.length === 0) return []

  const supabase = await createClient()
  const { data } = await supabase
    .from('professional_services')
    .select('professional_id, service_id, location_id')
    .in('professional_id', professionalIds)

  return (data ?? []) as ProfessionalServiceLinkRow[]
}

/** @deprecated Use getPublicProfessionalServiceLinks */
export async function getPublicProfessionalServicesMap(
  professionalIds: string[]
): Promise<Record<string, string[]>> {
  const links = await getPublicProfessionalServiceLinks(professionalIds)
  const map: Record<string, string[]> = {}
  for (const id of professionalIds) {
    map[id] = []
  }
  for (const row of links) {
    if (!map[row.professional_id].includes(row.service_id)) {
      map[row.professional_id].push(row.service_id)
    }
  }
  return map
}

/** Returns a map of professionalId → closedWeekday numbers (days they don't work).
 *  Uses the GLOBAL schedule (location_id IS NULL) as the default.
 *  Sem linhas de horário: todos os weekdays fechados. Atendendo os 7 dias: `[]`. */
export async function getPublicProfessionalClosedWeekdays(
  professionalIds: string[]
): Promise<Record<string, number[]>> {
  if (professionalIds.length === 0) return {}

  const supabase = await createClient()
  const { data } = await supabase
    .from('professional_schedules')
    .select('professional_id, day_of_week, fortnight_phase')
    .in('professional_id', professionalIds)
    .is('location_id', null)

  return buildClosedWeekdaysMap(professionalIds, data)
}

/** Returns a map of professionalId → closedWeekday numbers for a SPECIFIC location.
 *  Falls back to the global schedule if no location-specific rows exist. */
export async function getPublicProfessionalClosedWeekdaysForLocation(
  professionalIds: string[],
  locationId: string
): Promise<Record<string, number[]>> {
  if (professionalIds.length === 0) return {}

  const supabase = await createClient()

  const [{ data: locationRows }, { data: globalRows }] = await Promise.all([
    supabase
      .from('professional_schedules')
      .select('professional_id, day_of_week, fortnight_phase')
      .in('professional_id', professionalIds)
      .eq('location_id', locationId),
    supabase
      .from('professional_schedules')
      .select('professional_id, day_of_week, fortnight_phase')
      .in('professional_id', professionalIds)
      .is('location_id', null),
  ])

  // Build location map first; if empty for a prof, fall back to global rows
  const locationMap = buildClosedWeekdaysMap(professionalIds, locationRows)
  const globalMap   = buildClosedWeekdaysMap(professionalIds, globalRows)

  const hasLocationRows = new Set(
    (locationRows ?? []).map((r: { professional_id: string }) => r.professional_id)
  )

  const result: Record<string, number[]> = {}
  for (const profId of professionalIds) {
    result[profId] = hasLocationRows.has(profId)
      ? locationMap[profId]
      : globalMap[profId]
  }
  return result
}

/** Batch: mapa locationId → (professionalId → closed weekdays). */
export async function getPublicProfessionalClosedWeekdaysForLocations(
  professionalIds: string[],
  locationIds: string[],
): Promise<Record<string, Record<string, number[]>>> {
  if (professionalIds.length === 0 || locationIds.length === 0) return {}

  const supabase = await createClient()

  const [{ data: locationRows }, { data: globalRows }] = await Promise.all([
    supabase
      .from('professional_schedules')
      .select('professional_id, day_of_week, fortnight_phase, location_id')
      .in('professional_id', professionalIds)
      .in('location_id', locationIds),
    supabase
      .from('professional_schedules')
      .select('professional_id, day_of_week, fortnight_phase')
      .in('professional_id', professionalIds)
      .is('location_id', null),
  ])

  const globalMap = buildClosedWeekdaysMap(professionalIds, globalRows)
  const result: Record<string, Record<string, number[]>> = {}

  for (const locationId of locationIds) {
    const locRows = (locationRows ?? []).filter(
      (row) => (row as { location_id: string }).location_id === locationId,
    )
    const locationMap = buildClosedWeekdaysMap(professionalIds, locRows)
    const hasLocationRows = new Set(
      locRows.map((r) => (r as { professional_id: string }).professional_id),
    )
    const perProf: Record<string, number[]> = {}
    for (const profId of professionalIds) {
      perProf[profId] = hasLocationRows.has(profId) ? locationMap[profId] : globalMap[profId]
    }
    result[locationId] = perProf
  }

  return result
}

export type PublicProfessionalRotationEntry = {
  rows: Array<{
    day_of_week: number
    location_id: string | null
    fortnight_phase: number | null
    schedule_cycle_weeks: number | null
    start_time: string
    end_time: string
    segment_index: number
    break_start?: string | null
    break_end?: string | null
  }>
  anchorYmd: string | null
}

/** Contexto de rotação A/B/C/D para filtrar dias selecionáveis no calendário público. */
export async function getPublicProfessionalRotationContext(
  professionalIds: string[],
): Promise<Record<string, PublicProfessionalRotationEntry>> {
  if (professionalIds.length === 0) return {}

  const supabase = await createClient()
  const [{ data: scheduleRows }, { data: anchorRows }] = await Promise.all([
    supabase
      .from('professional_schedules')
      .select(
        'professional_id, day_of_week, location_id, fortnight_phase, schedule_cycle_weeks, start_time, end_time, segment_index, break_start, break_end',
      )
      .in('professional_id', professionalIds)
      .order('day_of_week')
      .order('segment_index'),
    supabase
      .from('business_professionals')
      .select('id, fortnight_anchor_date')
      .in('id', professionalIds),
  ])

  const anchorByProf = new Map<string, string | null>()
  for (const row of anchorRows ?? []) {
    const raw = (row as { fortnight_anchor_date?: string | null }).fortnight_anchor_date
    anchorByProf.set(
      (row as { id: string }).id,
      raw != null ? String(raw).slice(0, 10) : null,
    )
  }

  const rowsByProf = new Map<string, PublicProfessionalRotationEntry['rows']>()
  for (const row of scheduleRows ?? []) {
    const profId = (row as { professional_id: string }).professional_id
    const list = rowsByProf.get(profId) ?? []
    list.push({
      day_of_week: Number((row as { day_of_week: number }).day_of_week),
      location_id: (row as { location_id: string | null }).location_id,
      fortnight_phase:
        (row as { fortnight_phase?: number | null }).fortnight_phase != null
          ? Number((row as { fortnight_phase: number }).fortnight_phase)
          : null,
      schedule_cycle_weeks:
        (row as { schedule_cycle_weeks?: number | null }).schedule_cycle_weeks != null
          ? Number((row as { schedule_cycle_weeks: number }).schedule_cycle_weeks)
          : null,
      start_time: String((row as { start_time: unknown }).start_time ?? '').slice(0, 8),
      end_time: String((row as { end_time: unknown }).end_time ?? '').slice(0, 8),
      segment_index: Number((row as { segment_index?: number }).segment_index ?? 0),
      break_start:
        (row as { break_start?: unknown }).break_start != null
          ? String((row as { break_start: unknown }).break_start).slice(0, 8)
          : null,
      break_end:
        (row as { break_end?: unknown }).break_end != null
          ? String((row as { break_end: unknown }).break_end).slice(0, 8)
          : null,
    })
    rowsByProf.set(profId, list)
  }

  const result: Record<string, PublicProfessionalRotationEntry> = {}
  for (const profId of professionalIds) {
    result[profId] = {
      rows: rowsByProf.get(profId) ?? [],
      anchorYmd: anchorByProf.get(profId) ?? null,
    }
  }
  return result
}

// ── My Schedule page ───────────────────────────────────────────────────────

export type ProfessionalRow = {
  id: string
  name: string
  profession: string | null
  practice_areas: string[]
  specialty: string | null
  avatar_url: string | null
  is_active: boolean
}

/** Returns all professionals (active + inactive) for the my-schedule page. */
export async function getMyScheduleProfessionals(): Promise<ProfessionalRow[]> {
  const business = await getUserBusiness()
  if (!business) return []

  const supabase = await createClient()
  const { data } = await supabase
    .from('business_professionals')
    .select('id, name, profession, practice_areas, specialty, avatar_url, is_active')
    .eq('business_id', business.id)
    .order('sort_order', { ascending: true })
    .order('name', { ascending: true })

  return ((data ?? []) as Array<{
    id: string
    name: string
    profession: string | null
    practice_areas: unknown
    specialty: string | null
    avatar_url: string | null
    is_active: boolean
  }>).map((row) => ({
    id: row.id,
    name: row.name,
    profession: row.profession ?? null,
    practice_areas: normalizePracticeAreas(row.practice_areas),
    specialty: professionalOneLineLabel(row.profession, normalizePracticeAreas(row.practice_areas), row.specialty),
    avatar_url: row.avatar_url,
    is_active: row.is_active,
  }))
}

// ── Per-professional prontuário schema preferences ─────────────────────────

/**
 * Returns the selected prontuário schema IDs for a professional.
 * Returns null when no preference is set (show all active schemas).
 */
export async function getProfessionalProntuarioSchemaIds(
  professionalId: string,
): Promise<string[] | null> {
  // Use the generic access resolver so linked professionals can also read their own row.
  const ctx = await resolveCallerCtxForProfId(professionalId)
  if (!ctx) return null

  const supabase = await createClient()
  const { data } = await supabase
    .from('business_professionals')
    .select('prontuario_schema_ids')
    .eq('id', professionalId)
    .maybeSingle()

  if (!data) return null
  const ids = data.prontuario_schema_ids as string[] | null
  return ids && ids.length > 0 ? ids : null
}

/**
 * Saves the prontuário schema preference for a professional.
 * Pass an empty array to clear the preference (show all active schemas).
 * Apenas o dono do negócio pode salvar.
 */
export async function saveProfessionalProntuarioSchemaIds(
  professionalId: string,
  schemaIds: string[],
): Promise<{ error?: string }> {
  const ownerBiz = await getUserBusiness()
  if (!ownerBiz) {
    return { error: 'Alteração não permitida. Solicite ao responsável pelo negócio.' }
  }

  const supabase = await createClient()
  const { data: prof } = await supabase
    .from('business_professionals')
    .select('id')
    .eq('id', professionalId)
    .eq('business_id', ownerBiz.id)
    .maybeSingle()
  if (!prof) return { error: 'Profissional não encontrado.' }

  const ctx = { businessId: ownerBiz.id }

  if (schemaIds.length > 0) {
    const { data: schemas } = await supabase
      .from('prontuario_schemas')
      .select('id')
      .eq('business_id', ctx.businessId)
      .in('id', schemaIds)
      .is('deleted_at', null)
    if (!schemas || schemas.length !== schemaIds.length) {
      return { error: 'Seleção de prontuário inválida.' }
    }
  }

  const { error } = await supabase
    .from('business_professionals')
    .update({ prontuario_schema_ids: schemaIds.length > 0 ? schemaIds : null })
    .eq('id', professionalId)
    .eq('business_id', ctx.businessId)

  if (error) return { error: 'Erro ao salvar preferência de prontuário.' }

  revalidatePath('/p/dashboard/config/geral')
  revalidatePath('/p/dashboard/patients')
  revalidatePath('/p/dashboard/session')
  revalidatePath('/b/dashboard/professionals')
  return {}
}

// ── Professional invite system ─────────────────────────────────────────────

/** Registo em `auth.users` (convite `inviteUserByEmail` cria user antes do primeiro login). */
type AuthUserLookup = {
  id: string
  emailConfirmedAt: string | null
  lastSignInAt: string | null
}

/** Busca em `auth.users` (paginado) até achar o e-mail normalizado. */
async function findAuthUserIdByEmail(
  normalizedEmail: string
): Promise<{ ok: true; user: AuthUserLookup | null } | { ok: false }> {
  const admin = createAdminClient()
  let page = 1
  const perPage = 1000
  while (true) {
    const { data: pageData, error: listErr } = await admin.auth.admin.listUsers({ page, perPage })
    if (listErr) return { ok: false }
    const found = pageData.users.find(u => (u.email ?? '').toLowerCase() === normalizedEmail)
    if (found) {
      return {
        ok: true,
        user: {
          id: found.id,
          emailConfirmedAt: found.email_confirmed_at ?? null,
          lastSignInAt: found.last_sign_in_at ?? null,
        },
      }
    }
    if (pageData.users.length < perPage) return { ok: true, user: null }
    page++
  }
}

export type InviteEmailCheckResult =
  | { status: 'empty' }
  | { status: 'typing' }
  | { status: 'invalid' }
  | { status: 'blocked'; message: string }
  | { status: 'ok'; hasAccount: boolean; message: string }

/**
 * Verifica em tempo real se o e-mail pode receber convite (sem criar convite).
 * `professionalId` null = novo profissional (ainda sem id).
 */
export async function checkProfessionalInviteEmail(
  email: string,
  professionalId: string | null
): Promise<InviteEmailCheckResult> {
  const business = await getUserBusiness()
  if (!business) return { status: 'blocked', message: 'Negócio não encontrado.' }

  const raw = email.trim()
  if (!raw) return { status: 'empty' }

  const normalized = normalizeInviteEmailField(email)
  if (!normalized) {
    if (!raw.includes('@')) return { status: 'typing' }
    return { status: 'invalid' }
  }

  const supabase = await createClient()

  if (professionalId) {
    const { data: prof } = await supabase
      .from('business_professionals')
      .select('id, linked_user_id')
      .eq('id', professionalId)
      .eq('business_id', business.id)
      .maybeSingle()
    if (!prof) return { status: 'blocked', message: 'Profissional não encontrado.' }
    if (prof.linked_user_id) {
      return { status: 'blocked', message: 'Este profissional já tem uma conta vinculada.' }
    }
  }

  const lookup = await findAuthUserIdByEmail(normalized)
  if (!lookup.ok) {
    return { status: 'blocked', message: 'Não foi possível verificar o e-mail agora.' }
  }

  const targetUser = lookup.user

  if (targetUser) {
    const { data: { user: me } } = await supabase.auth.getUser()
    if (me && targetUser.id === me.id) {
      return { status: 'blocked', message: 'Você não pode convidar sua própria conta.' }
    }

    const { data: conflict } = await supabase
      .from('business_professionals')
      .select('id')
      .eq('business_id', business.id)
      .eq('linked_user_id', targetUser.id)
      .maybeSingle()

    if (conflict && professionalId && conflict.id !== professionalId) {
      return {
        status: 'blocked',
        message: 'Este usuário já está vinculado a outro profissional neste negócio.',
      }
    }
    if (conflict && !professionalId) {
      return {
        status: 'blocked',
        message: 'Este usuário já está vinculado a outro profissional neste negócio.',
      }
    }

    const hasSignedIn = Boolean(targetUser.lastSignInAt)

    if (hasSignedIn) {
      return {
        status: 'ok',
        hasAccount: true,
        message:
          'Conta ativa encontrada. Ao salvar ou ao convidar, o convite aparecerá no painel deste usuário.',
      }
    }

    if (targetUser.emailConfirmedAt) {
      return {
        status: 'ok',
        hasAccount: false,
        message:
          'Este e-mail já recebeu um convite, mas a pessoa ainda não acessou. Ao salvar, enviamos um e-mail para definir a senha.',
      }
    }

    return {
      status: 'ok',
      hasAccount: false,
      message: 'Convite pendente neste e-mail. Ao salvar, enviamos um novo convite.',
    }
  }

  return {
    status: 'ok',
    hasAccount: false,
    message:
      'Nenhuma conta com este e-mail. Enviaremos um convite para criar conta e vincular ao painel.',
  }
}

/**
 * Send an invite to an email address to link their account to a professional.
 * Any existing pending invite for this professional is cancelled first.
 * If the e-mail already has a conta, o convite aparece no painel do usuário; caso contrário,
 * envia (ou reenvia) o e-mail Auth para criar conta / definir senha.
 */
export async function sendProfessionalInvite(
  professionalId: string,
  email: string
): Promise<
  | { error: string; inviteId?: string }
  | { success: true; inviteId: string; emailSent: boolean }
> {
  const business = await getUserBusiness()
  if (!business) return { error: 'Negócio não encontrado.' }

  const trimmedEmail = email.trim().toLowerCase()
  if (!trimmedEmail || !trimmedEmail.includes('@')) return { error: 'Informe um e-mail válido.' }

  const supabase = await createClient()

  const { data: prof } = await supabase
    .from('business_professionals')
    .select('id, name, linked_user_id')
    .eq('id', professionalId)
    .eq('business_id', business.id)
    .maybeSingle()
  if (!prof) return { error: 'Profissional não encontrado.' }
  if (prof.linked_user_id) return { error: 'Este profissional já tem uma conta vinculada ativa.' }

  const lookup = await findAuthUserIdByEmail(trimmedEmail)
  if (!lookup.ok) return { error: 'Erro ao verificar conta.' }
  const targetUser = lookup.user ? { id: lookup.user.id } : null

  if (targetUser) {
    const { data: { user: me } } = await supabase.auth.getUser()
    if (me && targetUser.id === me.id) {
      return { error: 'Você não pode convidar sua própria conta.' }
    }

    const { data: conflict } = await supabase
      .from('business_professionals')
      .select('id')
      .eq('business_id', business.id)
      .eq('linked_user_id', targetUser.id)
      .maybeSingle()
    if (conflict && conflict.id !== professionalId) {
      return { error: 'Este usuário já está vinculado a outro profissional neste negócio.' }
    }
  }

  // Admin: INSERT em `professional_invites` com client do usuário pode falhar por RLS; ownership já validado acima.
  const admin = createAdminClient()
  await admin
    .from('professional_invites')
    .delete()
    .eq('professional_id', professionalId)
    .eq('business_id', business.id)
    .eq('status', 'pending')

  const { data: invite, error: invErr } = await admin
    .from('professional_invites')
    .insert({
      professional_id: professionalId,
      business_id: business.id,
      invited_email: trimmedEmail,
      status: 'pending',
    })
    .select('id')
    .single()
  if (invErr || !invite) {
    return { error: 'Erro ao criar convite.' }
  }

  const mail = await sendAuthInviteEmail(trimmedEmail, lookup.user)
  revalidatePath('/b/dashboard/professionals')
  if ('error' in mail) {
    if (mail.emailConfigured === false) {
      return { success: true, inviteId: invite.id, emailSent: false }
    }
    return { error: mail.error, inviteId: invite.id }
  }

  if (mail.kind === 'in_app') {
    const notice = await sendProfessionalInviteNoticeEmail({
      to: trimmedEmail,
      businessName: business.name ?? '',
      profileName: prof.name ?? '',
    })
    return { success: true, inviteId: invite.id, emailSent: notice.ok }
  }

  return { success: true, inviteId: invite.id, emailSent: true }
}

/**
 * Cancel a pending invite (business owner action).
 */
export async function cancelProfessionalInvite(
  inviteId: string
): Promise<{ error: string } | { success: true }> {
  const business = await getUserBusiness()
  if (!business) return { error: 'Negócio não encontrado.' }

  const supabase = await createClient()

  // Fetch the invite first so we have the professional_id to reset its type
  const { data: invite } = await supabase
    .from('professional_invites')
    .select('id, professional_id')
    .eq('id', inviteId)
    .eq('business_id', business.id)
    .eq('status', 'pending')
    .maybeSingle()

  if (!invite) return { error: 'Convite não encontrado.' }

  const { error } = await supabase
    .from('professional_invites')
    .update({ status: 'rejected', responded_at: new Date().toISOString() })
    .eq('id', inviteId)
    .eq('business_id', business.id)
    .eq('status', 'pending')

  if (error) return { error: 'Erro ao cancelar convite.' }

  revalidatePath('/b/dashboard/professionals')
  return { success: true }
}

/**
 * Returns all pending invites for the currently authenticated user (matched by email).
 * Used to render the notification banner in the professional dashboard.
 */
export async function getPendingInvitesForUser(): Promise<ProfessionalInviteData[]> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user?.email) return []

  const { data } = await supabase
    .from('professional_invites')
    .select(`
      id,
      professional_id,
      business_id,
      invited_email,
      status,
      created_at,
      business_professionals!professional_id (name, profession, practice_areas, specialty, avatar_url),
      businesses!business_id (name)
    `)
    .eq('status', 'pending')
    .ilike('invited_email', user.email)
    .order('created_at', { ascending: false })

  return ((data ?? []) as unknown[]).map((row) => {
    const r = row as {
      id: string
      professional_id: string
      business_id: string
      invited_email: string
      status: string
      created_at: string
      business_professionals: {
        name: string
        profession: string | null
        practice_areas: unknown
        specialty: string | null
        avatar_url: string | null
      } | null
      businesses: { name: string } | null
    }
    return {
      id: r.id,
      professionalId: r.professional_id,
      businessId: r.business_id,
      businessName: r.businesses?.name ?? '',
      professionalName: r.business_professionals?.name ?? '',
      professionalSpecialty: professionalOneLineLabel(
        r.business_professionals?.profession,
        normalizePracticeAreas(r.business_professionals?.practice_areas),
        r.business_professionals?.specialty,
      ),
      professionalAvatarUrl: r.business_professionals?.avatar_url ?? null,
      invitedEmail: r.invited_email,
      status: r.status as 'pending' | 'accepted' | 'rejected',
      createdAt: r.created_at,
    }
  })
}

/**
 * Accept or reject a professional invite (invited user action).
 * On acceptance: sets linked_user_id on the professional row.
 */
export async function respondToInvite(
  inviteId: string,
  accept: boolean
): Promise<{ error: string } | { success: true }> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user?.email) return { error: 'Não autenticado.' }

  // Fetch the invite to verify it's addressed to this user
  const { data: invite } = await supabase
    .from('professional_invites')
    .select('id, professional_id, business_id, invited_email, status')
    .eq('id', inviteId)
    .eq('status', 'pending')
    .maybeSingle()

  if (!invite) return { error: 'Convite não encontrado ou já respondido.' }
  if (invite.invited_email.toLowerCase() !== user.email.toLowerCase()) {
    return { error: 'Este convite não pertence à sua conta.' }
  }

  const newStatus = accept ? 'accepted' : 'rejected'

  // Update invite status
  const { error: updateInvErr } = await supabase
    .from('professional_invites')
    .update({ status: newStatus, responded_at: new Date().toISOString() })
    .eq('id', inviteId)

  if (updateInvErr) return { error: 'Erro ao responder ao convite.' }

  if (accept) {
    const admin = createAdminClient()

    const { data: existingLink } = await admin
      .from('business_professionals')
      .select('id, business_id')
      .eq('linked_user_id', user.id)
      .eq('business_id', invite.business_id)
      .eq('is_active', true)
      .maybeSingle()

    if (existingLink && existingLink.id !== invite.professional_id) {
      await supabase
        .from('professional_invites')
        .update({ status: 'pending', responded_at: null })
        .eq('id', inviteId)
      return {
        error:
          'Sua conta já está vinculada a outro profissional neste negócio. Peça ao responsável para desvincular antes de aceitar este convite.',
      }
    }

    const { error: linkErr } = await admin
      .from('business_professionals')
      .update({
        linked_user_id: user.id,
        linked_user_email: user.email.toLowerCase(),
      })
      .eq('id', invite.professional_id)
      .eq('business_id', invite.business_id)

    if (linkErr) {
      // Rollback invite status
      await supabase
        .from('professional_invites')
        .update({ status: 'pending', responded_at: null })
        .eq('id', inviteId)
      const isUniqueViolation =
        linkErr.code === '23505' ||
        /professionals_linked_user_per_business_unique|professionals_linked_user_unique|duplicate key/i.test(
          linkErr.message ?? '',
        )
      return {
        error: isUniqueViolation
          ? 'Sua conta já está vinculada a outro profissional neste negócio. Peça ao responsável para desvincular antes de aceitar este convite.'
          : 'Erro ao vincular conta ao profissional.',
      }
    }

    await switchBusiness(invite.business_id)
  }

  revalidatePath('/home')
  revalidatePath('/home', 'layout')
  revalidatePath('/', 'layout')
  revalidatePath('/settings', 'layout')
  revalidatePath('/p/dashboard')
  revalidatePath('/p/dashboard', 'layout')
  revalidatePath('/p/dashboard/agenda')
  revalidatePath('/p/dashboard/config/geral')
  revalidatePath('/b/dashboard/professionals')
  return { success: true }
}

// ── Business-level account connections ────────────────────────────────────────

export type BusinessConnection = {
  id: string
  invitedEmail: string
  invitedUserId: string | null
  status: 'pending' | 'accepted' | 'rejected'
  createdAt: string
  linkedProfessionalId: string | null
  linkedProfessionalName: string | null
}

export type BusinessConnectionRequest = {
  id: string
  businessId: string
  businessName: string
  status: 'pending' | 'accepted' | 'rejected'
  createdAt: string
}

/** Owner: list all connections for the current business, including which professional is linked to each. */
export async function getBusinessConnections(): Promise<BusinessConnection[]> {
  const business = await getUserBusiness()
  if (!business) return []

  const admin = createAdminClient()
  const supabase = await createClient()

  const [{ data: connData }, { data: profData }] = await Promise.all([
    admin
      .from('business_account_connections')
      .select('id, invited_email, invited_user_id, status, created_at')
      .eq('business_id', business.id)
      .order('created_at', { ascending: false }),
    supabase
      .from('business_professionals')
      .select('id, name, linked_user_id')
      .eq('business_id', business.id),
  ])

  // Build a map of linked_user_id → { id, name } for fast lookup
  const linkedMap = new Map(
    ((profData ?? []) as Array<{ id: string; name: string; linked_user_id: string | null }>)
      .filter(p => p.linked_user_id)
      .map(p => [p.linked_user_id!, { id: p.id, name: p.name }])
  )

  return ((connData ?? []) as Array<{
    id: string; invited_email: string; invited_user_id: string | null; status: string; created_at: string
  }>).map(r => {
    const linked = r.invited_user_id ? (linkedMap.get(r.invited_user_id) ?? null) : null
    return {
      id: r.id,
      invitedEmail: r.invited_email,
      invitedUserId: r.invited_user_id,
      status: r.status as BusinessConnection['status'],
      createdAt: r.created_at,
      linkedProfessionalId: linked?.id ?? null,
      linkedProfessionalName: linked?.name ?? null,
    }
  })
}

export type ConnectionEmailCheckResult =
  | { status: 'empty' }
  | { status: 'typing' }
  | { status: 'invalid' }
  | { status: 'blocked'; message: string }
  | { status: 'ok'; hasAccount: boolean; confirmed: boolean; fullName: string | null }

/**
 * Checks if an email belongs to an existing account, returning basic preview info.
 * Used by the UI to give the owner feedback before sending a connection request.
 */
export async function checkConnectionEmail(
  email: string
): Promise<ConnectionEmailCheckResult> {
  const business = await getUserBusiness()
  if (!business) return { status: 'blocked', message: 'Negócio não encontrado.' }

  const raw = email.trim()
  if (!raw) return { status: 'empty' }
  if (!raw.includes('@')) return { status: 'typing' }

  const normalized = normalizeInviteEmailField(raw)
  if (!normalized) return { status: 'invalid' }

  const supabase = await createClient()
  const admin = createAdminClient()

  // Check for existing connection
  const { data: existing } = await admin
    .from('business_account_connections')
    .select('status')
    .eq('business_id', business.id)
    .ilike('invited_email', normalized)
    .maybeSingle()

  if (existing?.status === 'pending')  return { status: 'blocked', message: 'Já existe um pedido pendente para este e-mail.' }
  if (existing?.status === 'accepted') return { status: 'blocked', message: 'Esta conta já está conectada ao seu negócio.' }

  // Look up the auth user
  const lookup = await findAuthUserIdByEmail(normalized)
  if (!lookup.ok) return { status: 'blocked', message: 'Não foi possível verificar o e-mail agora.' }

  const targetUser = lookup.user

  if (!targetUser) {
    return { status: 'ok', hasAccount: false, confirmed: false, fullName: null }
  }

  // Prevent owner connecting their own account
  const { data: { user: me } } = await supabase.auth.getUser()
  if (me && targetUser.id === me.id) {
    return { status: 'blocked', message: 'Você não pode conectar sua própria conta.' }
  }

  // Fetch profile name using admin to bypass RLS
  const { data: profile } = await admin
    .from('user_profiles')
    .select('full_name')
    .eq('user_id', targetUser.id)
    .maybeSingle()

  return {
    status: 'ok',
    hasAccount: true,
    confirmed: Boolean(targetUser.emailConfirmedAt),
    fullName: (profile as { full_name?: string | null } | null)?.full_name ?? null,
  }
}

/** Owner: send a connection request to an email. */
export async function sendBusinessConnectionRequest(
  email: string
): Promise<{ error: string } | { success: true; id: string }> {
  const business = await getUserBusiness()
  if (!business) return { error: 'Negócio não encontrado.' }

  const trimmedEmail = email.trim().toLowerCase()
  if (!trimmedEmail || !trimmedEmail.includes('@')) return { error: 'Informe um e-mail válido.' }

  // Verify the email belongs to an existing account.
  // listUsers paginates — iterate until the user is found or all pages exhausted.
  const admin = createAdminClient()
  let targetUser: { id: string } | null = null
  let page = 1
  const perPage = 1000
  while (!targetUser) {
    const { data: pageData, error: listErr } = await admin.auth.admin.listUsers({ page, perPage })
    if (listErr) return { error: 'Erro ao verificar conta.' }
    const found = pageData.users.find(u => (u.email ?? '').toLowerCase() === trimmedEmail)
    if (found) { targetUser = found; break }
    if (pageData.users.length < perPage) break // no more pages
    page++
  }
  if (!targetUser) return { error: 'Nenhuma conta encontrada com esse e-mail.' }

  // Prevent owner from connecting their own account
  const supabase = await createClient()
  const { data: { user: me } } = await supabase.auth.getUser()
  if (me && targetUser.id === me.id) return { error: 'Você não pode conectar sua própria conta.' }

  // Upsert: if a rejected connection exists for this email+business, replace it.
  // Use admin client to avoid RLS complications on read-then-write.
  const { data: existing } = await admin
    .from('business_account_connections')
    .select('id, status')
    .eq('business_id', business.id)
    .ilike('invited_email', trimmedEmail)
    .maybeSingle()

  if (existing && existing.status === 'pending') return { error: 'Já existe um pedido pendente para este e-mail.' }
  if (existing && existing.status === 'accepted') return { error: 'Esta conta já está conectada ao seu negócio.' }

  // Delete old rejected row so the unique partial index doesn't block the new insert
  if (existing) {
    await admin.from('business_account_connections').delete().eq('id', existing.id)
  }

  const { data: conn, error: insErr } = await admin
    .from('business_account_connections')
    .insert({
      business_id: business.id,
      invited_email: trimmedEmail,
      status: 'pending',
    })
    .select('id')
    .single()

  if (insErr || !conn) return { error: `Erro ao criar pedido de conexão: ${insErr?.message ?? 'sem dados'}` }

  return { success: true, id: conn.id }
}

/** Owner: cancel/remove a connection (pending or accepted). */
export async function removeBusinessConnection(
  connectionId: string
): Promise<{ error?: string }> {
  const business = await getUserBusiness()
  if (!business) return { error: 'Negócio não encontrado.' }

  // Use admin client so RLS doesn't interfere; ownership is verified above via getUserBusiness().
  const admin = createAdminClient()

  // Fetch the connection first so we know the linked user to unassign.
  const { data: conn } = await admin
    .from('business_account_connections')
    .select('id, invited_user_id')
    .eq('id', connectionId)
    .eq('business_id', business.id)
    .maybeSingle()

  if (!conn) return { error: 'Conexão não encontrada.' }

  // Unlink any professional profile assigned to this user within this business.
  if (conn.invited_user_id) {
    await admin
      .from('business_professionals')
      .update({ linked_user_id: null, linked_user_email: null })
      .eq('business_id', business.id)
      .eq('linked_user_id', conn.invited_user_id)
  }

  const { error } = await admin
    .from('business_account_connections')
    .delete()
    .eq('id', connectionId)
    .eq('business_id', business.id)

  if (error) return { error: 'Erro ao remover conexão.' }

  revalidatePath('/b/dashboard/professionals')
  return {}
}

/** Owner: assign an accepted connection to a professional profile. */
export async function assignConnectionToProfessional(
  professionalId: string,
  connectionId: string
): Promise<{ error?: string }> {
  const business = await getUserBusiness()
  if (!business) return { error: 'Negócio não encontrado.' }

  const supabase = await createClient()
  const admin = createAdminClient()

  // Verify connection belongs to this business and is accepted
  const { data: conn } = await admin
    .from('business_account_connections')
    .select('id, invited_email, invited_user_id, status')
    .eq('id', connectionId)
    .eq('business_id', business.id)
    .maybeSingle()

  if (!conn) return { error: 'Conexão não encontrada.' }
  if (conn.status !== 'accepted') return { error: 'O usuário ainda não aceitou o pedido de conexão.' }
  if (!conn.invited_user_id) return { error: 'Usuário da conexão não identificado.' }

  // Verify professional belongs to this business
  const { data: prof } = await supabase
    .from('business_professionals')
    .select('id')
    .eq('id', professionalId)
    .eq('business_id', business.id)
    .maybeSingle()
  if (!prof) return { error: 'Profissional não encontrado.' }

  // Clear any other professional that might already be linked to this user
  await admin
    .from('business_professionals')
    .update({ linked_user_id: null, linked_user_email: null })
    .eq('business_id', business.id)
    .eq('linked_user_id', conn.invited_user_id)
    .neq('id', professionalId)

  const { error: updateErr } = await admin
    .from('business_professionals')
    .update({
      linked_user_id: conn.invited_user_id,
      linked_user_email: conn.invited_email,
    })
    .eq('id', professionalId)
    .eq('business_id', business.id)

  if (updateErr) return { error: 'Erro ao vincular conta.' }

  revalidatePath('/b/dashboard/professionals')
  return {}
}

/** Owner: remove the professional assignment from a connection (without removing the connection). */
export async function unassignConnectionFromProfessional(
  connectionId: string
): Promise<{ error?: string }> {
  const business = await getUserBusiness()
  if (!business) return { error: 'Negócio não encontrado.' }

  const admin = createAdminClient()

  const { data: conn } = await admin
    .from('business_account_connections')
    .select('invited_user_id')
    .eq('id', connectionId)
    .eq('business_id', business.id)
    .maybeSingle()

  if (!conn) return { error: 'Conexão não encontrada.' }
  if (!conn.invited_user_id) return { error: 'Conexão sem usuário associado.' }

  await admin
    .from('business_professionals')
    .update({ linked_user_id: null, linked_user_email: null })
    .eq('business_id', business.id)
    .eq('linked_user_id', conn.invited_user_id)

  revalidatePath('/b/dashboard/professionals')
  return {}
}

/** User: get pending business connection requests addressed to them. */
export async function getPendingBusinessConnectionsForUser(): Promise<BusinessConnectionRequest[]> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user?.email) return []

  const admin = createAdminClient()
  const { data } = await admin
    .from('business_account_connections')
    .select('id, business_id, status, created_at, businesses!business_id(name)')
    .eq('status', 'pending')
    .ilike('invited_email', user.email)
    .order('created_at', { ascending: false })

  return ((data ?? []) as unknown[]).map((row) => {
    const r = row as {
      id: string; business_id: string; status: string; created_at: string
      businesses: { name: string } | null
    }
    return {
      id: r.id,
      businessId: r.business_id,
      businessName: r.businesses?.name ?? '',
      status: r.status as BusinessConnectionRequest['status'],
      createdAt: r.created_at,
    }
  })
}

/** User: accept or reject a business connection request. */
export async function respondToBusinessConnection(
  connectionId: string,
  accept: boolean
): Promise<{ error?: string }> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user?.email) return { error: 'Não autenticado.' }

  const admin = createAdminClient()

  // Verify the connection is addressed to this user and still pending
  const { data: conn } = await admin
    .from('business_account_connections')
    .select('id, invited_email, status')
    .eq('id', connectionId)
    .eq('status', 'pending')
    .maybeSingle()

  if (!conn) return { error: 'Pedido não encontrado ou já respondido.' }
  if (conn.invited_email.toLowerCase() !== user.email.toLowerCase()) {
    return { error: 'Este pedido não pertence à sua conta.' }
  }

  const newStatus = accept ? 'accepted' : 'rejected'
  const { error: updErr } = await admin
    .from('business_account_connections')
    .update({
      status: newStatus,
      invited_user_id: accept ? user.id : null,
      responded_at: new Date().toISOString(),
    })
    .eq('id', connectionId)
    .ilike('invited_email', user.email) // defense-in-depth: pins update to the verified email

  if (updErr) return { error: 'Erro ao responder ao pedido.' }

  revalidatePath('/home')
  revalidatePath('/p/dashboard')
  revalidatePath('/p/dashboard', 'layout')
  revalidatePath('/home', 'layout')
  revalidatePath('/', 'layout')
  revalidatePath('/settings', 'layout')
  return {}
}

/** User: check if they are connected to a business via an accepted business_account_connection.
 *  Returns the business info regardless of whether they are assigned to a professional or not. */
export async function getConnectedUnassignedBusiness(): Promise<{
  businessId: string
  businessName: string
  businessSlug: string
  businessCity: string | null
  businessState: string | null
  businessAvatarUrl: string | null
} | null> {
  const user = await getServerUser()
  if (!user) return null

  // Use admin client so RLS (which relies on auth.jwt() ->> 'email' in server contexts)
  // cannot silently block the lookup. We scope the query ourselves by uid + email.
  const admin = createAdminClient()

  // Primary lookup: by invited_user_id (set after acceptance — most reliable)
  // Fallback OR: by email (for the window between send and acceptance)
  const { data, error } = await admin
    .from('business_account_connections')
    .select('business_id, invited_user_id, invited_email, businesses!business_id(name, slug, city, state, avatar_url)')
    .eq('status', 'accepted')
    .or(
      user.email
        ? `invited_user_id.eq.${user.id},invited_email.ilike.${user.email}`
        : `invited_user_id.eq.${user.id}`,
    )
    .order('created_at', { ascending: false })
    .limit(1)

  if (error || !data || data.length === 0) return null

  const conn = data[0] as unknown as {
    business_id: string
    businesses: { name: string; slug: string; city: string | null; state: string | null; avatar_url: string | null } | null
  }

  const biz = conn.businesses
  return {
    businessId: conn.business_id,
    businessName: biz?.name ?? '',
    businessSlug: biz?.slug ?? '',
    businessCity: biz?.city ?? null,
    businessState: biz?.state ?? null,
    businessAvatarUrl: biz?.avatar_url ?? null,
  }
}

// ── Temp professional ──────────────────────────────────────────────────────

export type TempProfessionalInviteState =
  | { error: string }
  | {
      success: true
      professionalId: string
      inviteId: string
      invitedEmail: string
      inviteError?: string
    }

/**
 * Owner: create a temp professional (agenda-only access) and immediately send
 * an invite to the given email. If expiresAt is provided it must be a valid
 * ISO date string (YYYY-MM-DD or full ISO-8601); access will be revoked after
 * that instant both at the application layer and at the RLS layer.
 */
export async function createTempProfessionalAndInvite(
  name: string,
  inviteEmail: string,
  expiresAt?: string | null,
  locationIds: string[] = [],
  template: SecretariadoTemplate = 'recepcao',
): Promise<TempProfessionalInviteState> {
  const business = await getUserBusiness()
  if (!business) return { error: 'Negócio não encontrado.' }

  if (!isSecretariadoTemplate(template)) {
    return { error: 'Perfil de permissões inválido.' }
  }

  const trimmedName = name.trim()
  if (!trimmedName) return { error: 'Nome é obrigatório.' }

  const trimmedEmail = (inviteEmail ?? '').trim().toLowerCase()
  if (!trimmedEmail || !trimmedEmail.includes('@')) return { error: 'Informe um e-mail válido.' }

  // Validate optional expiry
  let expiresAtIso: string | null = null
  if (expiresAt) {
    const d = new Date(expiresAt)
    if (isNaN(d.getTime())) return { error: 'Data de validade inválida.' }
    if (d <= new Date()) return { error: 'A data de validade deve ser no futuro.' }
    expiresAtIso = d.toISOString()
  }

  const { canAddSecretary } = await import('@/lib/plans/plan-gates')
  const secretaryGate = await canAddSecretary(business.id)
  if ('error' in secretaryGate) return { error: secretaryGate.error }

  const { validateActiveBusinessLocationIds } = await import('./professional-agenda-locations')
  const validatedLocations = await validateActiveBusinessLocationIds(business.id, locationIds)
  if ('error' in validatedLocations) return { error: validatedLocations.error }

  const supabase = await createClient()

  // Create the temp professional row
  const { data: inserted, error: insertErr } = await supabase
    .from('business_professionals')
    .insert({
      business_id: business.id,
      name: trimmedName,
      professional_type: PROFESSIONAL_TYPE_SECRETARIADO,
      is_active: true,
      temp_access_expires_at: expiresAtIso,
      secretariado_template: template,
      secretariado_module_overrides: {},
    })
    .select('id')
    .single()

  if (insertErr || !inserted) {
    return { error: 'Não foi possível criar o perfil de secretariado.' }
  }

  const professionalId = inserted.id

  const accessRows = validatedLocations.locationIds.map((locationId) => ({
    business_id: business.id,
    professional_id: professionalId,
    location_id: locationId,
  }))
  const { error: accessErr } = await supabase
    .from('professional_agenda_location_access')
    .insert(accessRows)
  if (accessErr) {
    await supabase.from('business_professionals').delete().eq('id', professionalId)
    return { error: 'Não foi possível vincular as unidades ao secretariado.' }
  }

  // Send invite using the existing mechanism
  const inviteResult = await sendProfessionalInvite(professionalId, trimmedEmail)
  if ('error' in inviteResult && !inviteResult.inviteId) {
    await supabase
      .from('business_professionals')
      .delete()
      .eq('id', professionalId)
    return { error: inviteResult.error }
  }

  revalidatePath('/b/dashboard/professionals')
  return {
    success: true,
    professionalId,
    inviteId: inviteResult.inviteId!,
    invitedEmail: trimmedEmail,
    ...('error' in inviteResult ? { inviteError: inviteResult.error } : {}),
  }
}

export async function updateSecretariadoPermissions(
  professionalId: string,
  template: SecretariadoTemplate,
  overrides: SecretariadoModuleOverrides,
): Promise<{ error: string } | { success: true }> {
  const business = await getUserBusiness()
  if (!business) return { error: 'Negócio não encontrado.' }

  if (!isSecretariadoTemplate(template)) {
    return { error: 'Perfil de permissões inválido.' }
  }

  const supabase = await createClient()
  const { data: prof } = await supabase
    .from('business_professionals')
    .select('id, professional_type')
    .eq('id', professionalId)
    .eq('business_id', business.id)
    .maybeSingle()

  if (!prof) return { error: 'Profissional não encontrado.' }
  if (prof.professional_type !== PROFESSIONAL_TYPE_SECRETARIADO) {
    return { error: 'Este profissional não é secretariado.' }
  }

  const cleanOverrides = sanitizeSecretariadoOverrides(overrides)
  resolveSecretariadoPermissions(template, cleanOverrides)

  const { error } = await supabase
    .from('business_professionals')
    .update({
      secretariado_template: template,
      secretariado_module_overrides: cleanOverrides,
    })
    .eq('id', professionalId)
    .eq('business_id', business.id)

  if (error) return { error: 'Não foi possível salvar as permissões.' }

  const { GESTAO_HREF, gestaoSecretariadoProfilePath } = await import('@/lib/secretariado/gestao-routes')
  revalidatePath('/b/dashboard/professionals')
  revalidatePath(GESTAO_HREF)
  revalidatePath(gestaoSecretariadoProfilePath(professionalId))
  revalidatePath('/p/dashboard', 'layout')
  revalidatePath('/b/dashboard', 'layout')
  return { success: true }
}

/**
 * Owner: update the expiry date of a temp professional.
 */
export async function updateTempProfessionalExpiry(
  professionalId: string,
  expiresAt: string | null,
): Promise<{ error: string } | { success: true }> {
  const business = await getUserBusiness()
  if (!business) return { error: 'Negócio não encontrado.' }

  // Validate
  let expiresAtIso: string | null = null
  if (expiresAt) {
    const d = new Date(expiresAt)
    if (isNaN(d.getTime())) return { error: 'Data de validade inválida.' }
    expiresAtIso = d.toISOString()
  }

  const supabase = await createClient()
  const updated = await requireUpdatedRowId(
    supabase
      .from('business_professionals')
      .update({ temp_access_expires_at: expiresAtIso })
      .eq('id', professionalId)
      .eq('business_id', business.id)
      .eq('professional_type', PROFESSIONAL_TYPE_SECRETARIADO),
    'Profissional não encontrado.',
    () => 'Não foi possível atualizar a validade.',
  )
  if (updated.error) return { error: updated.error }

  revalidatePath('/b/dashboard/professionals')
  return { success: true }
}

/** Resumo leve para o menu lateral (sem dados sensíveis). */
export type ProfessionalNavSummary = {
  id: string
  name: string
  is_active: boolean
  avatar_url: string | null
}

export async function getProfessionalsNavSummary(): Promise<ProfessionalNavSummary[]> {
  const { resolveNavBusinessId } = await import('@/lib/secretariado/b-dashboard-context')
  const businessId = await resolveNavBusinessId()
  if (!businessId) return []

  const supabase = await createClient()
  const { data } = await supabase
    .from('business_professionals')
    .select('id, name, is_active, avatar_url')
    .eq('business_id', businessId)
    .is('deleted_at', null)
    .order('sort_order', { ascending: true })
    .order('name', { ascending: true })

  return (data ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    is_active: row.is_active,
    avatar_url:
      typeof row.avatar_url === 'string' && row.avatar_url.trim() ? row.avatar_url.trim() : null,
  }))
}


