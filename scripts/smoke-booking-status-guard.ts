/**
 * O dono marca um pedido pending como contacted e a leitura volta contacted.
 * Um usuário sem o consultório não muda esse status e recebe erro sem SQL.
 * O dono devolve esse pedido contacted para pending e a leitura volta pending.
 * O mesmo estranho não desfaz esse pending e recebe erro sem SQL.
 * O dono marca um segundo pedido pending como late e a leitura volta late.
 * Não envia e-mail, WhatsApp, Evolution nem Asaas. Apaga os usuários de ensaio no fim.
 *
 * node --experimental-transform-types --import ./scripts/register-local-ts.mjs scripts/smoke-booking-status-guard.ts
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

async function readStatus(id: string, businessId: string) {
  const { createClient } = await import('../src/lib/db-client/server.ts')
  return (await createClient())
    .from('booking_requests')
    .select('id, status')
    .eq('id', id)
    .eq('business_id', businessId)
    .maybeSingle()
}

async function insertPending(
  db: pg.Client,
  input: {
    businessId: string
    patientName: string
    phone: string
    date: string
    serviceId: string
    serviceName: string
    locationId: string
    locationName: string
    professionalId: string
    professionalName: string
  },
) {
  const inserted = await db.query<{ id: string; status: string }>(
    `INSERT INTO public.booking_requests (
       business_id, patient_name, patient_phone, preferred_date, preferred_time,
       service_id, service_name, service_duration_min, location_id, location_name,
       professional_id, professional_name, status
     ) VALUES (
       $1, $2, $3, $4::date, '09:00',
       $5, $6, 30, $7, $8, $9, $10, 'pending'
     )
     RETURNING id, status`,
    [
      input.businessId,
      input.patientName,
      input.phone,
      input.date,
      input.serviceId,
      input.serviceName,
      input.locationId,
      input.locationName,
      input.professionalId,
      input.professionalName,
    ],
  )
  const row = inserted.rows[0]
  if (!row?.id) fail('pedido sem id')
  return row
}

async function main() {
  loadEnvLocal()
  const host = process.env.POSTGRES_HOST ?? ''
  if (!host || host.includes('supabase.co') || host.includes('supabase.com')) fail('host remoto')

  const stamp = Date.now().toString(36)
  const ownerEmail = `dono-status-${stamp}@klieen.local`
  const outsiderEmail = `estranho-status-${stamp}@klieen.local`
  const today = todaySaoPaulo()
  const serviceName = `Consulta ${stamp}`
  const locationName = `Unidade ${stamp}`
  const professionalName = `Dra ${stamp}`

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
  let contactedId: string | null = null
  let lateId: string | null = null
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
       SELECT id, $1, 'local', 'Dono Status', true, now() FROM created
       RETURNING id`,
      [ownerEmail],
    )
    ownerId = owner.rows[0]?.id ?? null
    if (!ownerId) fail('dono sem id')
    await db.query(
      `INSERT INTO public.user_profiles (user_id, full_name, is_business_account)
       VALUES ($1, 'Dono Status', true)`,
      [ownerId],
    )

    const business = await db.query<{ id: string }>(
      `INSERT INTO public.businesses (user_id, name, slug, phone, city, state, account_status)
       VALUES ($1, $2, $3, '41999990000', 'Curitiba', 'PR', 'active')
       RETURNING id`,
      [ownerId, `Clinica ${stamp}`, `status-${stamp}`],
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

    const shared = {
      businessId,
      date: today,
      serviceId,
      serviceName,
      locationId,
      locationName,
      professionalId,
      professionalName,
    }
    const contactedBooking = await insertPending(db, {
      ...shared,
      patientName: `Paciente Contato ${stamp}`,
      phone: '5541999990010',
    })
    contactedId = contactedBooking.id
    console.log(`status antes ${contactedBooking.status}`)
    if (contactedBooking.status !== 'pending') fail(`status inicial: ${contactedBooking.status || 'vazio'}`)

    const lateBooking = await insertPending(db, {
      ...shared,
      patientName: `Paciente Atraso ${stamp}`,
      phone: '5541999990011',
    })
    lateId = lateBooking.id
    console.log(`status late antes ${lateBooking.status}`)
    if (lateBooking.status !== 'pending') fail(`status late inicial: ${lateBooking.status || 'vazio'}`)

    const outsider = await db.query<{ id: string }>(
      `WITH created AS (
         INSERT INTO auth.users (email, encrypted_password, email_confirmed_at, last_sign_in_at, role, aud)
         VALUES ($1, 'local', now(), now(), 'authenticated', 'authenticated')
         RETURNING id
       )
       INSERT INTO public.app_users (id, email, password_hash, full_name, is_business_account, email_confirmed_at)
       SELECT id, $1, 'local', 'Estranho Status', false, now() FROM created
       RETURNING id`,
      [outsiderEmail],
    )
    outsiderId = outsider.rows[0]?.id ?? null
    if (!outsiderId) fail('estranho sem id')
    if (outsiderId === ownerId) fail('mesmo uuid nos dois usuários')
    await db.query(
      `INSERT INTO public.user_profiles (user_id, full_name, is_business_account)
       VALUES ($1, 'Estranho Status', false)`,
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
      await openSession(db, ownerId, true, businessId)
      const { updateBookingRequestStatus } = await import('../src/lib/actions/booking-request.ts')
      const contacted = await updateBookingRequestStatus(contactedId, 'contacted')
      if (contacted.error) {
        const extra = translatorErrors.length > 0 ? ` tradutor: ${translatorErrors.join(' | ')}` : ''
        fail(`${contacted.error}${extra}`)
      }

      const ownerAfterContact = await readStatus(contactedId, businessId)
      if (ownerAfterContact.error || !ownerAfterContact.data) {
        fail(ownerAfterContact.error?.message ?? 'dono não leu a linha contatada')
      }
      const statusAfter = String(ownerAfterContact.data.status ?? '')
      console.log(`status depois ${statusAfter}`)
      if (statusAfter !== 'contacted') fail(`status gravado: ${statusAfter || 'vazio'}`)

      await openSession(db, outsiderId, false, businessId)
      const denied = await updateBookingRequestStatus(contactedId, 'done')
      if (!denied.error) fail('mudança sem o consultório voltou sucesso')
      assertSafeError(denied.error)
      console.log(`erro estranho ${denied.error}`)

      const stillContacted = await db.query<{ status: string }>(
        `SELECT status FROM public.booking_requests WHERE id = $1`,
        [contactedId],
      )
      const statusAfterOutsider = stillContacted.rows[0]?.status ?? ''
      console.log(`status após estranho ${statusAfterOutsider}`)
      if (statusAfterOutsider !== 'contacted') fail(`status gravado: ${statusAfterOutsider || 'vazio'}`)

      await openSession(db, ownerId, true, businessId)
      const backToPending = await updateBookingRequestStatus(contactedId, 'pending')
      if (backToPending.error) {
        const extra = translatorErrors.length > 0 ? ` tradutor: ${translatorErrors.join(' | ')}` : ''
        fail(`${backToPending.error}${extra}`)
      }

      const ownerAfterPending = await readStatus(contactedId, businessId)
      if (ownerAfterPending.error || !ownerAfterPending.data) {
        fail(ownerAfterPending.error?.message ?? 'dono não leu a linha pendente')
      }
      const pendingAfter = String(ownerAfterPending.data.status ?? '')
      console.log(`status pending depois ${pendingAfter}`)
      if (pendingAfter !== 'pending') fail(`status pending gravado: ${pendingAfter || 'vazio'}`)

      await openSession(db, outsiderId, false, businessId)
      const deniedPending = await updateBookingRequestStatus(contactedId, 'done')
      if (!deniedPending.error) fail('mudança de pending sem o consultório voltou sucesso')
      assertSafeError(deniedPending.error)
      console.log(`erro estranho pending ${deniedPending.error}`)

      const stillPending = await db.query<{ status: string }>(
        `SELECT status FROM public.booking_requests WHERE id = $1`,
        [contactedId],
      )
      const statusAfterPendingOutsider = stillPending.rows[0]?.status ?? ''
      console.log(`status após estranho pending ${statusAfterPendingOutsider}`)
      if (statusAfterPendingOutsider !== 'pending') {
        fail(`status pending gravado: ${statusAfterPendingOutsider || 'vazio'}`)
      }

      await openSession(db, ownerId, true, businessId)
      const late = await updateBookingRequestStatus(lateId, 'late')
      if (late.error) {
        const extra = translatorErrors.length > 0 ? ` tradutor: ${translatorErrors.join(' | ')}` : ''
        fail(`${late.error}${extra}`)
      }

      const ownerAfterLate = await readStatus(lateId, businessId)
      if (ownerAfterLate.error || !ownerAfterLate.data) {
        fail(ownerAfterLate.error?.message ?? 'dono não leu a linha atrasada')
      }
      const lateAfter = String(ownerAfterLate.data.status ?? '')
      console.log(`status late depois ${lateAfter}`)
      if (lateAfter !== 'late') fail(`status late gravado: ${lateAfter || 'vazio'}`)
      if (translatorErrors.length > 0) fail(`tradutor: ${translatorErrors.join(' | ')}`)

      console.log('smoke-booking-status-guard ok')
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
             (SELECT count(*)::int FROM public.business_services WHERE business_id = $2::uuid) AS services`,
          [ids, businessId, [contactedId, lateId].filter((id): id is string => Boolean(id))],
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
