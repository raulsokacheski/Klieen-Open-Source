/**
 * Authenticated (o dono do consultório) tenta INSERT em booking_requests
 * com user_id de outro usuário. A policy recusa e a linha não nasce.
 * O mesmo dono ainda grava horário interno com user_id nulo e com o próprio id.
 * Anon com user_id alheio também é recusado.
 * Apaga os usuários de ensaio no fim.
 *
 * node --experimental-transform-types --import ./scripts/register-local-ts.mjs scripts/smoke-booking-user-id-policy.ts
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import pg from 'pg'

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

function ownerConfig() {
  return {
    host: process.env.POSTGRES_HOST ?? '',
    port: Number(process.env.POSTGRES_PORT ?? 5432),
    database: process.env.POSTGRES_DB ?? 'klieen',
    user: process.env.POSTGRES_USER_OWNER ?? 'klieen_owner',
    password: process.env.SERVICE_PASSWORD_64_OWNER || process.env.SERVICE_PASSWORD_OWNER,
  }
}

function appConfig() {
  return {
    host: process.env.POSTGRES_HOST ?? '',
    port: Number(process.env.POSTGRES_PORT ?? 5432),
    database: process.env.POSTGRES_DB ?? 'klieen',
    user: process.env.POSTGRES_USER_APP ?? 'klieen_app',
    password: process.env.SERVICE_PASSWORD_64_APP || process.env.SERVICE_PASSWORD_APP,
  }
}

/** Mesmo papel do cliente do painel: authenticated com auth.uid(), ou anon. */
async function asRole(userId: string | null, text: string, params: unknown[] = []) {
  const client = new pg.Client(appConfig())
  await client.connect()
  try {
    await client.query('BEGIN')
    await client.query(`SELECT set_config('app.user_id', $1, true)`, [userId ?? ''])
    await client.query(`SELECT set_config('app.user_email', $1, true)`, [''])
    await client.query(`SELECT set_config('app.role', $1, true)`, [userId ? 'authenticated' : 'anon'])
    await client.query(`SET LOCAL ROLE ${userId ? 'authenticated' : 'anon'}`)
    const result = await client.query(text, params)
    await client.query('COMMIT')
    return result
  } catch (error) {
    await client.query('ROLLBACK')
    throw error
  } finally {
    await client.end()
  }
}

function isRlsRefusal(error: unknown): boolean {
  const message = error instanceof Error ? error.message : ''
  return /row-level security/i.test(message)
}

async function insertUser(db: pg.Client, email: string, fullName: string, isBusiness: boolean) {
  const created = await db.query<{ id: string }>(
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
  await db.query(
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

  const stamp = Date.now().toString(36)
  const ownerEmail = `dono-uid-${stamp}@klieen.local`
  const otherEmail = `outro-uid-${stamp}@klieen.local`
  const forbiddenName = `Alheio ${stamp}`
  const internalName = `Interno ${stamp}`
  const selfName = `Proprio ${stamp}`
  const anonName = `Anon Alheio ${stamp}`

  const db = new pg.Client(ownerConfig())
  await db.connect()

  let ownerId: string | null = null
  let otherId: string | null = null
  let businessId: string | null = null
  let actionError: unknown = null

  try {
    ownerId = await insertUser(db, ownerEmail, 'Dono Uid', true)
    otherId = await insertUser(db, otherEmail, 'Outro Uid', false)
    if (ownerId === otherId) fail('mesmo uuid nos dois usuários')

    const business = await db.query<{ id: string }>(
      `INSERT INTO public.businesses (user_id, name, slug, phone, city, state, account_status)
       VALUES ($1, $2, $3, '41999990000', 'Curitiba', 'PR', 'active')
       RETURNING id`,
      [ownerId, `Clinica ${stamp}`, `uid-policy-${stamp}`],
    )
    businessId = business.rows[0]?.id ?? null
    if (!businessId) fail('negócio sem id')

    let refused = false
    try {
      await asRole(
        ownerId,
        `INSERT INTO public.booking_requests (business_id, patient_name, patient_phone, user_id, status)
         VALUES ($1, $2, '5541999990101', $3, 'pending')`,
        [businessId, forbiddenName, otherId],
      )
    } catch (error) {
      if (!isRlsRefusal(error)) throw error
      refused = true
    }
    if (!refused) fail('insert autenticado com user_id alheio passou')

    const forged = await db.query<{ n: number }>(
      `SELECT count(*)::int AS n
         FROM public.booking_requests
        WHERE business_id = $1 AND (patient_name = $2 OR user_id = $3)`,
      [businessId, forbiddenName, otherId],
    )
    if ((forged.rows[0]?.n ?? 1) !== 0) fail('linha com user_id alheio foi criada')
    console.log('recusou user_id alheio')

    const internal = await asRole(
      ownerId,
      `INSERT INTO public.booking_requests (business_id, patient_name, patient_phone, user_id, status)
       VALUES ($1, $2, '5541999990102', NULL, 'scheduled')
       RETURNING id, user_id`,
      [businessId, internalName],
    )
    const internalRow = internal.rows[0] as { id?: string; user_id?: string | null } | undefined
    if (!internalRow?.id || internalRow.user_id != null) fail('horário interno com user_id nulo não gravou')
    console.log('horario interno user_id nulo ok')

    const own = await asRole(
      ownerId,
      `INSERT INTO public.booking_requests (business_id, patient_name, patient_phone, user_id, status)
       VALUES ($1, $2, '5541999990103', $3, 'pending')
       RETURNING id, user_id`,
      [businessId, selfName, ownerId],
    )
    const ownRow = own.rows[0] as { id?: string; user_id?: string | null } | undefined
    if (!ownRow?.id || ownRow.user_id !== ownerId) fail('insert com o próprio user_id não gravou')
    console.log('user_id proprio ok')

    let anonRefused = false
    try {
      await asRole(
        null,
        `INSERT INTO public.booking_requests (business_id, patient_name, patient_phone, user_id, status)
         VALUES ($1, $2, '5541999990104', $3, 'pending')`,
        [businessId, anonName, otherId],
      )
    } catch (error) {
      if (!isRlsRefusal(error)) throw error
      anonRefused = true
    }
    if (!anonRefused) fail('insert anon com user_id alheio passou')

    const still = await db.query<{ n: number }>(
      `SELECT count(*)::int AS n
         FROM public.booking_requests
        WHERE business_id = $1 AND (user_id = $2 OR patient_name = ANY($3::text[]))`,
      [businessId, otherId, [forbiddenName, anonName]],
    )
    if ((still.rows[0]?.n ?? 1) !== 0) fail('linha alheia foi criada')
    console.log('anon com user_id alheio recusado')

    console.log('smoke-booking-user-id-policy ok')
  } catch (error) {
    actionError = error
  } finally {
    let leftover: string | null = null
    try {
      const ids = [ownerId, otherId].filter((id): id is string => Boolean(id))
      if (ids.length > 0) {
        await db.query('DELETE FROM auth.users WHERE id = ANY($1::uuid[])', [ids])
        const left = await db.query<{
          auth_users: number
          app_users: number
          profiles: number
          businesses: number
          bookings: number
        }>(
          `SELECT
             (SELECT count(*)::int FROM auth.users WHERE id = ANY($1::uuid[])) AS auth_users,
             (SELECT count(*)::int FROM public.app_users WHERE id = ANY($1::uuid[])) AS app_users,
             (SELECT count(*)::int FROM public.user_profiles WHERE user_id = ANY($1::uuid[])) AS profiles,
             (SELECT count(*)::int FROM public.businesses WHERE user_id = ANY($1::uuid[]) OR id = $2::uuid) AS businesses,
             (SELECT count(*)::int FROM public.booking_requests WHERE business_id = $2::uuid OR user_id = ANY($1::uuid[])) AS bookings`,
          [ids, businessId],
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
