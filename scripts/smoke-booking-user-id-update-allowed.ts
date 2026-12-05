/**
 * Dono autenticado grava user_id nulo e a linha fica nula.
 * O paciente autenticado grava user_id = auth.uid() em duas linhas:
 * uma que já era a dele, e outra que estava nula. A leitura confirma.
 * Outro UPDATE com user_id de terceiro continua recusado.
 * O paciente é o profissional dessas linhas: sem isso não há policy
 * permissiva de UPDATE, e a restritiva da 383 nem é avaliada.
 * O dono do banco só semeia. Os UPDATEs passam por authenticated.
 * Apaga os usuários de ensaio no fim.
 *
 * node --experimental-transform-types --import ./scripts/register-local-ts.mjs scripts/smoke-booking-user-id-update-allowed.ts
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
    const who = await client.query<{ role: string }>('SELECT current_user AS role')
    if (who.rows[0]?.role !== 'authenticated') fail('UPDATE não rodou como authenticated')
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

async function seedBooking(
  db: pg.Client,
  businessId: string,
  professionalId: string,
  patientName: string,
  phone: string,
  userId: string | null,
) {
  const seeded = await db.query<{ id: string; user_id: string | null }>(
    `INSERT INTO public.booking_requests (
       business_id, professional_id, patient_name, patient_phone, user_id, status
     )
     VALUES ($1, $2, $3, $4, $5, 'pending')
     RETURNING id, user_id`,
    [businessId, professionalId, patientName, phone, userId],
  )
  const row = seeded.rows[0]
  if (!row?.id) fail('pedido sem id')
  return row
}

async function storedUserId(db: pg.Client, bookingId: string) {
  const after = await db.query<{ user_id: string | null }>(
    `SELECT user_id FROM public.booking_requests WHERE id = $1`,
    [bookingId],
  )
  if (!after.rows[0]) fail('pedido sumiu')
  return after.rows[0].user_id
}

async function main() {
  loadEnvLocal()
  const host = process.env.POSTGRES_HOST ?? ''
  if (!host || host.includes('supabase.co') || host.includes('supabase.com')) fail('host remoto')

  const stamp = Date.now().toString(36)
  const ownerEmail = `dono-uid-ok-${stamp}@klieen.local`
  const patientEmail = `paciente-uid-ok-${stamp}@klieen.local`
  const thirdEmail = `terceiro-uid-ok-${stamp}@klieen.local`

  const db = new pg.Client(ownerConfig())
  await db.connect()

  let ownerId: string | null = null
  let patientId: string | null = null
  let thirdId: string | null = null
  let businessId: string | null = null
  let actionError: unknown = null

  try {
    const volatility = await db.query<{ provolatile: string }>(
      `SELECT p.provolatile
         FROM pg_proc p
         JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname = 'public'
          AND p.proname = 'booking_request_user_id_update_allowed'`,
    )
    const marker = volatility.rows[0]?.provolatile
    if (marker !== 's') fail('função booking_request_user_id_update_allowed não está STABLE')

    ownerId = await insertUser(db, ownerEmail, 'Dono Ok', true)
    patientId = await insertUser(db, patientEmail, 'Paciente Ok', false)
    thirdId = await insertUser(db, thirdEmail, 'Terceiro Ok', false)
    if (ownerId === patientId || ownerId === thirdId || patientId === thirdId) {
      fail('uuids de ensaio coincidiram')
    }

    const business = await db.query<{ id: string }>(
      `INSERT INTO public.businesses (user_id, name, slug, phone, city, state, account_status)
       VALUES ($1, $2, $3, '41999990000', 'Curitiba', 'PR', 'active')
       RETURNING id`,
      [ownerId, `Clinica ${stamp}`, `uid-ok-${stamp}`],
    )
    businessId = business.rows[0]?.id ?? null
    if (!businessId) fail('negócio sem id')

    const professional = await db.query<{ id: string }>(
      `INSERT INTO public.business_professionals (
         business_id, name, linked_user_id, professional_type, is_active
       ) VALUES ($1, $2, $3, 'linked', true)
       RETURNING id`,
      [businessId, `Prof ${stamp}`, patientId],
    )
    const professionalId = professional.rows[0]?.id
    if (!professionalId) fail('profissional sem id')

    const toNull = await seedBooking(
      db, businessId, professionalId, `Nulo ${stamp}`, '5541999990201', patientId,
    )
    const fromNull = await seedBooking(
      db, businessId, professionalId, `Era nulo ${stamp}`, '5541999990202', null,
    )
    const already = await seedBooking(
      db, businessId, professionalId, `Ja era ${stamp}`, '5541999990203', patientId,
    )
    if (toNull.user_id !== patientId || fromNull.user_id != null || already.user_id !== patientId) {
      fail('semeadura do user_id não ficou como o ensaio precisa')
    }

    const cleared = await asRole(
      ownerId,
      `UPDATE public.booking_requests
          SET user_id = NULL
        WHERE id = $1
        RETURNING id, user_id`,
      [toNull.id],
    )
    const clearedRow = cleared.rows[0] as { id?: string; user_id?: string | null } | undefined
    if (!clearedRow?.id || clearedRow.user_id != null) fail('dono não gravou user_id nulo')
    if ((await storedUserId(db, toNull.id)) != null) fail('leitura depois do nulo não ficou nula')
    console.log('dono autenticado gravou user_id nulo, leitura confirma nulo')

    const claimed = await asRole(
      patientId,
      `UPDATE public.booking_requests
          SET user_id = $2
        WHERE id = $1
        RETURNING id, user_id`,
      [fromNull.id, patientId],
    )
    const claimedRow = claimed.rows[0] as { id?: string; user_id?: string | null } | undefined
    if (!claimedRow?.id || claimedRow.user_id !== patientId) {
      fail('paciente não gravou o próprio id numa linha nula')
    }
    if ((await storedUserId(db, fromNull.id)) !== patientId) {
      fail('leitura da linha que era nula não ficou com o id do paciente')
    }
    console.log('paciente autenticado gravou auth.uid() numa linha nula, leitura confirma')

    const keptSelf = await asRole(
      patientId,
      `UPDATE public.booking_requests
          SET user_id = $2
        WHERE id = $1
        RETURNING id, user_id`,
      [already.id, patientId],
    )
    const keptSelfRow = keptSelf.rows[0] as { id?: string; user_id?: string | null } | undefined
    if (!keptSelfRow?.id || keptSelfRow.user_id !== patientId) {
      fail('paciente não gravou o próprio id numa linha que já era dele')
    }
    if ((await storedUserId(db, already.id)) !== patientId) {
      fail('leitura da linha que já era do paciente não confirmou o id')
    }
    console.log('paciente autenticado gravou auth.uid() numa linha que já era dele, leitura confirma')

    let refused = false
    try {
      await asRole(
        ownerId,
        `UPDATE public.booking_requests
            SET user_id = $2
          WHERE id = $1
          RETURNING user_id`,
        [toNull.id, thirdId],
      )
    } catch (error) {
      if (!isRlsRefusal(error)) throw error
      refused = true
    }
    if (!refused) fail('update com user_id de terceiro passou')
    if ((await storedUserId(db, toNull.id)) != null) fail('recusa do terceiro não manteve o nulo')
    console.log('user_id de terceiro recusado, valor nulo permanece')

    console.log('smoke-booking-user-id-update-allowed ok')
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
          professionals: number
          bookings: number
        }>(
          `SELECT
             (SELECT count(*)::int FROM auth.users WHERE id = ANY($1::uuid[])) AS auth_users,
             (SELECT count(*)::int FROM public.app_users WHERE id = ANY($1::uuid[])) AS app_users,
             (SELECT count(*)::int FROM public.user_profiles WHERE user_id = ANY($1::uuid[])) AS profiles,
             (SELECT count(*)::int FROM public.businesses WHERE user_id = ANY($1::uuid[]) OR id = $2::uuid) AS businesses,
             (SELECT count(*)::int FROM public.business_professionals WHERE business_id = $2::uuid OR linked_user_id = ANY($1::uuid[])) AS professionals,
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
