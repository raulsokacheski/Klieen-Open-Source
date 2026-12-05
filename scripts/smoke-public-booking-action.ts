/**
 * Pedido público pela action submitBookingRequest, papel anon, sem sessão.
 * O dono lê a linha de volta. Apaga o usuário de ensaio no fim.
 *
 * node --experimental-transform-types --import ./scripts/register-local-ts.mjs scripts/smoke-public-booking-action.ts
 */
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import pg from 'pg'
import { signSessionToken } from '../src/lib/auth/session-token.ts'
import { weekdayFromIsoDate } from '../src/lib/booking/local-open-slots.ts'
import { getAdminPool, getPool } from '../src/lib/db/client.ts'
import { normalizePatientDisplayName } from '../src/lib/patients/normalize-patient-name.ts'
import { normalizeBrazilPhoneDigits } from '../src/lib/phone/normalize-brazil-phone.ts'

type CookieJar = { __klieenCookieJar?: Record<string, string> }

type SavedRow = {
  id: string
  patient_name: string
  status: string
  user_id: string | null
  preferred_date: string | Date | null
  preferred_time: string | null
}

function loadEnvLocal() {
  const file = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '.env.local')
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    const eq = trimmed.indexOf('=')
    if (eq < 1) continue
    const key = trimmed.slice(0, eq).trim()
    let value = trimmed.slice(eq + 1).trim()
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1)
    }
    if (process.env[key] === undefined) process.env[key] = value
  }
}

function fail(message: string): never {
  throw new Error(message)
}

function todaySaoPaulo(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date())
}

function addDays(iso: string, days: number): string {
  const [year, month, day] = iso.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10)
}

function shownDate(value: string | Date | null): string {
  if (value == null) return ''
  if (value instanceof Date) {
    const y = value.getFullYear()
    const m = String(value.getMonth() + 1).padStart(2, '0')
    const d = String(value.getDate()).padStart(2, '0')
    return `${y}-${m}-${d}`
  }
  return String(value).slice(0, 10)
}

async function main() {
  loadEnvLocal()
  const host = process.env.POSTGRES_HOST ?? ''
  if (!host || host.includes('supabase.co') || host.includes('supabase.com')) fail('host remoto')

  const stamp = Date.now().toString(36)
  const email = `pubbook-${stamp}@klieen.local`
  const typedName = `Ana Publica ${stamp}`
  const patientName = normalizePatientDisplayName(typedName)
  const typedPhone = '(41) 99999-0101'
  const patientPhone = normalizeBrazilPhoneDigits(typedPhone)
  if (patientPhone.length < 12) fail('telefone de ensaio curto demais')
  const preferredDate = addDays(todaySaoPaulo(), 14)
  const weekday = weekdayFromIsoDate(preferredDate)
  if (weekday == null) fail('data futura inválida')
  const preferredTime = '10:00'
  const serviceName = `Consulta ${stamp}`
  const professionalName = `Dra ${stamp}`
  const locationName = `Unidade ${stamp}`

  const owner = new pg.Client({
    host,
    port: Number(process.env.POSTGRES_PORT ?? 5432),
    database: process.env.POSTGRES_DB ?? 'klieen',
    user: process.env.POSTGRES_USER_OWNER ?? 'klieen_owner',
    password: process.env.SERVICE_PASSWORD_64_OWNER || process.env.SERVICE_PASSWORD_OWNER,
  })
  await owner.connect()

  let userId: string | null = null
  let businessId: string | null = null
  let bookingId: string | null = null
  let actionError: unknown = null
  const translatorErrors: string[] = []

  try {
    const created = await owner.query<{ id: string }>(
      `WITH created AS (
         INSERT INTO auth.users (email, encrypted_password, email_confirmed_at, role, aud)
         VALUES ($1, 'local', now(), 'authenticated', 'authenticated')
         RETURNING id
       )
       INSERT INTO public.app_users (id, email, password_hash, full_name, is_business_account, email_confirmed_at)
       SELECT id, $1, 'local', 'Dono Publico', true, now() FROM created
       RETURNING id`,
      [email],
    )
    userId = created.rows[0]?.id ?? null
    if (!userId) fail('cadastro falhou')
    await owner.query(
      `INSERT INTO public.user_profiles (user_id, full_name, is_business_account)
       VALUES ($1, 'Dono Publico', true)`,
      [userId],
    )

    const business = await owner.query<{ id: string }>(
      `INSERT INTO public.businesses (user_id, name, slug, phone, city, state, account_status)
       VALUES ($1, $2, $3, '5541999990101', 'Curitiba', 'PR', 'active')
       RETURNING id`,
      [userId, `Clinica ${stamp}`, `pubbook-${stamp}`],
    )
    businessId = business.rows[0]?.id ?? null
    if (!businessId) fail('negócio sem id')

    const location = await owner.query<{ id: string }>(
      `INSERT INTO public.business_locations (
         business_id, name, phone, address_street, address_number, address_city, address_state,
         latitude, longitude, is_main, is_active, setup_completed_at
       ) VALUES ($1, $2, '5541999990101', 'Rua A', '10', 'Curitiba', 'PR', -25.4, -49.2, true, true, now())
       RETURNING id`,
      [businessId, locationName],
    )
    const locationId = location.rows[0]?.id
    if (!locationId) fail('unidade sem id')

    const service = await owner.query<{ id: string }>(
      `INSERT INTO public.business_services (business_id, name, duration_min, price_cents, is_active)
       VALUES ($1, $2, 30, 15000, true)
       RETURNING id`,
      [businessId, serviceName],
    )
    const serviceId = service.rows[0]?.id
    if (!serviceId) fail('serviço sem id')

    const professional = await owner.query<{ id: string }>(
      `INSERT INTO public.business_professionals (
         business_id, name, profession, practice_areas, auto_accept_requests, is_active
       ) VALUES ($1, $2, 'Optometrista', $3, false, true)
       RETURNING id`,
      [businessId, professionalName, ['optometria']],
    )
    const professionalId = professional.rows[0]?.id
    if (!professionalId) fail('profissional sem id')

    const schedule = await owner.query<{ id: string }>(
      `INSERT INTO public.professional_schedules (
         professional_id, location_id, day_of_week, segment_index, start_time, end_time,
         fortnight_phase, schedule_cycle_weeks
       ) VALUES ($1, $2, $3, 0, '08:00', '18:00', -1, 1)
       RETURNING id`,
      [professionalId, locationId, weekday],
    )
    if (!schedule.rows[0]?.id) fail('horário sem id')

    const jar = globalThis as CookieJar
    jar.__klieenCookieJar = {}

    const originalError = console.error.bind(console)
    console.error = (...args: unknown[]) => {
      const line = args.map((item) => (item instanceof Error ? item.message : String(item))).join(' ')
      if (
        (line.startsWith('Postgres query:') || line.startsWith('Postgres rpc:')) &&
        !/column .+ does not exist/i.test(line)
      ) {
        translatorErrors.push(line)
      }
      originalError(...args)
    }

    try {
      const { submitBookingRequest, getBookingRequestsInDateRange } = await import(
        '../src/lib/actions/booking-request.ts'
      )
      const form = new FormData()
      form.set('business_id', businessId)
      form.set('patient_name', typedName)
      form.set('patient_phone', typedPhone)
      form.set('preferred_date', preferredDate)
      form.set('preferred_time', preferredTime)
      form.set('service_id', serviceId)
      form.set('service_name', serviceName)
      form.set('service_duration_min', '30')
      form.set('location_id', locationId)
      form.set('location_name', locationName)
      form.set('professional_id', professionalId)
      form.set('professional_name', professionalName)

      const result = await submitBookingRequest(undefined, form)
      if (!result || 'error' in result) fail(result?.error ?? 'action sem retorno')
      if (result.name !== patientName.split(' ')[0]) fail(`nome devolvido: ${result.name}`)

      const sid = crypto.randomUUID()
      const exp = Math.floor(Date.now() / 1000) + 60 * 30
      const token = await signSessionToken({ sub: userId, sid, exp, biz: true })
      if (!token) fail('SESSION_SECRET ausente')
      await owner.query(
        `INSERT INTO public.app_sessions (id, user_id, token_hash, expires_at)
         VALUES ($1, $2, $3, to_timestamp($4))`,
        [sid, userId, createHash('sha256').update(token).digest('hex'), exp],
      )
      jar.__klieenCookieJar = {
        klieen_session: token,
        active_business_id: businessId,
      }

      const { createClient } = await import('../src/lib/db-client/server.ts')
      const supabase = await createClient()
      const { data, error } = await supabase
        .from('booking_requests')
        .select('id, patient_name, status, user_id, preferred_date, preferred_time')
        .eq('business_id', businessId)
        .eq('patient_name', patientName)
        .maybeSingle()
      if (error) fail(error.message)
      const row = data as SavedRow | null
      if (!row) fail('dono não leu o pedido')
      bookingId = row.id
      if (row.user_id) fail('pedido gravou user_id; visitante não estava anônimo')
      if (row.status !== 'pending' && row.status !== 'scheduled') fail(`status gravado: ${row.status}`)
      if (shownDate(row.preferred_date) !== preferredDate) fail(`data gravada: ${shownDate(row.preferred_date)}`)
      if (!String(row.preferred_time ?? '').startsWith(preferredTime)) {
        fail(`horário gravado: ${String(row.preferred_time)}`)
      }

      const listed = await getBookingRequestsInDateRange({
        businessId,
        dateFrom: preferredDate,
        dateTo: preferredDate,
        includeConfirmationStatus: false,
      })
      const onAgenda = listed.some((item) => item.patient_name === patientName && item.id === row.id)
      if (!onAgenda) fail('agenda do dono não listou o paciente')

      const requests = await getBookingRequestsInDateRange({
        businessId,
        dateFrom: preferredDate,
        dateTo: preferredDate,
        statuses: ['pending', 'contacted'],
        includeConfirmationStatus: false,
      })
      const showsOnRequests = row.status !== 'pending' || requests.some((item) => item.id === row.id)
      if (!showsOnRequests) fail('solicitações do dono não listaram o paciente')

      if (translatorErrors.length > 0) fail(`tradutor: ${translatorErrors.join(' | ')}`)

      console.log(`status=${row.status} paciente=${row.patient_name}`)
      console.log('smoke-public-booking-action ok')
    } finally {
      console.error = originalError
    }
  } catch (error) {
    actionError = error
  } finally {
    let leftover: string | null = null
    try {
      if (userId) {
        await owner.query('DELETE FROM auth.users WHERE id = $1', [userId])
        const left = await owner.query<{
          auth_users: number
          app_users: number
          sessions: number
          profiles: number
          businesses: number
          bookings: number
          locations: number
          services: number
          professionals: number
          schedules: number
        }>(
          `SELECT
             (SELECT count(*)::int FROM auth.users WHERE id = $1) AS auth_users,
             (SELECT count(*)::int FROM public.app_users WHERE id = $1) AS app_users,
             (SELECT count(*)::int FROM public.app_sessions WHERE user_id = $1) AS sessions,
             (SELECT count(*)::int FROM public.user_profiles WHERE user_id = $1) AS profiles,
             (SELECT count(*)::int FROM public.businesses WHERE user_id = $1 OR id = $2::uuid) AS businesses,
             (SELECT count(*)::int FROM public.booking_requests WHERE business_id = $2::uuid OR id = $3::uuid) AS bookings,
             (SELECT count(*)::int FROM public.business_locations WHERE business_id = $2::uuid) AS locations,
             (SELECT count(*)::int FROM public.business_services WHERE business_id = $2::uuid) AS services,
             (SELECT count(*)::int FROM public.business_professionals WHERE business_id = $2::uuid) AS professionals,
             (SELECT count(*)::int FROM public.professional_schedules ps
               WHERE ps.professional_id IN (
                 SELECT id FROM public.business_professionals WHERE business_id = $2::uuid
               )) AS schedules`,
          [userId, businessId, bookingId],
        )
        const row = left.rows[0]
        const remaining = row
          ? Object.entries(row)
              .filter((entry) => Number(entry[1]) > 0)
              .map((entry) => `${entry[0]}=${entry[1]}`)
          : ['leitura do resto falhou']
        if (remaining.length > 0) leftover = `restou após DELETE auth.users: ${remaining.join(' ')}`
        else console.log('ensaio apagado')
      }
    } catch (error) {
      leftover = error instanceof Error ? error.message : 'falha ao apagar o ensaio'
    } finally {
      await owner.end()
      await getPool().end()
      await getAdminPool().end()
    }
    const actionMessage = actionError instanceof Error ? actionError.message : actionError ? 'falha' : null
    if (leftover && actionMessage) throw new Error(`${actionMessage}; ${leftover}`)
    if (leftover) throw new Error(leftover)
    if (actionMessage) throw new Error(actionMessage)
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : 'falha')
  process.exit(1)
})
