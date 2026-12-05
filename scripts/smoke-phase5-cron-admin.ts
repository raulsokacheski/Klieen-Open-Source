/**
 * Cron, admin e check-in no Postgres local.
 * Não envia WhatsApp nem e-mail. Apaga o usuário de ensaio no fim.
 *
 * node --experimental-transform-types --import ./scripts/register-local-ts.mjs scripts/smoke-phase5-cron-admin.ts
 */
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import pg from 'pg'
import { signSessionToken } from '../src/lib/auth/session-token.ts'
import { getAdminPool, getPool } from '../src/lib/db/client.ts'
import { createAdminClient } from '../src/lib/db-client/admin.ts'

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

async function fetchPage(base: string, route: string, cookie: string) {
  let current = `${base}${route}`
  const hops: string[] = []
  for (let hop = 0; hop < 6; hop += 1) {
    const response = await fetch(current, { redirect: 'manual', headers: { cookie } })
    const location = response.headers.get('location')
    hops.push(`${response.status}${location ? ` -> ${location}` : ''}`)
    if (response.status >= 500) return { status: response.status, hops, text: '' }
    if (!location || response.status < 300 || response.status >= 400) {
      const text = response.status === 200 ? await response.text() : ''
      return { status: response.status, hops, text }
    }
    current = new URL(location, current).toString()
  }
  return { status: 0, hops, text: '' }
}

async function main() {
  loadEnvLocal()
  const host = process.env.POSTGRES_HOST ?? ''
  if (host.includes('supabase.co') || host.includes('supabase.com')) fail('host remoto')

  const stamp = Date.now().toString(36)
  const email = `cronadm-${stamp}@klieen.local`
  const base = process.env.SMOKE_BASE_URL ?? 'http://127.0.0.1:3000'
  const owner = new pg.Client({
    host,
    port: Number(process.env.POSTGRES_PORT ?? 5432),
    database: process.env.POSTGRES_DB ?? 'klieen',
    user: process.env.POSTGRES_USER_OWNER ?? 'klieen_owner',
    password: process.env.SERVICE_PASSWORD_64_OWNER || process.env.SERVICE_PASSWORD_OWNER,
  })
  await owner.connect()
  let userId: string | null = null

  try {
    const created = await owner.query<{ id: string }>(
      `WITH created AS (
         INSERT INTO auth.users (email, encrypted_password, email_confirmed_at, role, aud)
         VALUES ($1, 'local', now(), 'authenticated', 'authenticated')
         RETURNING id
       )
       INSERT INTO public.app_users (id, email, password_hash, full_name, is_business_account, email_confirmed_at)
       SELECT id, $1, 'local', 'Cron Admin', true, now() FROM created
       RETURNING id`,
      [email],
    )
    userId = created.rows[0]?.id ?? null
    if (!userId) fail('cadastro falhou')
    await owner.query(
      `INSERT INTO public.user_profiles (user_id, full_name, is_business_account)
       VALUES ($1, 'Cron Admin', true)`,
      [userId],
    )
    await owner.query(
      `INSERT INTO public.admin_users (user_id, role, is_active)
       VALUES ($1, 'full_access', true)`,
      [userId],
    )

    const business = await owner.query<{ id: string }>(
      `INSERT INTO public.businesses (
         user_id, name, slug, phone, city, state,
         late_tolerance_minutes, advance_reminders_enabled, advance_reminder_near_minutes
       ) VALUES ($1, $2, $3, '5541999990002', 'Curitiba', 'PR', 15, true, 60)
       RETURNING id`,
      [userId, `Clinica ${stamp}`, `cronadm-${stamp}`],
    )
    const businessId = business.rows[0]?.id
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
       VALUES ($1, $2, '5541999990002')
       RETURNING id`,
      [businessId, `Paciente ${stamp}`],
    )
    const patientId = patient.rows[0]?.id
    if (!patientId) fail('paciente sem id')

    const late = await owner.query<{ id: string }>(
      `INSERT INTO public.booking_requests (
         business_id, patient_name, patient_phone, preferred_date, preferred_time,
         professional_id, professional_name, status, business_patient_id
       ) VALUES ($1, $2, '5541999990002', CURRENT_DATE - 1, '08:00', $3, $4, 'scheduled', $5)
       RETURNING id`,
      [businessId, `Atraso ${stamp}`, professionalId, `Dra ${stamp}`, patientId],
    )
    const lateId = late.rows[0]?.id
    if (!lateId) fail('consulta atrasada sem id')

    const near = await owner.query<{ id: string }>(
      `INSERT INTO public.booking_requests (
         business_id, patient_name, patient_phone, preferred_date, preferred_time,
         professional_id, professional_name, status, business_patient_id
       )
       SELECT $1, $2, '5541999990002', local_ts::date, local_ts::time, $3, $4, 'scheduled', $5
         FROM (SELECT (now() AT TIME ZONE 'America/Sao_Paulo' + interval '45 minutes') AS local_ts) slot
       RETURNING id`,
      [businessId, `Perto ${stamp}`, professionalId, `Dra ${stamp}`, patientId],
    )
    const nearId = near.rows[0]?.id
    if (!nearId) fail('consulta próxima sem id')

    const admin = createAdminClient()
    const due = await admin.rpc('get_bookings_due_advance_reminder', {
      p_kind: 'near',
      p_window_minutes: 15,
    })
    const dueRows = Array.isArray(due.data) ? due.data : []
    const dueHit = dueRows.some(
      (row) => String((row as { booking_request_id?: string }).booking_request_id) === nearId,
    )
    console.log(`lembrete near ${due.error ? 'erro' : `${dueRows.length} linhas`}${dueHit ? ' com a consulta' : ''}`)
    if (due.error || !dueHit) fail('get_bookings_due_advance_reminder não listou a consulta')

    const listed = await admin.auth.admin.listUsers({ page: 1, perPage: 50 })
    const listedHit = listed.data.users.some((user) => user.email === email)
    const byId = await admin.auth.admin.getUserById(userId)
    console.log(`listUsers ${listedHit ? 'ok' : 'ausente'} getUserById ${byId.data.user?.email === email ? 'ok' : 'ausente'}`)
    if (listed.error || !listedHit || byId.data.user?.email !== email) fail('admin não leu o usuário de ensaio')

    const sid = crypto.randomUUID()
    const exp = Math.floor(Date.now() / 1000) + 60 * 30
    const token = await signSessionToken({ sub: userId, sid, exp, biz: true })
    if (!token) fail('SESSION_SECRET ausente')
    await owner.query(
      `INSERT INTO public.app_sessions (id, user_id, token_hash, expires_at)
       VALUES ($1, $2, $3, to_timestamp($4))`,
      [sid, userId, createHash('sha256').update(token).digest('hex'), exp],
    )
    const cookie = `klieen_session=${token}; active_business_id=${businessId}`
    const usersPage = await fetchPage(base, `/admin/users?q=${encodeURIComponent(email)}`, cookie)
    const usersBroken =
      usersPage.text.includes('Application error') || usersPage.text.includes('Não foi possível consultar o banco')
    const usersSeen = usersPage.text.includes(email)
    console.log(`/admin/users ${usersPage.hops.join(' | ')}${usersSeen ? ' com o usuário' : ''}`)
    if (usersPage.status !== 200 || usersBroken || !usersSeen) fail('página de usuários admin não listou o ensaio')

    const adminHome = await fetchPage(base, '/admin', cookie)
    const homeBroken =
      adminHome.text.includes('Application error') || adminHome.text.includes('Não foi possível consultar o banco')
    console.log(`/admin ${adminHome.hops.join(' | ')}`)
    if (adminHome.status !== 200 || homeBroken) fail('rota admin não abriu')

    ;(globalThis as { __klieenCookieJar?: Record<string, string> }).__klieenCookieJar = {
      klieen_session: token,
      active_business_id: businessId,
      selected_professional_id: professionalId,
    }
    const actions = await import('../src/lib/actions/booking-request.ts')
    const checked = await actions.checkIn(nearId)
    console.log(`checkIn ${checked.error ?? 'ok'}`)
    if (checked.error) fail(checked.error)

    const started = await actions.startSession(nearId)
    console.log(`startSession ${started.error ?? 'ok'}`)
    if (started.error) fail(started.error)

    const after = await owner.query<{ checked_in_at: Date | null; session_started_at: Date | null; status: string }>(
      `SELECT checked_in_at, session_started_at, status
         FROM public.booking_requests WHERE id = $1`,
      [nearId],
    )
    const session = after.rows[0]
    const sessionOk = Boolean(session?.checked_in_at && session.session_started_at && session.status === 'scheduled')
    console.log(
      `consulta ${sessionOk ? 'check-in e sessão gravados' : 'sem horário de check-in ou sessão'} status ${session?.status ?? 'ausente'}`,
    )
    if (!sessionOk) fail('check-in ou sessão não voltou na leitura')

    const marked = await admin.rpc('mark_late_schedules')
    if (marked.error || typeof marked.data !== 'number' || marked.data < 1) {
      fail(`mark_late_schedules: ${marked.error?.message ?? typeof marked.data}`)
    }
    const lateRow = await owner.query<{ status: string }>(
      `SELECT status FROM public.booking_requests WHERE id = $1`,
      [lateId],
    )
    const lateStatus = lateRow.rows[0]?.status ?? ''
    console.log(`mark_late_schedules ${marked.data} status ${lateStatus}`)
    if (lateStatus !== 'late') fail('consulta de ensaio não ficou late')

    console.log('smoke-phase5-cron-admin ok')
  } finally {
    if (userId) await owner.query('DELETE FROM auth.users WHERE id = $1', [userId])
    await owner.end()
    await getPool().end()
    await getAdminPool().end()
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : 'falha')
  process.exit(1)
})
