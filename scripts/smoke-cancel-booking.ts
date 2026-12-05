/**
 * O dono cancela um pedido pending. Um usuário sem o consultório não cancela.
 * O dono reagenda outro pedido e a data nova é lida de volta com a sessão dele.
 * Não envia e-mail, WhatsApp, Evolution nem Asaas. Apaga os usuários de ensaio no fim.
 *
 * node --experimental-transform-types --import ./scripts/register-local-ts.mjs scripts/smoke-cancel-booking.ts
 */
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import pg from 'pg'
import { signSessionToken } from '../src/lib/auth/session-token.ts'
import { getAdminPool, getPool } from '../src/lib/db/client.ts'

type CookieJar = { __klieenCookieJar?: Record<string, string> }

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
  const date = new Date(Date.UTC(year, month - 1, day))
  date.setUTCDate(date.getUTCDate() + days)
  const y = date.getUTCFullYear()
  const m = String(date.getUTCMonth() + 1).padStart(2, '0')
  const d = String(date.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function shownDate(value: string | Date | null | undefined): string {
  if (value == null) return ''
  if (value instanceof Date) {
    const y = value.getFullYear()
    const m = String(value.getMonth() + 1).padStart(2, '0')
    const d = String(value.getDate()).padStart(2, '0')
    return `${y}-${m}-${d}`
  }
  return String(value).slice(0, 10)
}

function shownTime(value: string | null | undefined): string {
  return String(value ?? '').slice(0, 5)
}

function assertSafeError(message: string) {
  if (/select |insert |update |delete |syntax|relation |postgres/i.test(message)) {
    fail('erro vazou SQL')
  }
}

async function openSession(
  db: pg.Client,
  userId: string,
  businessAccount: boolean,
  businessId?: string,
) {
  const sid = crypto.randomUUID()
  const exp = Math.floor(Date.now() / 1000) + 60 * 30
  const token = await signSessionToken({ sub: userId, sid, exp, biz: businessAccount })
  if (!token) fail('SESSION_SECRET ausente')
  await db.query(
    `INSERT INTO public.app_sessions (id, user_id, token_hash, expires_at)
     VALUES ($1, $2, $3, to_timestamp($4))`,
    [sid, userId, createHash('sha256').update(token).digest('hex'), exp],
  )
  const jar = globalThis as CookieJar
  jar.__klieenCookieJar = businessId
    ? { klieen_session: token, active_business_id: businessId }
    : { klieen_session: token }
}

async function readBooking(id: string, businessId: string) {
  const { createClient } = await import('../src/lib/db-client/server.ts')
  return (await createClient())
    .from('booking_requests')
    .select('id, status, preferred_date, preferred_time')
    .eq('id', id)
    .eq('business_id', businessId)
    .maybeSingle()
}

async function main() {
  loadEnvLocal()
  const host = process.env.POSTGRES_HOST ?? ''
  if (!host || host.includes('supabase.co') || host.includes('supabase.com')) fail('host remoto')

  const stamp = Date.now().toString(36)
  const ownerEmail = `dono-cancelar-${stamp}@klieen.local`
  const outsiderEmail = `estranho-cancelar-${stamp}@klieen.local`
  const patientName = `Paciente Cancelar ${stamp}`
  const rescheduleName = `Paciente Reagendar ${stamp}`
  const today = todaySaoPaulo()
  const newDate = addDays(today, 1)
  const newTime = '10:00'

  const db = new pg.Client({
    host,
    port: Number(process.env.POSTGRES_PORT ?? 5432),
    database: process.env.POSTGRES_DB ?? 'klieen',
    user: process.env.POSTGRES_USER_OWNER ?? 'klieen_owner',
    password: process.env.SERVICE_PASSWORD_64_OWNER || process.env.SERVICE_PASSWORD_OWNER,
  })
  await db.connect()

  let ownerId: string | null = null
  let outsiderId: string | null = null
  let businessId: string | null = null
  let cancelId: string | null = null
  let rescheduleId: string | null = null
  let actionError: unknown = null
  const translatorErrors: string[] = []

  try {
    const owner = await db.query<{ id: string }>(
      `WITH created AS (
         INSERT INTO auth.users (email, encrypted_password, email_confirmed_at, last_sign_in_at, role, aud)
         VALUES ($1, 'local', now(), now(), 'authenticated', 'authenticated')
         RETURNING id
       )
       INSERT INTO public.app_users (id, email, password_hash, full_name, is_business_account, email_confirmed_at)
       SELECT id, $1, 'local', 'Dono Cancelar', true, now() FROM created
       RETURNING id`,
      [ownerEmail],
    )
    ownerId = owner.rows[0]?.id ?? null
    if (!ownerId) fail('dono sem id')
    await db.query(
      `INSERT INTO public.user_profiles (user_id, full_name, is_business_account)
       VALUES ($1, 'Dono Cancelar', true)`,
      [ownerId],
    )

    const business = await db.query<{ id: string }>(
      `INSERT INTO public.businesses (user_id, name, slug, phone, city, state, account_status)
       VALUES ($1, $2, $3, '41999990000', 'Curitiba', 'PR', 'active')
       RETURNING id`,
      [ownerId, `Clinica ${stamp}`, `cancelar-${stamp}`],
    )
    businessId = business.rows[0]?.id ?? null
    if (!businessId) fail('negócio sem id')

    const location = await db.query<{ id: string }>(
      `INSERT INTO public.business_locations (
         business_id, name, phone, address_street, address_number, address_city, address_state,
         latitude, longitude, is_main, is_active, setup_completed_at
       ) VALUES ($1, $2, '41999990000', 'Rua A', '10', 'Curitiba', 'PR', -25.4, -49.2, true, true, now())
       RETURNING id`,
      [businessId, `Unidade ${stamp}`],
    )
    const locationId = location.rows[0]?.id
    if (!locationId) fail('unidade sem id')

    const service = await db.query<{ id: string }>(
      `INSERT INTO public.business_services (business_id, name, duration_min, price_cents, is_active)
       VALUES ($1, $2, 30, 15000, true)
       RETURNING id`,
      [businessId, `Consulta ${stamp}`],
    )
    const serviceId = service.rows[0]?.id
    if (!serviceId) fail('serviço sem id')

    const professional = await db.query<{ id: string }>(
      `INSERT INTO public.business_professionals (
         business_id, name, profession, practice_areas, auto_accept_requests, is_active
       ) VALUES ($1, $2, 'Optometrista', $3, false, true)
       RETURNING id`,
      [businessId, `Dra ${stamp}`, ['optometria']],
    )
    const professionalId = professional.rows[0]?.id
    if (!professionalId) fail('profissional sem id')

    await db.query(
      `INSERT INTO public.professional_services (professional_id, service_id, location_id)
       VALUES ($1, $2, $3)`,
      [professionalId, serviceId, locationId],
    )
    await db.query(
      `INSERT INTO public.professional_schedules (
         professional_id, location_id, day_of_week, segment_index, start_time, end_time,
         fortnight_phase, schedule_cycle_weeks
       )
       SELECT $1, $2, day_of_week, 0, '08:00', '18:00', -1, 1
       FROM generate_series(0, 6) AS day_of_week`,
      [professionalId, locationId],
    )

    const cancelBooking = await db.query<{ id: string; status: string }>(
      `INSERT INTO public.booking_requests (
         business_id, patient_name, patient_phone, preferred_date, preferred_time,
         service_id, service_name, service_duration_min, location_id, location_name,
         professional_id, professional_name, status
       ) VALUES (
         $1, $2, '5541999990008', $3::date, '09:00',
         $4, $5, 30, $6, $7, $8, $9, 'pending'
       )
       RETURNING id, status`,
      [
        businessId,
        patientName,
        today,
        serviceId,
        `Consulta ${stamp}`,
        locationId,
        `Unidade ${stamp}`,
        professionalId,
        `Dra ${stamp}`,
      ],
    )
    cancelId = cancelBooking.rows[0]?.id ?? null
    const statusBefore = cancelBooking.rows[0]?.status ?? ''
    if (!cancelId) fail('pedido sem id')
    console.log(`status antes ${statusBefore}`)
    if (statusBefore !== 'pending') fail(`status inicial: ${statusBefore || 'vazio'}`)

    const rescheduleBooking = await db.query<{ id: string }>(
      `INSERT INTO public.booking_requests (
         business_id, patient_name, patient_phone, preferred_date, preferred_time,
         service_id, service_name, service_duration_min, location_id, location_name,
         professional_id, professional_name, status
       ) VALUES (
         $1, $2, '5541999990009', $3::date, '09:00',
         $4, $5, 30, $6, $7, $8, $9, 'pending'
       )
       RETURNING id`,
      [
        businessId,
        rescheduleName,
        addDays(today, 2),
        serviceId,
        `Consulta ${stamp}`,
        locationId,
        `Unidade ${stamp}`,
        professionalId,
        `Dra ${stamp}`,
      ],
    )
    rescheduleId = rescheduleBooking.rows[0]?.id ?? null
    if (!rescheduleId) fail('pedido de reagendamento sem id')

    const outsider = await db.query<{ id: string }>(
      `WITH created AS (
         INSERT INTO auth.users (email, encrypted_password, email_confirmed_at, last_sign_in_at, role, aud)
         VALUES ($1, 'local', now(), now(), 'authenticated', 'authenticated')
         RETURNING id
       )
       INSERT INTO public.app_users (id, email, password_hash, full_name, is_business_account, email_confirmed_at)
       SELECT id, $1, 'local', 'Estranho Cancelar', false, now() FROM created
       RETURNING id`,
      [outsiderEmail],
    )
    outsiderId = outsider.rows[0]?.id ?? null
    if (!outsiderId) fail('estranho sem id')
    if (outsiderId === ownerId) fail('mesmo uuid nos dois usuários')
    await db.query(
      `INSERT INTO public.user_profiles (user_id, full_name, is_business_account)
       VALUES ($1, 'Estranho Cancelar', false)`,
      [outsiderId],
    )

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
      await openSession(db, outsiderId, false, businessId)
      const { updateBookingRequestStatus, rescheduleBookingRequest } = await import(
        '../src/lib/actions/booking-request.ts'
      )
      const denied = await updateBookingRequestStatus(cancelId, 'cancelled')
      if (!denied.error) fail('cancelamento sem o consultório voltou sucesso')
      assertSafeError(denied.error)
      console.log(`erro estranho ${denied.error}`)

      const stillPending = await db.query<{ status: string }>(
        `SELECT status FROM public.booking_requests WHERE id = $1`,
        [cancelId],
      )
      const statusAfterOutsider = stillPending.rows[0]?.status ?? ''
      console.log(`status após estranho ${statusAfterOutsider}`)
      if (statusAfterOutsider !== 'pending') fail(`status gravado: ${statusAfterOutsider || 'vazio'}`)

      await openSession(db, ownerId, true, businessId)
      const cancelled = await updateBookingRequestStatus(cancelId, 'cancelled')
      if (cancelled.error) {
        const extra = translatorErrors.length > 0 ? ` tradutor: ${translatorErrors.join(' | ')}` : ''
        fail(`${cancelled.error}${extra}`)
      }

      const ownerAfterCancel = await readBooking(cancelId, businessId)
      if (ownerAfterCancel.error || !ownerAfterCancel.data) {
        fail(ownerAfterCancel.error?.message ?? 'dono não leu a linha cancelada')
      }
      const statusAfter = String(ownerAfterCancel.data.status ?? '')
      console.log(`status depois ${statusAfter}`)
      if (statusAfter !== 'cancelled') fail(`status gravado: ${statusAfter || 'vazio'}`)

      const moved = await rescheduleBookingRequest(rescheduleId, newDate, newTime)
      if (moved.error) {
        const extra = translatorErrors.length > 0 ? ` tradutor: ${translatorErrors.join(' | ')}` : ''
        fail(`${moved.error}${extra}`)
      }

      const ownerAfterMove = await readBooking(rescheduleId, businessId)
      if (ownerAfterMove.error || !ownerAfterMove.data) {
        fail(ownerAfterMove.error?.message ?? 'dono não leu a linha reagendada')
      }
      const readDate = shownDate(ownerAfterMove.data.preferred_date)
      const readTime = shownTime(ownerAfterMove.data.preferred_time)
      const readStatus = String(ownerAfterMove.data.status ?? '')
      console.log(`reagendado ${readDate} ${readTime} status ${readStatus}`)
      if (readDate !== newDate) fail(`data lida pelo dono: ${readDate || 'vazia'}`)
      if (readTime !== newTime) fail(`horário lido pelo dono: ${readTime || 'vazio'}`)
      if (readStatus !== 'scheduled') fail(`status do reagendamento: ${readStatus || 'vazio'}`)
      if (translatorErrors.length > 0) fail(`tradutor: ${translatorErrors.join(' | ')}`)

      await new Promise((resolve) => setTimeout(resolve, 1500))
      console.log('smoke-cancel-booking ok')
    } finally {
      console.error = originalError
    }
  } catch (error) {
    actionError = error
  } finally {
    let leftover: string | null = null
    try {
      const ids = [ownerId, outsiderId].filter((id): id is string => Boolean(id))
      if (ids.length > 0) {
        await db.query('DELETE FROM auth.users WHERE id = ANY($1::uuid[])', [ids])
        const left = await db.query<{
          auth_users: number
          app_users: number
          sessions: number
          profiles: number
          businesses: number
          bookings: number
          professionals: number
          locations: number
          services: number
          schedules: number
          links: number
        }>(
          `SELECT
             (SELECT count(*)::int FROM auth.users WHERE id = ANY($1::uuid[])) AS auth_users,
             (SELECT count(*)::int FROM public.app_users WHERE id = ANY($1::uuid[])) AS app_users,
             (SELECT count(*)::int FROM public.app_sessions WHERE user_id = ANY($1::uuid[])) AS sessions,
             (SELECT count(*)::int FROM public.user_profiles WHERE user_id = ANY($1::uuid[])) AS profiles,
             (SELECT count(*)::int FROM public.businesses WHERE user_id = ANY($1::uuid[]) OR id = $2::uuid) AS businesses,
             (SELECT count(*)::int FROM public.booking_requests WHERE business_id = $2::uuid OR id = ANY($3::uuid[])) AS bookings,
             (SELECT count(*)::int FROM public.business_professionals WHERE business_id = $2::uuid) AS professionals,
             (SELECT count(*)::int FROM public.business_locations WHERE business_id = $2::uuid) AS locations,
             (SELECT count(*)::int FROM public.business_services WHERE business_id = $2::uuid) AS services,
             (SELECT count(*)::int FROM public.professional_schedules ps
               WHERE ps.professional_id IN (
                 SELECT id FROM public.business_professionals WHERE business_id = $2::uuid
               )) AS schedules,
             (SELECT count(*)::int FROM public.professional_services ps
               WHERE ps.professional_id IN (
                 SELECT id FROM public.business_professionals WHERE business_id = $2::uuid
               )) AS links`,
          [ids, businessId, [cancelId, rescheduleId].filter((id): id is string => Boolean(id))],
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
      await db.end()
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
