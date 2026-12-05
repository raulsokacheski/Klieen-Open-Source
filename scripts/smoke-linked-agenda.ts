/**
 * Agenda do profissional vinculado no consultório do dono.
 * Com o cookie active_business_id, getBookingRequestsInDateRange (o mesmo da página
 * /p/dashboard/agenda) devolve o agendamento scheduled de hoje desse profissional.
 * O insert usa o papel do dono, pelo cliente que a lista já lê. Não envia e-mail.
 * Apaga os dois usuários de ensaio no fim.
 *
 * node --experimental-transform-types --import ./scripts/register-local-ts.mjs scripts/smoke-linked-agenda.ts
 */
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import pg from 'pg'
import { cookies } from 'next/headers'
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

async function agendaHttp(token: string, businessId: string, patientName: string) {
  const base = 'http://127.0.0.1:3000'
  try {
    await fetch(`${base}/api/app-version`, { signal: AbortSignal.timeout(8000) })
  } catch {
    console.log('agenda http pulado')
    return
  }

  const response = await fetch(`${base}/p/dashboard/agenda`, {
    redirect: 'manual',
    signal: AbortSignal.timeout(90000),
    headers: { cookie: `klieen_session=${token}; active_business_id=${businessId}` },
  })
  const location = response.headers.get('location') ?? ''
  if (response.status >= 300 && response.status < 400) {
    fail(`agenda http ${response.status}${location.includes('/login') ? ' login' : ''} ${location}`)
  }
  const text = response.status === 200 ? await response.text() : ''
  const seen = text.includes(patientName)
  console.log(`agenda http ${response.status}${seen ? ' visto' : ' ausente'}`)
  if (response.status !== 200 || !seen) {
    const hint = text.includes('Application error') ? ' application error' : ''
    fail(`agenda http não mostrou o paciente (${response.status}${hint})`)
  }
}

async function main() {
  loadEnvLocal()
  const host = process.env.POSTGRES_HOST ?? ''
  if (!host || host.includes('supabase.co') || host.includes('supabase.com')) fail('host remoto')

  const stamp = Date.now().toString(36)
  const ownerEmail = `dono-agenda-${stamp}@klieen.local`
  const guestEmail = `convidado-agenda-${stamp}@klieen.local`
  const businessName = `Clinica ${stamp}`
  const professionalName = `Dra ${stamp}`
  const patientName = `Paciente ${stamp}`
  const phoneTail = String(Date.now()).slice(-8)
  const patientPhone = `5541${phoneTail}`
  const today = todaySaoPaulo()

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
       SELECT id, $1, 'local', 'Dono Agenda', true, now() FROM created
       RETURNING id`,
      [ownerEmail],
    )
    ownerId = owner.rows[0]?.id ?? null
    if (!ownerId) fail('dono sem id')
    await db.query(
      `INSERT INTO public.user_profiles (user_id, full_name, is_business_account)
       VALUES ($1, 'Dono Agenda', true)`,
      [ownerId],
    )

    const business = await db.query<{ id: string }>(
      `INSERT INTO public.businesses (user_id, name, slug, phone, city, state, account_status)
       VALUES ($1, $2, $3, '41999990000', 'Curitiba', 'PR', 'active')
       RETURNING id`,
      [ownerId, businessName, `agenda-${stamp}`],
    )
    businessId = business.rows[0]?.id ?? null
    if (!businessId) fail('negócio sem id')

    const professional = await db.query<{ id: string }>(
      `INSERT INTO public.business_professionals (
         business_id, name, profession, practice_areas, auto_accept_requests, is_active
       ) VALUES ($1, $2, 'Optometrista', $3, false, true)
       RETURNING id`,
      [businessId, professionalName, ['optometria']],
    )
    const professionalId = professional.rows[0]?.id
    if (!professionalId) fail('profissional sem id')

    const guest = await db.query<{ id: string }>(
      `WITH created AS (
         INSERT INTO auth.users (email, encrypted_password, email_confirmed_at, last_sign_in_at, role, aud)
         VALUES ($1, 'local', now(), now(), 'authenticated', 'authenticated')
         RETURNING id
       )
       INSERT INTO public.app_users (id, email, password_hash, full_name, is_business_account, email_confirmed_at)
       SELECT id, $1, 'local', 'Convidado Agenda', false, now() FROM created
       RETURNING id`,
      [guestEmail],
    )
    guestId = guest.rows[0]?.id ?? null
    if (!guestId) fail('convidado sem id')
    if (guestId === ownerId) fail('mesmo uuid nos dois usuários')
    await db.query(
      `INSERT INTO public.user_profiles (user_id, full_name, is_business_account)
       VALUES ($1, 'Convidado Agenda', false)`,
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

      await openSession(db, ownerId, true, businessId)
      const { createClient } = await import('../src/lib/db-client/server.ts')
      const inserted = await (await createClient())
        .from('booking_requests')
        .insert({
          business_id: businessId,
          patient_name: patientName,
          patient_phone: patientPhone,
          preferred_date: today,
          preferred_time: '10:00',
          professional_id: professionalId,
          professional_name: professionalName,
          status: 'scheduled',
          booking_source: 'dashboard_scheduled',
          service_duration_min: 30,
        })
        .select('id')
        .single()
      if (inserted.error || !inserted.data?.id) {
        const extra = translatorErrors.length > 0 ? ` tradutor: ${translatorErrors.join(' | ')}` : ''
        fail(`${inserted.error?.message ?? 'insert sem id'}${extra}`)
      }

      const guestToken = await openSession(db, guestId, false, businessId)
      const { getPDashboardOperationalScope } = await import('../src/lib/dashboard/p-dashboard-operational-scope.ts')
      const { getBookingRequestsInDateRange } = await import('../src/lib/actions/booking-request.ts')
      const { agendaInitialBufferRange } = await import('../src/lib/booking/agenda-visible-range.ts')
      const operational = await getPDashboardOperationalScope()
      if (!operational || operational.scope.businessId !== businessId || !operational.scope.actingAsLinked) {
        const extra = translatorErrors.length > 0 ? ` tradutor: ${translatorErrors.join(' | ')}` : ''
        fail(`escopo da agenda sem o consultório do dono${extra}`)
      }

      const { scope, dataScope } = operational
      const requestsScope = scope.isSecretariado
        ? {
            professionalId: undefined,
            professionalIds: scope.linkedProf?.assistedProfessionals.map((item) => item.id),
            locationIds: scope.linkedProf?.agendaLocationIds,
          }
        : dataScope
      const range = agendaInitialBufferRange()
      if (today < range.dateFrom || today > range.dateTo) fail('hoje fora do buffer da agenda')

      const requests = await getBookingRequestsInDateRange({
        businessId: scope.businessId,
        professionalId: requestsScope.professionalId,
        professionalIds: requestsScope.professionalIds,
        locationIds: requestsScope.locationIds,
        dateFrom: range.dateFrom,
        dateTo: range.dateTo,
        includeConfirmationStatus: false,
      })
      if (translatorErrors.length > 0) fail(`tradutor: ${translatorErrors.join(' | ')}`)
      const listed = requests.some(
        (row) => row.patient_name === patientName && row.status === 'scheduled' && row.preferred_date === today,
      )
      console.log(`listagem ${listed ? 'visto' : 'ausente'}`)
      if (!listed) fail('nome do paciente ausente na listagem da agenda')

      await agendaHttp(guestToken, businessId, patientName)
      console.log('smoke-linked-agenda ok')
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
        }>(
          `SELECT
             (SELECT count(*)::int FROM auth.users WHERE id = ANY($1::uuid[])) AS auth_users,
             (SELECT count(*)::int FROM public.app_users WHERE id = ANY($1::uuid[])) AS app_users,
             (SELECT count(*)::int FROM public.app_sessions WHERE user_id = ANY($1::uuid[])) AS sessions,
             (SELECT count(*)::int FROM public.user_profiles WHERE user_id = ANY($1::uuid[])) AS profiles,
             (SELECT count(*)::int FROM public.businesses WHERE user_id = ANY($1::uuid[]) OR id = $2::uuid) AS businesses,
             (SELECT count(*)::int FROM public.business_professionals WHERE business_id = $2::uuid) AS professionals,
             (SELECT count(*)::int FROM public.professional_invites WHERE business_id = $2::uuid) AS invites,
             (SELECT count(*)::int FROM public.booking_requests WHERE business_id = $2::uuid OR patient_name = $3) AS bookings`,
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
