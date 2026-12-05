/**
 * Pausa, retomada e encerramento da sessão no painel real, contra o Postgres local.
 * Papel authenticated. Apaga o usuário de ensaio no fim.
 *
 * node --experimental-transform-types --import ./scripts/register-local-ts.mjs scripts/smoke-session-pause-end.ts
 */
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import pg from 'pg'
import { signSessionToken } from '../src/lib/auth/session-token.ts'
import { getAdminPool, getPool } from '../src/lib/db/client.ts'

type SessionRow = {
  status: string
  session_started_at: string | Date | null
  session_paused_at: string | Date | null
  session_ended_at: string | Date | null
  session_pause_accumulated_seconds: number | string | null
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

function shown(value: string | Date | null | undefined): string {
  if (value == null || value === '') return 'null'
  if (value instanceof Date) return value.toISOString()
  return String(value)
}

function accumulated(value: number | string | null | undefined): number {
  const parsed = typeof value === 'number' ? value : Number(value ?? 0)
  return Number.isFinite(parsed) ? parsed : 0
}

function describe(label: string, row: SessionRow | null): string {
  if (!row) return `${label} ausente`
  return [
    label,
    `status=${row.status}`,
    `started=${shown(row.session_started_at)}`,
    `paused=${shown(row.session_paused_at)}`,
    `ended=${shown(row.session_ended_at)}`,
    `pause_sec=${accumulated(row.session_pause_accumulated_seconds)}`,
  ].join(' ')
}

async function readBooking(id: string): Promise<SessionRow> {
  const { createClient } = await import('../src/lib/db-client/server.ts')
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('booking_requests')
    .select(
      'status, session_started_at, session_paused_at, session_ended_at, session_pause_accumulated_seconds',
    )
    .eq('id', id)
    .maybeSingle()
  if (error) fail(error.message)
  if (!data) fail('consulta sumiu na leitura authenticated')
  return data as SessionRow
}

async function main() {
  loadEnvLocal()
  const host = process.env.POSTGRES_HOST ?? ''
  if (!host || host.includes('supabase.co') || host.includes('supabase.com')) fail('host remoto')

  const stamp = Date.now().toString(36)
  const email = `sesspause-${stamp}@klieen.local`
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
       SELECT id, $1, 'local', 'Pausa Sessao', true, now() FROM created
       RETURNING id`,
      [email],
    )
    userId = created.rows[0]?.id ?? null
    if (!userId) fail('cadastro falhou')
    await owner.query(
      `INSERT INTO public.user_profiles (user_id, full_name, is_business_account)
       VALUES ($1, 'Pausa Sessao', true)`,
      [userId],
    )

    const business = await owner.query<{ id: string }>(
      `INSERT INTO public.businesses (user_id, name, slug, phone, city, state)
       VALUES ($1, $2, $3, '5541999990003', 'Curitiba', 'PR')
       RETURNING id`,
      [userId, `Clinica ${stamp}`, `sesspause-${stamp}`],
    )
    businessId = business.rows[0]?.id ?? null
    if (!businessId) fail('negócio sem id')

    const professional = await owner.query<{ id: string }>(
      `INSERT INTO public.business_professionals (business_id, name, profession, is_active)
       VALUES ($1, $2, 'Optometrista', true)
       RETURNING id`,
      [businessId, `Dra ${stamp}`],
    )
    const professionalId = professional.rows[0]?.id
    if (!professionalId) fail('profissional sem id')

    const patient = await owner.query<{ id: string }>(
      `INSERT INTO public.business_patients (business_id, canonical_name, canonical_phone)
       VALUES ($1, $2, '5541999990003')
       RETURNING id`,
      [businessId, `Paciente ${stamp}`],
    )
    const patientId = patient.rows[0]?.id
    if (!patientId) fail('paciente sem id')

    const booking = await owner.query<{ id: string }>(
      `INSERT INTO public.booking_requests (
         business_id, patient_name, patient_phone, preferred_date, preferred_time,
         professional_id, professional_name, status, business_patient_id
       )
       SELECT $1, $2, '5541999990003', (now() AT TIME ZONE 'America/Sao_Paulo')::date, '10:00',
              $3, $4, 'scheduled', $5
       RETURNING id`,
      [businessId, `Paciente ${stamp}`, professionalId, `Dra ${stamp}`, patientId],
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
    ;(globalThis as { __klieenCookieJar?: Record<string, string> }).__klieenCookieJar = {
      klieen_session: token,
      active_business_id: businessId,
      selected_professional_id: professionalId,
    }

    const actions = await import('../src/lib/actions/booking-request.ts')
    const before = await readBooking(bookingId)
    console.log(describe('antes', before))
    if (before.status !== 'scheduled' || before.session_started_at || before.session_paused_at) {
      fail('consulta de ensaio não nasceu scheduled sem sessão')
    }

    if (!before.session_started_at) {
      const started = await actions.startSession(bookingId)
      console.log(`startSession ${started.error ?? 'ok'}`)
      if (started.error) fail(started.error)
    }

    const opened = await readBooking(bookingId)
    console.log(describe('depois do início', opened))
    if (!opened.session_started_at || opened.session_ended_at || opened.session_paused_at) {
      fail('startSession não deixou a sessão aberta')
    }
    if (opened.status !== 'scheduled') fail(`status após início: ${opened.status}`)

    const paused = await actions.pauseSession(bookingId)
    console.log(`pauseSession ${paused.error ?? 'ok'}`)
    if (paused.error) fail(paused.error)

    const held = await readBooking(bookingId)
    console.log(describe('depois da pausa', held))
    if (!held.session_paused_at) fail('session_paused_at vazio')
    if (held.session_ended_at) fail('pausa gravou session_ended_at')
    if (held.status !== opened.status) fail(`status mudou na pausa: ${held.status}`)

    await new Promise((resolve) => setTimeout(resolve, 1200))

    const resumed = await actions.resumeSession(bookingId)
    console.log(`resumeSession ${resumed.error ?? 'ok'}`)
    if (resumed.error) fail(resumed.error)

    const running = await readBooking(bookingId)
    console.log(describe('depois da retomada', running))
    if (running.session_paused_at) fail('session_paused_at não limpou')
    if (running.session_ended_at) fail('retomada encerrou a sessão')
    if (running.status !== held.status) fail(`status mudou na retomada: ${running.status}`)
    const pauseSeconds = accumulated(running.session_pause_accumulated_seconds)
    const pauseSecondsBefore = accumulated(held.session_pause_accumulated_seconds)
    if (pauseSeconds <= pauseSecondsBefore) {
      fail(`tempo acumulado não subiu: ${pauseSecondsBefore} -> ${pauseSeconds}`)
    }

    const ended = await actions.endSession(bookingId)
    console.log(`endSession ${ended.error ?? 'ok'}`)
    if (ended.error) fail(ended.error)

    const closed = await readBooking(bookingId)
    console.log(describe('depois do encerramento', closed))
    if (!closed.session_ended_at) fail('session_ended_at vazio')
    if (closed.session_paused_at) fail('encerramento deixou a pausa')
    if (closed.status !== 'scheduled') {
      fail(`endSession gravou status ${closed.status}`)
    }

    console.log('smoke-session-pause-end ok')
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
          patients: number
        }>(
          `SELECT
             (SELECT count(*)::int FROM auth.users WHERE id = $1) AS auth_users,
             (SELECT count(*)::int FROM public.app_users WHERE id = $1) AS app_users,
             (SELECT count(*)::int FROM public.app_sessions WHERE user_id = $1) AS sessions,
             (SELECT count(*)::int FROM public.user_profiles WHERE user_id = $1) AS profiles,
             (SELECT count(*)::int FROM public.businesses WHERE user_id = $1 OR id = $2::uuid) AS businesses,
             (SELECT count(*)::int FROM public.booking_requests WHERE id = $3::uuid OR business_id = $2::uuid) AS bookings,
             (SELECT count(*)::int FROM public.business_professionals WHERE business_id = $2::uuid) AS professionals,
             (SELECT count(*)::int FROM public.business_patients WHERE business_id = $2::uuid) AS patients`,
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
    if (leftover) throw new Error(leftover)
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : 'falha')
  process.exit(1)
})
