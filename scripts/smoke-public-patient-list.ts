/**
 * Pedido público pela action, vínculo do painel e lista de pacientes do dono.
 * Apaga o usuário de ensaio no fim.
 *
 * node --experimental-transform-types --import ./scripts/register-local-ts.mjs scripts/smoke-public-patient-list.ts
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

async function main() {
  loadEnvLocal()
  const host = process.env.POSTGRES_HOST ?? ''
  if (!host || host.includes('supabase.co') || host.includes('supabase.com')) fail('host remoto')

  const stamp = Date.now().toString(36)
  const phoneTail = String(Date.now()).slice(-8)
  const email = `publist-${stamp}@klieen.local`
  const typedName = `Lia Lista ${stamp}`
  const patientName = normalizePatientDisplayName(typedName)
  const typedPhone = `(41) 9${phoneTail.slice(0, 4)}-${phoneTail.slice(4)}`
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
       SELECT id, $1, 'local', 'Dono Lista', true, now() FROM created
       RETURNING id`,
      [email],
    )
    userId = created.rows[0]?.id ?? null
    if (!userId) fail('cadastro falhou')
    await owner.query(
      `INSERT INTO public.user_profiles (user_id, full_name, is_business_account)
       VALUES ($1, 'Dono Lista', true)`,
      [userId],
    )

    const business = await owner.query<{ id: string }>(
      `INSERT INTO public.businesses (user_id, name, slug, phone, city, state, account_status)
       VALUES ($1, $2, $3, $4, 'Curitiba', 'PR', 'active')
       RETURNING id`,
      [userId, `Clinica ${stamp}`, `publist-${stamp}`, patientPhone],
    )
    businessId = business.rows[0]?.id ?? null
    if (!businessId) fail('negócio sem id')

    const location = await owner.query<{ id: string }>(
      `INSERT INTO public.business_locations (
         business_id, name, phone, address_street, address_number, address_city, address_state,
         latitude, longitude, is_main, is_active, setup_completed_at
       ) VALUES ($1, $2, $3, 'Rua A', '10', 'Curitiba', 'PR', -25.4, -49.2, true, true, now())
       RETURNING id`,
      [businessId, locationName, patientPhone],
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
      const { submitBookingRequest, getBookingRequestById, ensureBookingBusinessPatientLinked } =
        await import('../src/lib/actions/booking-request.ts')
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
      const { data: saved, error: savedError } = await supabase
        .from('booking_requests')
        .select('id, patient_name, patient_phone, business_patient_id')
        .eq('business_id', businessId)
        .eq('patient_name', patientName)
        .maybeSingle()
      if (savedError) fail(savedError.message)
      if (!saved?.id) fail('dono não leu o pedido')
      bookingId = saved.id as string

      const opened = await getBookingRequestById(bookingId)
      if (!opened) fail('painel não abriu o atendimento')
      if (opened.patient_phone === 'Dados ocultados pelo paciente') fail('telefone oculto no ensaio')

      const linked = opened.business_patient_id
        ? { businessPatientId: opened.business_patient_id }
        : await ensureBookingBusinessPatientLinked(opened.id)
      if ('error' in linked) fail(`vínculo do painel não criou o paciente: ${linked.error}`)

      const { getPDashboardOperationalScope } = await import(
        '../src/lib/dashboard/p-dashboard-operational-scope.ts'
      )
      const { getBusinessPatientsForList } = await import('../src/lib/patients/business-patient-list.ts')
      const operational = await getPDashboardOperationalScope()
      if (!operational || operational.scope.businessId !== businessId) fail('painel sem escopo do dono')
      const navScope = operational.dataScope
      const listed = await getBusinessPatientsForList(
        operational.scope.businessId,
        navScope.professionalId ?? navScope.professionalIds,
      )
      const found = listed.find((row) => row.canonical_name === patientName)
      if (!found) fail(`lista sem o paciente; veio ${listed.map((row) => row.canonical_name).join(', ') || 'vazia'}`)

      if (translatorErrors.length > 0) fail(`tradutor: ${translatorErrors.join(' | ')}`)

      console.log(`paciente=${found.canonical_name}`)
      console.log('smoke-public-patient-list ok')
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
          patients: number
          aliases: number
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
               )) AS schedules,
             (SELECT count(*)::int FROM public.business_patients WHERE business_id = $2::uuid) AS patients,
             (SELECT count(*)::int FROM public.patient_identity_aliases WHERE business_id = $2::uuid) AS aliases`,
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
