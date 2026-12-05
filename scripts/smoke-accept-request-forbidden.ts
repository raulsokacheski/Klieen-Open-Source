/**
 * Um usuário autenticado que não é dono nem o profissional vinculado tenta
 * aceitar um pedido pendente. A action devolve erro e o status continua pending.
 * Não envia e-mail. Apaga os dois usuários de ensaio no fim.
 *
 * node --experimental-transform-types --import ./scripts/register-local-ts.mjs scripts/smoke-accept-request-forbidden.ts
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

async function openSession(db: pg.Client, userId: string, businessId: string) {
  const sid = crypto.randomUUID()
  const exp = Math.floor(Date.now() / 1000) + 60 * 30
  const token = await signSessionToken({ sub: userId, sid, exp, biz: false })
  if (!token) fail('SESSION_SECRET ausente')
  await db.query(
    `INSERT INTO public.app_sessions (id, user_id, token_hash, expires_at)
     VALUES ($1, $2, $3, to_timestamp($4))`,
    [sid, userId, createHash('sha256').update(token).digest('hex'), exp],
  )
  const jar = globalThis as CookieJar
  jar.__klieenCookieJar = { klieen_session: token, active_business_id: businessId }
}

async function main() {
  loadEnvLocal()
  const host = process.env.POSTGRES_HOST ?? ''
  if (!host || host.includes('supabase.co') || host.includes('supabase.com')) fail('host remoto')

  const stamp = Date.now().toString(36)
  const ownerEmail = `dono-proibido-${stamp}@klieen.local`
  const outsiderEmail = `estranho-proibido-${stamp}@klieen.local`
  const patientName = `Paciente Proibido ${stamp}`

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
  let bookingId: string | null = null
  let actionError: unknown = null

  try {
    const owner = await db.query<{ id: string }>(
      `WITH created AS (
         INSERT INTO auth.users (email, encrypted_password, email_confirmed_at, last_sign_in_at, role, aud)
         VALUES ($1, 'local', now(), now(), 'authenticated', 'authenticated')
         RETURNING id
       )
       INSERT INTO public.app_users (id, email, password_hash, full_name, is_business_account, email_confirmed_at)
       SELECT id, $1, 'local', 'Dono Proibido', true, now() FROM created
       RETURNING id`,
      [ownerEmail],
    )
    ownerId = owner.rows[0]?.id ?? null
    if (!ownerId) fail('dono sem id')
    await db.query(
      `INSERT INTO public.user_profiles (user_id, full_name, is_business_account)
       VALUES ($1, 'Dono Proibido', true)`,
      [ownerId],
    )

    const business = await db.query<{ id: string }>(
      `INSERT INTO public.businesses (user_id, name, slug, phone, city, state, account_status)
       VALUES ($1, $2, $3, '41999990000', 'Curitiba', 'PR', 'active')
       RETURNING id`,
      [ownerId, `Clinica ${stamp}`, `proibido-${stamp}`],
    )
    businessId = business.rows[0]?.id ?? null
    if (!businessId) fail('negócio sem id')

    const professional = await db.query<{ id: string }>(
      `INSERT INTO public.business_professionals (business_id, name, profession, is_active)
       VALUES ($1, $2, 'Optometrista', true)
       RETURNING id`,
      [businessId, `Dra ${stamp}`],
    )
    const professionalId = professional.rows[0]?.id
    if (!professionalId) fail('profissional sem id')

    const booking = await db.query<{ id: string }>(
      `INSERT INTO public.booking_requests (
         business_id, patient_name, patient_phone, preferred_date, preferred_time,
         professional_id, professional_name, status
       )
       SELECT $1, $2, '5541999990008', (now() AT TIME ZONE 'America/Sao_Paulo')::date, '10:00',
              $3, $4, 'pending'
       RETURNING id`,
      [businessId, patientName, professionalId, `Dra ${stamp}`],
    )
    bookingId = booking.rows[0]?.id ?? null
    if (!bookingId) fail('pedido sem id')

    const outsider = await db.query<{ id: string }>(
      `WITH created AS (
         INSERT INTO auth.users (email, encrypted_password, email_confirmed_at, last_sign_in_at, role, aud)
         VALUES ($1, 'local', now(), now(), 'authenticated', 'authenticated')
         RETURNING id
       )
       INSERT INTO public.app_users (id, email, password_hash, full_name, is_business_account, email_confirmed_at)
       SELECT id, $1, 'local', 'Estranho Proibido', false, now() FROM created
       RETURNING id`,
      [outsiderEmail],
    )
    outsiderId = outsider.rows[0]?.id ?? null
    if (!outsiderId) fail('estranho sem id')
    if (outsiderId === ownerId) fail('mesmo uuid nos dois usuários')
    await db.query(
      `INSERT INTO public.user_profiles (user_id, full_name, is_business_account)
       VALUES ($1, 'Estranho Proibido', false)`,
      [outsiderId],
    )

    await openSession(db, outsiderId, businessId)
    const { updateBookingRequestStatus } = await import('../src/lib/actions/booking-request.ts')
    const updated = await updateBookingRequestStatus(bookingId, 'scheduled')
    if (!updated.error) fail('aceite sem permissão voltou sucesso')
    if (/select |insert |update |delete |syntax|relation /i.test(updated.error)) {
      fail('erro vazou SQL')
    }
    console.log(`erro ${updated.error}`)

    const after = await db.query<{ status: string }>(
      `SELECT status FROM public.booking_requests WHERE id = $1`,
      [bookingId],
    )
    const status = after.rows[0]?.status ?? ''
    console.log(`status depois ${status}`)
    if (status !== 'pending') fail(`status gravado: ${status || 'vazio'}`)

    console.log('smoke-accept-request-forbidden ok')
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
        }>(
          `SELECT
             (SELECT count(*)::int FROM auth.users WHERE id = ANY($1::uuid[])) AS auth_users,
             (SELECT count(*)::int FROM public.app_users WHERE id = ANY($1::uuid[])) AS app_users,
             (SELECT count(*)::int FROM public.app_sessions WHERE user_id = ANY($1::uuid[])) AS sessions,
             (SELECT count(*)::int FROM public.user_profiles WHERE user_id = ANY($1::uuid[])) AS profiles,
             (SELECT count(*)::int FROM public.businesses WHERE user_id = ANY($1::uuid[]) OR id = $2::uuid) AS businesses,
             (SELECT count(*)::int FROM public.booking_requests WHERE business_id = $2::uuid OR id = $3::uuid) AS bookings,
             (SELECT count(*)::int FROM public.business_professionals WHERE business_id = $2::uuid) AS professionals`,
          [ids, businessId, bookingId],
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
