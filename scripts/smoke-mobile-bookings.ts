/**
 * GET /api/v1/me/bookings com o token HMAC da sessão local (não o JWT do Supabase).
 * O dono tem negócio, profissional e uma consulta scheduled de hoje em America/Sao_Paulo.
 * A rota lista booking_requests do user_id da sessão. Não envia e-mail.
 * Apaga o usuário de ensaio no fim.
 *
 * node --experimental-transform-types --import ./scripts/register-local-ts.mjs scripts/smoke-mobile-bookings.ts
 */
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import pg from 'pg'
import { signSessionToken } from '../src/lib/auth/session-token.ts'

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

async function main() {
  loadEnvLocal()
  const host = process.env.POSTGRES_HOST ?? ''
  if (!host || host.includes('supabase.co') || host.includes('supabase.com')) fail('host remoto')

  const base = process.env.SMOKE_BASE_URL ?? 'http://127.0.0.1:3000'
  const stamp = Date.now().toString(36)
  const email = `app-agenda-${stamp}@klieen.local`
  const patientName = `Paciente ${stamp}`
  const today = todaySaoPaulo()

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

  try {
    const created = await owner.query<{ id: string }>(
      `WITH created AS (
         INSERT INTO auth.users (email, encrypted_password, email_confirmed_at, role, aud)
         VALUES ($1, 'local', now(), 'authenticated', 'authenticated')
         RETURNING id
       )
       INSERT INTO public.app_users (id, email, password_hash, full_name, is_business_account, email_confirmed_at)
       SELECT id, $1, 'local', 'App Agenda', true, now() FROM created
       RETURNING id`,
      [email],
    )
    userId = created.rows[0]?.id ?? null
    if (!userId) fail('cadastro falhou')
    await owner.query(
      `INSERT INTO public.user_profiles (user_id, full_name, is_business_account)
       VALUES ($1, 'App Agenda', true)`,
      [userId],
    )

    const business = await owner.query<{ id: string }>(
      `INSERT INTO public.businesses (user_id, name, slug, phone, city, state)
       VALUES ($1, $2, $3, '5541999990011', 'Curitiba', 'PR')
       RETURNING id`,
      [userId, `Clinica ${stamp}`, `app-agenda-${stamp}`],
    )
    businessId = business.rows[0]?.id ?? null
    if (!businessId) fail('negócio sem id')

    const professional = await owner.query<{ id: string }>(
      `INSERT INTO public.business_professionals (business_id, name, profession, practice_areas)
       VALUES ($1, $2, 'Optometrista', $3)
       RETURNING id`,
      [businessId, `Dra ${stamp}`, ['optometria']],
    )
    const professionalId = professional.rows[0]?.id
    if (!professionalId) fail('profissional sem id')

    const booking = await owner.query<{ id: string }>(
      `INSERT INTO public.booking_requests (
         business_id, user_id, patient_name, patient_phone, preferred_date, preferred_time,
         professional_id, professional_name, status
       ) VALUES ($1, $2, $3, '5541999990011', $4::date, '10:00', $5, $6, 'scheduled')
       RETURNING id`,
      [businessId, userId, patientName, today, professionalId, `Dra ${stamp}`],
    )
    bookingId = booking.rows[0]?.id ?? null
    if (!bookingId) fail('consulta sem id')

    const sid = crypto.randomUUID()
    const exp = Math.floor(Date.now() / 1000) + 60 * 30
    const token = await signSessionToken({ sub: userId, sid, exp, biz: true })
    if (!token) fail('SESSION_SECRET ausente')
    await owner.query(
      `INSERT INTO public.app_sessions (id, user_id, token_hash, expires_at)
       VALUES ($1, $2, $3, to_timestamp($4))`,
      [sid, userId, createHash('sha256').update(token).digest('hex'), exp],
    )

    const response = await fetch(`${base}/api/v1/me/bookings`, {
      headers: { authorization: `Bearer ${token}` },
    })
    const body = response.status === 200 ? await response.json() : await response.text()
    const rows = Array.isArray(body) ? body : []
    const hit = rows.find(
      (row) =>
        row &&
        typeof row === 'object' &&
        (row.patient_name === patientName || row.id === bookingId),
    )
    const seen = hit ? (hit.patient_name === patientName ? 'paciente' : 'id') : 'ausente'
    console.log(`GET /api/v1/me/bookings ${response.status} ${seen}`)
    if (response.status !== 200 || !hit) {
      const detail = typeof body === 'string' ? body.slice(0, 180) : JSON.stringify(rows.length)
      fail(`listagem ${response.status} ${detail}`)
    }

    console.log('smoke-mobile-bookings ok')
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
          professionals: number
        }>(
          `SELECT
             (SELECT count(*)::int FROM auth.users WHERE id = $1) AS auth_users,
             (SELECT count(*)::int FROM public.app_users WHERE id = $1) AS app_users,
             (SELECT count(*)::int FROM public.app_sessions WHERE user_id = $1) AS sessions,
             (SELECT count(*)::int FROM public.user_profiles WHERE user_id = $1) AS profiles,
             (SELECT count(*)::int FROM public.businesses WHERE user_id = $1 OR id = $2::uuid) AS businesses,
             (SELECT count(*)::int FROM public.booking_requests WHERE id = $3::uuid OR user_id = $1 OR business_id = $2::uuid) AS bookings,
             (SELECT count(*)::int FROM public.business_professionals WHERE business_id = $2::uuid) AS professionals`,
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
    }
    if (leftover) throw new Error(leftover)
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : 'falha')
  process.exit(1)
})
