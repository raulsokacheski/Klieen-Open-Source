import { createClient } from '@/lib/db-client/server'

/** Alinhado a `booking_requests.status` / `BookingRequest['status']`. */
export type PatientBookingStatus =
  | 'pending'
  | 'contacted'
  | 'scheduled'
  | 'cancelled'
  | 'done'
  | 'late'

export type PatientBusinessSummary = {
  name: string
  slug: string
  city: string | null
  state: string | null
}

export type PatientBookingRow = {
  id: string
  business_id: string
  status: PatientBookingStatus
  preferred_date: string | null
  preferred_time: string | null
  service_name: string | null
  location_name: string | null
  professional_name: string | null
  created_at: string
  checked_in_at: string | null
  session_started_at: string | null
  session_ended_at: string | null
  business: PatientBusinessSummary | null
}

const PATIENT_ACTIVE_STATUSES: PatientBookingStatus[] = ['pending', 'contacted', 'scheduled']

function isMissingCheckedInAtColumn(error: { message?: string } | null): boolean {
  return Boolean(error?.message?.toLowerCase().includes('checked_in_at'))
}

export function getTodayDateSaoPaulo(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date())
}

function normalizePatientBusinessEmbed(raw: unknown): PatientBusinessSummary | null {
  if (!raw) return null
  const o = Array.isArray(raw) ? raw[0] : raw
  if (!o || typeof o !== 'object') return null
  const x = o as Record<string, unknown>
  const name = x.name
  const slug = x.slug
  if (typeof name !== 'string' || typeof slug !== 'string') return null
  return {
    name,
    slug,
    city: typeof x.city === 'string' ? x.city : null,
    state: typeof x.state === 'string' ? x.state : null,
  }
}

function mapRawToPatientBookingRow(raw: Record<string, unknown>): PatientBookingRow | null {
  const id = raw.id
  const business_id = raw.business_id
  const status = raw.status
  if (typeof id !== 'string' || typeof business_id !== 'string' || typeof status !== 'string') return null
  const allowed: PatientBookingStatus[] = ['pending', 'contacted', 'scheduled', 'cancelled', 'done', 'late']
  if (!allowed.includes(status as PatientBookingStatus)) return null
  return {
    id,
    business_id,
    status: status as PatientBookingStatus,
    preferred_date: typeof raw.preferred_date === 'string' ? raw.preferred_date : null,
    preferred_time: typeof raw.preferred_time === 'string' ? raw.preferred_time : null,
    service_name: typeof raw.service_name === 'string' ? raw.service_name : null,
    location_name: typeof raw.location_name === 'string' ? raw.location_name : null,
    professional_name: typeof raw.professional_name === 'string' ? raw.professional_name : null,
    created_at: typeof raw.created_at === 'string' ? raw.created_at : new Date().toISOString(),
    checked_in_at: typeof raw.checked_in_at === 'string' ? raw.checked_in_at : null,
    session_started_at: typeof raw.session_started_at === 'string' ? raw.session_started_at : null,
    session_ended_at: typeof raw.session_ended_at === 'string' ? raw.session_ended_at : null,
    business: normalizePatientBusinessEmbed(raw.businesses),
  }
}

function sortPatientBookingsActive(a: PatientBookingRow, b: PatientBookingRow): number {
  const da = a.preferred_date ?? ''
  const db = b.preferred_date ?? ''
  if (da !== db) return da.localeCompare(db)
  const ta = a.preferred_time ?? ''
  const tb = b.preferred_time ?? ''
  if (ta !== tb) return ta.localeCompare(tb)
  return a.created_at.localeCompare(b.created_at)
}

function sortPatientBookingsHistory(a: PatientBookingRow, b: PatientBookingRow): number {
  const da = a.preferred_date ?? a.created_at.slice(0, 10)
  const db = b.preferred_date ?? b.created_at.slice(0, 10)
  if (da !== db) return db.localeCompare(da)
  const ta = a.preferred_time ?? ''
  const tb = b.preferred_time ?? ''
  if (ta !== tb) return tb.localeCompare(ta)
  return b.created_at.localeCompare(a.created_at)
}

export function partitionPatientBookings(
  rows: PatientBookingRow[],
  todaySp: string
): { active: PatientBookingRow[]; history: PatientBookingRow[] } {
  const active: PatientBookingRow[] = []
  const history: PatientBookingRow[] = []
  for (const row of rows) {
    const inActiveStatus = PATIENT_ACTIVE_STATUSES.includes(row.status)
    const dateOk = row.preferred_date === null || row.preferred_date >= todaySp
    if (inActiveStatus && dateOk) active.push(row)
    else history.push(row)
  }
  active.sort(sortPatientBookingsActive)
  history.sort(sortPatientBookingsHistory)
  return { active, history }
}

function bookingStartMsSaoPaulo(row: PatientBookingRow): number | null {
  if (!row.preferred_date) return null
  const tm = row.preferred_time?.slice(0, 5) ?? '00:00'
  const ms = Date.parse(`${row.preferred_date}T${tm}:00-03:00`)
  return Number.isNaN(ms) ? null : ms
}

/** Próxima consulta: primeiro horário futuro; senão pedido sem data; senão a mais recente entre as ativas. */
export function pickNextPatientBooking(active: PatientBookingRow[]): PatientBookingRow | null {
  if (active.length === 0) return null
  const now = Date.now()
  const undated = active.filter((r) => !r.preferred_date).sort((a, b) => a.created_at.localeCompare(b.created_at))
  const dated = active.filter((r) => r.preferred_date)
  const futureDated = dated
    .map((r) => ({ row: r, ms: bookingStartMsSaoPaulo(r) }))
    .filter((x): x is { row: PatientBookingRow; ms: number } => x.ms !== null && x.ms >= now)
    .sort((a, b) => a.ms - b.ms)
  if (futureDated.length > 0) return futureDated[0].row
  if (undated.length > 0) return undated[0]
  const pastOrToday = dated
    .map((r) => ({ row: r, ms: bookingStartMsSaoPaulo(r) }))
    .filter((x): x is { row: PatientBookingRow; ms: number } => x.ms !== null)
    .sort((a, b) => a.ms - b.ms)
  if (pastOrToday.length > 0) return pastOrToday[0].row
  return active[0]
}

const PATIENT_BOOKING_SELECT = `
  id,
  business_id,
  status,
  preferred_date,
  preferred_time,
  service_name,
  location_name,
  professional_name,
  created_at,
  checked_in_at,
  session_started_at,
  session_ended_at,
  businesses ( name, slug, city, state )
`

export async function getPatientOwnBookings(): Promise<PatientBookingRow[]> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return []

  let { data, error } = await supabase
    .from('booking_requests')
    .select(PATIENT_BOOKING_SELECT)
    .eq('user_id', user.id)

  if (error && isMissingCheckedInAtColumn(error)) {
    const fallbackSelect = PATIENT_BOOKING_SELECT.replace(/\s*checked_in_at,\s*/m, '')
    const second = await supabase.from('booking_requests').select(fallbackSelect).eq('user_id', user.id)
    data = second.data as typeof data
    error = second.error
  }
  if (error || !data) return []

  const rows: PatientBookingRow[] = []
  for (const item of data) {
    if (!item || typeof item !== 'object') continue
    const mapped = mapRawToPatientBookingRow(item as Record<string, unknown>)
    if (mapped) rows.push(mapped)
  }
  return rows
}

export async function getPatientBookingsPartitioned(): Promise<{
  active: PatientBookingRow[]
  history: PatientBookingRow[]
  todaySp: string
}> {
  const rows = await getPatientOwnBookings()
  const todaySp = getTodayDateSaoPaulo()
  return { ...partitionPatientBookings(rows, todaySp), todaySp }
}
