/**
 * Dono autenticado atualiza um booking cujo user_id já é o do paciente.
 * Mudar só status e notes mantém a linha e o user_id do paciente.
 * Outro UPDATE com user_id de um terceiro uuid é recusado e o valor antigo fica.
 * A linha de ensaio nasce pelo papel do dono do banco (RLS não vale aí): o INSERT
 * autenticado com user_id do paciente já é recusado pela policy de INSERT.
 * Apaga os usuários de ensaio no fim.
 *
 * node --experimental-transform-types --import ./scripts/register-local-ts.mjs scripts/smoke-booking-user-id-update-policy.ts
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

/** Mesmo papel do cliente do painel: authenticated com auth.uid(). */
async function asRole(userId: string, text: string, params: unknown[] = []) {
  const client = new pg.Client(appConfig())
  await client.connect()
  try {
    await client.query('BEGIN')
    await client.query(`SELECT set_config('app.user_id', $1, true)`, [userId])
    await client.query(`SELECT set_config('app.user_email', $1, true)`, [''])
    await client.query(`SELECT set_config('app.role', $1, true)`, ['authenticated'])
    await client.query('SET LOCAL ROLE authenticated')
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
  const ownerEmail = `dono-uid-upd-${stamp}@klieen.local`
  const patientEmail = `paciente-uid-upd-${stamp}@klieen.local`
  const thirdEmail = `terceiro-uid-upd-${stamp}@klieen.local`
  const patientName = `Paciente Upd ${stamp}`
  const note = `Nota ${stamp}`

  const db = new pg.Client(ownerConfig())
  await db.connect()

  let ownerId: string | null = null
  let patientId: string | null = null
  let thirdId: string | null = null
  let businessId: string | null = null
  let actionError: unknown = null

  try {
    ownerId = await insertUser(db, ownerEmail, 'Dono Upd', true)
    patientId = await insertUser(db, patientEmail, 'Paciente Upd', false)
    thirdId = await insertUser(db, thirdEmail, 'Terceiro Upd', false)
    if (ownerId === patientId || ownerId === thirdId || patientId === thirdId) {
      fail('uuids de ensaio coincidiram')
    }

    const business = await db.query<{ id: string }>(
      `INSERT INTO public.businesses (user_id, name, slug, phone, city, state, account_status)
       VALUES ($1, $2, $3, '41999990000', 'Curitiba', 'PR', 'active')
       RETURNING id`,
      [ownerId, `Clinica ${stamp}`, `uid-upd-${stamp}`],
    )
    businessId = business.rows[0]?.id ?? null
    if (!businessId) fail('negócio sem id')

    const seeded = await db.query<{ id: string }>(
      `INSERT INTO public.booking_requests (business_id, patient_name, patient_phone, user_id, status)
       VALUES ($1, $2, '5541999990101', $3, 'pending')
       RETURNING id`,
      [businessId, patientName, patientId],
    )
    const bookingId = seeded.rows[0]?.id ?? null
    if (!bookingId) fail('pedido sem id')

    const kept = await asRole(
      ownerId,
      `UPDATE public.booking_requests
          SET status = 'contacted', notes = $2
        WHERE id = $1
        RETURNING id, status, notes, user_id`,
      [bookingId, note],
    )
    const keptRow = kept.rows[0] as
      | { id?: string; status?: string; notes?: string | null; user_id?: string | null }
      | undefined
    if (
      !keptRow?.id
      || keptRow.status !== 'contacted'
      || keptRow.notes !== note
      || keptRow.user_id !== patientId
    ) {
      fail('update de status e notes não manteve o user_id do paciente')
    }
    console.log('status e notes ok, user_id do paciente permanece')

    let refused = false
    try {
      await asRole(
        ownerId,
        `UPDATE public.booking_requests
            SET user_id = $2
          WHERE id = $1
          RETURNING user_id`,
        [bookingId, thirdId],
      )
    } catch (error) {
      if (!isRlsRefusal(error)) throw error
      refused = true
    }
    if (!refused) fail('update com user_id de terceiro passou')

    const after = await db.query<{ status: string; notes: string | null; user_id: string | null }>(
      `SELECT status, notes, user_id
         FROM public.booking_requests
        WHERE id = $1`,
      [bookingId],
    )
    const row = after.rows[0]
    if (!row) fail('pedido sumiu depois da recusa')
    if (row.user_id !== patientId) fail('user_id antigo não permaneceu')
    if (row.user_id === thirdId) fail('user_id virou o de terceiro')
    if (row.status !== 'contacted' || row.notes !== note) fail('status ou notes mudaram na recusa')
    console.log('user_id de terceiro recusado, valor antigo permanece')

    console.log('smoke-booking-user-id-update-policy ok')
  } catch (error) {
    actionError = error
  } finally {
    let leftover: string | null = null
    try {
      const ids = [ownerId, patientId, thirdId].filter((id): id is string => Boolean(id))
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
