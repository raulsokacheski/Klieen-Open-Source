/**
 * POST /api/v1/businesses/[slug]/bookings com Bearer da sessão do paciente.
 * O dono lê a linha: status pending e user_id igual ao id do paciente.
 * Não envia e-mail. Apaga os dois usuários de ensaio no fim.
 *
 * node --experimental-transform-types --import ./scripts/register-local-ts.mjs scripts/smoke-mobile-booking-as-user.ts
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

function detail(body: unknown): string {
  if (typeof body === 'string') return body.slice(0, 180)
  return JSON.stringify(body).slice(0, 180)
}

async function insertAppUser(
  owner: pg.Client,
  email: string,
  fullName: string,
  isBusiness: boolean,
): Promise<string> {
  const created = await owner.query<{ id: string }>(
    `WITH created AS (
       INSERT INTO auth.users (email, encrypted_password, email_confirmed_at, role, aud)
       VALUES ($1, 'local', now(), 'authenticated', 'authenticated')
       RETURNING id
     )
     INSERT INTO public.app_users (id, email, password_hash, full_name, is_business_account, email_confirmed_at)
     SELECT id, $1, 'local', $2, $3, now() FROM created
     RETURNING id`,
    [email, fullName, isBusiness],
  )
  const userId = created.rows[0]?.id ?? null
  if (!userId) fail('cadastro falhou')
  await owner.query(
    `INSERT INTO public.user_profiles (user_id, full_name, is_business_account)
     VALUES ($1, $2, $3)`,
    [userId, fullName, isBusiness],
  )
  return userId
}

async function main() {
  loadEnvLocal()
  const host = process.env.POSTGRES_HOST ?? ''
  if (!host || host.includes('supabase.co') || host.includes('supabase.com')) fail('host remoto')

  const base = process.env.SMOKE_BASE_URL ?? 'http://127.0.0.1:3000'
  const stamp = Date.now().toString(36)
  const ownerEmail = `app-conta-dono-${stamp}@klieen.local`
  const patientEmail = `app-conta-pac-${stamp}@klieen.local`
  const typedName = `Bia App ${stamp}`
  const patientName = normalizePatientDisplayName(typedName)
  const typedPhone = '(41) 97766-0303'
  const patientPhone = normalizeBrazilPhoneDigits(typedPhone)
  if (patientPhone.length < 12) fail('telefone de ensaio curto demais')
  const preferredDate = addDays(todaySaoPaulo(), 21)
  const weekday = weekdayFromIsoDate(preferredDate)
  if (weekday == null) fail('data futura inválida')
  const preferredTime = '11:00'
  const serviceName = `Consulta ${stamp}`
  const professionalName = `Dra ${stamp}`
  const locationName = `Unidade ${stamp}`
  const slug = `app-conta-${stamp}`

  const owner = new pg.Client({
    host,
    port: Number(process.env.POSTGRES_PORT ?? 5432),
    database: process.env.POSTGRES_DB ?? 'klieen',
    user: process.env.POSTGRES_USER_OWNER ?? 'klieen_owner',
    password: process.env.SERVICE_PASSWORD_64_OWNER || process.env.SERVICE_PASSWORD_OWNER,
  })
  await owner.connect()

  let ownerId: string | null = null
  let patientId: string | null = null
  let businessId: string | null = null
  let bookingId: string | null = null
  let actionError: unknown = null

  try {
    ownerId = await insertAppUser(owner, ownerEmail, 'Dono App', true)
    patientId = await insertAppUser(owner, patientEmail, 'Paciente App', false)

    const business = await owner.query<{ id: string }>(
      `INSERT INTO public.businesses (user_id, name, slug, phone, city, state, account_status)
       VALUES ($1, $2, $3, '5541977660303', 'Curitiba', 'PR', 'active')
       RETURNING id`,
      [ownerId, `Clinica ${stamp}`, slug],
    )
    businessId = business.rows[0]?.id ?? null
    if (!businessId) fail('negócio sem id')

    const location = await owner.query<{ id: string }>(
      `INSERT INTO public.business_locations (
         business_id, name, phone, address_street, address_number, address_city, address_state,
         latitude, longitude, is_main, is_active, setup_completed_at
       ) VALUES ($1, $2, '5541977660303', 'Rua A', '10', 'Curitiba', 'PR', -25.4, -49.2, true, true, now())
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

    const sid = crypto.randomUUID()
    const exp = Math.floor(Date.now() / 1000) + 60 * 30
    const token = await signSessionToken({ sub: patientId, sid, exp, biz: false })
    if (!token) fail('SESSION_SECRET ausente')
    await owner.query(
      `INSERT INTO public.app_sessions (id, user_id, token_hash, expires_at)
       VALUES ($1, $2, $3, to_timestamp($4))`,
      [sid, patientId, createHash('sha256').update(token).digest('hex'), exp],
    )

    const response = await fetch(`${base}/api/v1/businesses/${slug}/bookings`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        patient_name: typedName,
        patient_phone: typedPhone,
        preferred_date: preferredDate,
        preferred_time: preferredTime,
        service_id: serviceId,
        professional_id: professionalId,
        location_id: locationId,
        data_consent: true,
      }),
    })
    const body = response.status === 201 || response.status === 200 ? await response.json() : await response.text()
    const createdId =
      body && typeof body === 'object' && !Array.isArray(body) && typeof body.id === 'string' ? body.id : null
    const postedStatus =
      body && typeof body === 'object' && !Array.isArray(body) && typeof body.status === 'string' ? body.status : ''
    console.log(`POST /api/v1/businesses/[slug]/bookings ${response.status} ${createdId ? 'id' : 'sem id'}`)
    if ((response.status !== 201 && response.status !== 200) || !createdId) {
      fail(`pedido ${response.status} ${detail(body)}`)
    }

    const ownerSid = crypto.randomUUID()
    const ownerExp = Math.floor(Date.now() / 1000) + 60 * 30
    const ownerToken = await signSessionToken({ sub: ownerId, sid: ownerSid, exp: ownerExp, biz: true })
    if (!ownerToken) fail('SESSION_SECRET ausente')
    await owner.query(
      `INSERT INTO public.app_sessions (id, user_id, token_hash, expires_at)
       VALUES ($1, $2, $3, to_timestamp($4))`,
      [ownerSid, ownerId, createHash('sha256').update(ownerToken).digest('hex'), ownerExp],
    )
    const jar = globalThis as CookieJar
    jar.__klieenCookieJar = {
      klieen_session: ownerToken,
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
    if (row.id !== createdId) fail('id lido pelo dono difere do POST')
    if (row.user_id !== patientId) fail(row.user_id ? 'user_id diferente do paciente' : 'user_id nulo')
    if (row.patient_name !== patientName) fail(`nome gravado: ${row.patient_name}`)
    if (row.status !== 'pending') fail(`status gravado: ${row.status}`)
    if (postedStatus && postedStatus !== row.status) fail(`status do POST: ${postedStatus}`)
    if (shownDate(row.preferred_date) !== preferredDate) fail(`data gravada: ${shownDate(row.preferred_date)}`)
    if (!String(row.preferred_time ?? '').startsWith(preferredTime)) {
      fail(`horário gravado: ${String(row.preferred_time)}`)
    }

    console.log(`status=${row.status} user_id conferido`)
    console.log('smoke-mobile-booking-as-user ok')
  } catch (error) {
    actionError = error
  } finally {
    let leftover: string | null = null
    try {
      const userIds = [ownerId, patientId].filter((id): id is string => Boolean(id))
      if (userIds.length > 0) {
        await owner.query('DELETE FROM auth.users WHERE id = ANY($1::uuid[])', [userIds])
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
             (SELECT count(*)::int FROM auth.users WHERE id = ANY($1::uuid[])) AS auth_users,
             (SELECT count(*)::int FROM public.app_users WHERE id = ANY($1::uuid[])) AS app_users,
             (SELECT count(*)::int FROM public.app_sessions WHERE user_id = ANY($1::uuid[])) AS sessions,
             (SELECT count(*)::int FROM public.user_profiles WHERE user_id = ANY($1::uuid[])) AS profiles,
             (SELECT count(*)::int FROM public.businesses WHERE user_id = ANY($1::uuid[]) OR id = $2::uuid) AS businesses,
             (SELECT count(*)::int FROM public.booking_requests
               WHERE business_id = $2::uuid OR id = $3::uuid OR user_id = ANY($1::uuid[])) AS bookings,
             (SELECT count(*)::int FROM public.business_locations WHERE business_id = $2::uuid) AS locations,
             (SELECT count(*)::int FROM public.business_services WHERE business_id = $2::uuid) AS services,
             (SELECT count(*)::int FROM public.business_professionals WHERE business_id = $2::uuid) AS professionals,
             (SELECT count(*)::int FROM public.professional_schedules ps
               WHERE ps.professional_id IN (
                 SELECT id FROM public.business_professionals WHERE business_id = $2::uuid
               )) AS schedules`,
          [userIds, businessId, bookingId],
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
