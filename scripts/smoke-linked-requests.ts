/**
 * Solicitações do profissional vinculado no consultório do dono.
 * Com o cookie active_business_id, GET /p/dashboard/requests devolve 200 e o HTML
 * traz o nome do paciente do pedido pending de hoje (America/Sao_Paulo).
 * O pedido entra pela action submitBookingRequest, sem sessão. Não envia e-mail.
 * Apaga os dois usuários de ensaio no fim.
 *
 * node --experimental-transform-types --import ./scripts/register-local-ts.mjs scripts/smoke-linked-requests.ts
 */
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import pg from 'pg'
import { cookies } from 'next/headers'
import { signSessionToken } from '../src/lib/auth/session-token.ts'
import { weekdayFromIsoDate } from '../src/lib/booking/local-open-slots.ts'
import { minSlotStartMinsForDate } from '../src/lib/booking/slot-generation.ts'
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

function futureSlotToday(today: string): string {
  const start = minSlotStartMinsForDate(today, 30)
  if (start >= 24 * 60) fail('não há horário futuro hoje em America/Sao_Paulo')
  const hour = String(Math.floor(start / 60)).padStart(2, '0')
  const minute = String(start % 60).padStart(2, '0')
  return `${hour}:${minute}`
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
  return token
}

async function requestsHttp(token: string, businessId: string, patientName: string) {
  const base = 'http://127.0.0.1:3000'
  try {
    await fetch(`${base}/api/app-version`, { signal: AbortSignal.timeout(8000) })
  } catch {
    console.log('requests http pulado')
    return
  }

  const response = await fetch(`${base}/p/dashboard/requests`, {
    redirect: 'manual',
    signal: AbortSignal.timeout(120000),
    headers: { cookie: `klieen_session=${token}; active_business_id=${businessId}` },
  })
  const location = response.headers.get('location') ?? ''
  if (response.status >= 300 && response.status < 400) {
    const where = location.includes('configuracao-inicial')
      ? ' configuracao-inicial'
      : location.includes('/login')
        ? ' login'
        : ''
    fail(`requests http ${response.status}${where} ${location}`)
  }
  const text = response.status === 200 ? await response.text() : ''
  const seen = text.includes(patientName)
  console.log(`requests http ${response.status}${seen ? ` visto ${patientName}` : ' ausente'}`)
  if (response.status !== 200 || !seen) {
    const hint = text.includes('Application error') ? ' application error' : ''
    const setup = text.includes('configuracao-inicial') ? ' configuracao-inicial' : ''
    const login = text.includes('/login') ? ' login' : ''
    const empty = text.includes('Nenhuma solicitação') ? ' nenhuma solicitação' : ''
    fail(`requests http não mostrou o paciente (${response.status}${hint}${setup}${login}${empty})`)
  }
}

async function main() {
  loadEnvLocal()
  const host = process.env.POSTGRES_HOST ?? ''
  if (!host || host.includes('supabase.co') || host.includes('supabase.com')) fail('host remoto')

  const stamp = Date.now().toString(36)
  const ownerEmail = `dono-solicitacoes-${stamp}@klieen.local`
  const guestEmail = `convidado-solicitacoes-${stamp}@klieen.local`
  const businessName = `Clinica ${stamp}`
  const professionalName = `Dra ${stamp}`
  const typedName = `Paciente Pedido ${stamp}`
  const patientName = normalizePatientDisplayName(typedName)
  const phoneTail = String(Date.now()).slice(-8)
  const typedPhone = `(41) 9${phoneTail.slice(0, 4)}-${phoneTail.slice(4)}`
  const patientPhone = normalizeBrazilPhoneDigits(typedPhone)
  if (patientPhone.length < 12) fail('telefone de ensaio curto demais')
  const today = todaySaoPaulo()
  const weekday = weekdayFromIsoDate(today)
  if (weekday == null) fail('hoje inválido')
  const preferredTime = futureSlotToday(today)
  const serviceName = `Consulta ${stamp}`
  const locationName = `Unidade ${stamp}`

  const db = new pg.Client({
    host,
    port: Number(process.env.POSTGRES_PORT ?? 5432),
    database: process.env.POSTGRES_DB ?? 'klieen',
    user: process.env.POSTGRES_USER_OWNER ?? 'klieen_owner',
    password: process.env.SERVICE_PASSWORD_64_OWNER || process.env.SERVICE_PASSWORD_OWNER,
  })
  await db.connect()

  let ownerId: string | null = null
  let guestId: string | null = null
  let businessId: string | null = null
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
       SELECT id, $1, 'local', 'Dono Solicitacoes', true, now() FROM created
       RETURNING id`,
      [ownerEmail],
    )
    ownerId = owner.rows[0]?.id ?? null
    if (!ownerId) fail('dono sem id')
    await db.query(
      `INSERT INTO public.user_profiles (user_id, full_name, is_business_account)
       VALUES ($1, 'Dono Solicitacoes', true)`,
      [ownerId],
    )

    const business = await db.query<{ id: string }>(
      `INSERT INTO public.businesses (user_id, name, slug, phone, city, state, account_status)
       VALUES ($1, $2, $3, '41999990000', 'Curitiba', 'PR', 'active')
       RETURNING id`,
      [ownerId, businessName, `solicitacoes-${stamp}`],
    )
    businessId = business.rows[0]?.id ?? null
    if (!businessId) fail('negócio sem id')

    const location = await db.query<{ id: string }>(
      `INSERT INTO public.business_locations (
         business_id, name, phone, address_street, address_number, address_city, address_state,
         latitude, longitude, is_main, is_active, setup_completed_at
       ) VALUES ($1, $2, '41999990000', 'Rua A', '10', 'Curitiba', 'PR', -25.4, -49.2, true, true, now())
       RETURNING id`,
      [businessId, locationName],
    )
    const locationId = location.rows[0]?.id
    if (!locationId) fail('unidade sem id')

    const service = await db.query<{ id: string }>(
      `INSERT INTO public.business_services (business_id, name, duration_min, price_cents, is_active)
       VALUES ($1, $2, 30, 15000, true)
       RETURNING id`,
      [businessId, serviceName],
    )
    const serviceId = service.rows[0]?.id
    if (!serviceId) fail('serviço sem id')

    const professional = await db.query<{ id: string }>(
      `INSERT INTO public.business_professionals (
         business_id, name, profession, practice_areas, auto_accept_requests, is_active
       ) VALUES ($1, $2, 'Optometrista', $3, false, true)
       RETURNING id`,
      [businessId, professionalName, ['optometria']],
    )
    const professionalId = professional.rows[0]?.id
    if (!professionalId) fail('profissional sem id')

    const schedule = await db.query<{ id: string }>(
      `INSERT INTO public.professional_schedules (
         professional_id, location_id, day_of_week, segment_index, start_time, end_time,
         fortnight_phase, schedule_cycle_weeks
       ) VALUES ($1, $2, $3, 0, '00:00', '23:59', -1, 1)
       RETURNING id`,
      [professionalId, locationId, weekday],
    )
    if (!schedule.rows[0]?.id) fail('horário sem id')

    const guest = await db.query<{ id: string }>(
      `WITH created AS (
         INSERT INTO auth.users (email, encrypted_password, email_confirmed_at, last_sign_in_at, role, aud)
         VALUES ($1, 'local', now(), now(), 'authenticated', 'authenticated')
         RETURNING id
       )
       INSERT INTO public.app_users (id, email, password_hash, full_name, is_business_account, email_confirmed_at)
       SELECT id, $1, 'local', 'Convidado Solicitacoes', false, now() FROM created
       RETURNING id`,
      [guestEmail],
    )
    guestId = guest.rows[0]?.id ?? null
    if (!guestId) fail('convidado sem id')
    if (guestId === ownerId) fail('mesmo uuid nos dois usuários')
    await db.query(
      `INSERT INTO public.user_profiles (user_id, full_name, is_business_account)
       VALUES ($1, 'Convidado Solicitacoes', false)`,
      [guestId],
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
      await openSession(db, ownerId, true, businessId)
      const { sendProfessionalInvite, respondToInvite } = await import('../src/lib/actions/professionals.ts')
      const { switchBusiness } = await import('../src/lib/actions/business.ts')
      const created = await sendProfessionalInvite(professionalId, guestEmail)
      if ('error' in created) fail(created.error)
      if (created.emailSent !== false) fail('a action tratou o e-mail como enviado')

      await openSession(db, guestId, false)
      const accepted = await respondToInvite(created.inviteId, true)
      if ('error' in accepted) {
        const extra = translatorErrors.length > 0 ? ` tradutor: ${translatorErrors.join(' | ')}` : ''
        fail(`${accepted.error}${extra}`)
      }

      await switchBusiness(businessId)
      const activeId = (await cookies()).get('active_business_id')?.value ?? null
      if (activeId !== businessId) {
        const extra = translatorErrors.length > 0 ? ` tradutor: ${translatorErrors.join(' | ')}` : ''
        fail(`cookie active_business_id=${activeId ?? 'vazio'}${extra}`)
      }

      const jar = globalThis as CookieJar
      jar.__klieenCookieJar = {}
      const { submitBookingRequest } = await import('../src/lib/actions/booking-request.ts')
      const form = new FormData()
      form.set('business_id', businessId)
      form.set('patient_name', typedName)
      form.set('patient_phone', typedPhone)
      form.set('preferred_date', today)
      form.set('preferred_time', preferredTime)
      form.set('service_id', serviceId)
      form.set('service_name', serviceName)
      form.set('service_duration_min', '30')
      form.set('location_id', locationId)
      form.set('location_name', locationName)
      form.set('professional_id', professionalId)
      form.set('professional_name', professionalName)

      const submitted = await submitBookingRequest(undefined, form)
      if (!submitted || 'error' in submitted) {
        const extra = translatorErrors.length > 0 ? ` tradutor: ${translatorErrors.join(' | ')}` : ''
        fail(`${submitted?.error ?? 'action sem retorno'}${extra}`)
      }
      if (submitted.autoAccepted) fail('pedido foi aceito automaticamente')
      if (submitted.name !== patientName.split(' ')[0]) fail(`nome devolvido: ${submitted.name}`)

      const guestToken = await openSession(db, guestId, false, businessId)
      const { getPDashboardOperationalScope } = await import('../src/lib/dashboard/p-dashboard-operational-scope.ts')
      const { getBookingRequestsInDateRange } = await import('../src/lib/actions/booking-request.ts')
      const { dashboardBookingDateRange } = await import('../src/lib/booking/dashboard-booking-range.ts')
      const operational = await getPDashboardOperationalScope()
      if (!operational || operational.scope.businessId !== businessId || !operational.scope.actingAsLinked) {
        const extra = translatorErrors.length > 0 ? ` tradutor: ${translatorErrors.join(' | ')}` : ''
        fail(`escopo das solicitações sem o consultório do dono${extra}`)
      }

      const { scope, dataScope } = operational
      const range = dashboardBookingDateRange()
      if (today < range.dateFrom || today > range.dateTo) fail('hoje fora da janela de solicitações')

      const requests = await getBookingRequestsInDateRange({
        businessId: scope.businessId,
        professionalId: dataScope.professionalId,
        professionalIds: dataScope.professionalIds,
        locationIds: dataScope.locationIds,
        dateFrom: range.dateFrom,
        dateTo: range.dateTo,
        statuses: ['pending', 'contacted'],
        includeConfirmationStatus: true,
      })
      if (translatorErrors.length > 0) fail(`tradutor: ${translatorErrors.join(' | ')}`)
      const found = requests.find(
        (row) =>
          row.patient_name === patientName &&
          row.status === 'pending' &&
          shownDate(row.preferred_date) === today,
      )
      console.log(`listagem ${found ? 'visto' : 'ausente'}`)
      if (!found) {
        fail(
          `nome do paciente ausente na listagem; veio ${requests.map((row) => row.patient_name).join(', ') || 'vazia'}`,
        )
      }

      await requestsHttp(guestToken, businessId, patientName)
      console.log('smoke-linked-requests ok')
    } finally {
      console.error = originalError
    }
  } catch (error) {
    actionError = error
  } finally {
    let leftover: string | null = null
    try {
      const ids = [ownerId, guestId].filter((id): id is string => Boolean(id))
      if (ids.length > 0) {
        await db.query('DELETE FROM auth.users WHERE id = ANY($1::uuid[])', [ids])
        const left = await db.query<{
          auth_users: number
          app_users: number
          sessions: number
          profiles: number
          businesses: number
          professionals: number
          invites: number
          bookings: number
          patients: number
          aliases: number
          locations: number
          services: number
          schedules: number
        }>(
          `SELECT
             (SELECT count(*)::int FROM auth.users WHERE id = ANY($1::uuid[])) AS auth_users,
             (SELECT count(*)::int FROM public.app_users WHERE id = ANY($1::uuid[])) AS app_users,
             (SELECT count(*)::int FROM public.app_sessions WHERE user_id = ANY($1::uuid[])) AS sessions,
             (SELECT count(*)::int FROM public.user_profiles WHERE user_id = ANY($1::uuid[])) AS profiles,
             (SELECT count(*)::int FROM public.businesses WHERE user_id = ANY($1::uuid[]) OR id = $2::uuid) AS businesses,
             (SELECT count(*)::int FROM public.business_professionals WHERE business_id = $2::uuid) AS professionals,
             (SELECT count(*)::int FROM public.professional_invites WHERE business_id = $2::uuid) AS invites,
             (SELECT count(*)::int FROM public.booking_requests WHERE business_id = $2::uuid OR patient_name = $3) AS bookings,
             (SELECT count(*)::int FROM public.business_patients WHERE business_id = $2::uuid OR canonical_name = $3) AS patients,
             (SELECT count(*)::int FROM public.patient_identity_aliases WHERE business_id = $2::uuid) AS aliases,
             (SELECT count(*)::int FROM public.business_locations WHERE business_id = $2::uuid) AS locations,
             (SELECT count(*)::int FROM public.business_services WHERE business_id = $2::uuid) AS services,
             (SELECT count(*)::int FROM public.professional_schedules ps
               WHERE ps.professional_id IN (
                 SELECT id FROM public.business_professionals WHERE business_id = $2::uuid
               )) AS schedules`,
          [ids, businessId, patientName],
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
