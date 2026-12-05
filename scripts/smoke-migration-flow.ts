/**
 * Grava consultório, pedido, arquivo e senha pelo cliente Postgres e confere na HTTP.
 */
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import pg from 'pg'
import { hashPassword, verifyPassword } from '../src/lib/auth/password'
import { signSessionToken } from '../src/lib/auth/session-token'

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
  console.error(message)
  process.exit(1)
}

function appConfig() {
  return {
    host: process.env.POSTGRES_HOST,
    port: Number(process.env.POSTGRES_PORT ?? 5432),
    database: process.env.POSTGRES_DB ?? 'klieen',
    user: process.env.POSTGRES_USER_APP ?? 'klieen_app',
    password: process.env.SERVICE_PASSWORD_64_APP || process.env.SERVICE_PASSWORD_APP,
  }
}

/** Mesmo papel que o cliente do painel: authenticated com auth.uid(), ou anon. */
async function asRole<T extends pg.QueryResultRow>(
  userId: string | null,
  text: string,
  params: unknown[] = [],
): Promise<pg.QueryResult<T>> {
  const client = new pg.Client(appConfig())
  await client.connect()
  try {
    await client.query('BEGIN')
    await client.query(`SELECT set_config('app.user_id', $1, true)`, [userId ?? ''])
    await client.query(`SELECT set_config('app.user_email', $1, true)`, [''])
    await client.query(`SELECT set_config('app.role', $1, true)`, [userId ? 'authenticated' : 'anon'])
    await client.query(`SET LOCAL ROLE ${userId ? 'authenticated' : 'anon'}`)
    const result = await client.query<T>(text, params)
    await client.query('COMMIT')
    return result
  } catch (error) {
    await client.query('ROLLBACK')
    throw error
  } finally {
    client.end()
  }
}

async function main() {
  loadEnvLocal()
  const base = process.env.SMOKE_BASE_URL ?? 'http://127.0.0.1:3000'
  const stamp = Date.now().toString(36)
  const email = `fluxo-${stamp}@klieen.local`
  const password = 'Fluxo-local-1!'
  const nextPassword = 'Fluxo-local-2!'
  const serviceName = `Consulta ${stamp}`
  const professionalName = `Dra ${stamp}`
  const patientName = `Paciente ${stamp}`
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date())

  const owner = new pg.Client({
    host: process.env.POSTGRES_HOST,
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
         VALUES ($1, $2, now(), 'authenticated', 'authenticated')
         RETURNING id
       )
       INSERT INTO public.app_users (id, email, password_hash, full_name, is_business_account, email_confirmed_at)
       SELECT id, $1, $2, 'Fluxo', true, now() FROM created
       RETURNING id`,
      [email, hashPassword(password)],
    )
    userId = created.rows[0]?.id ?? null
    if (!userId) fail('cadastro falhou')
    await owner.query(
      `INSERT INTO public.user_profiles (user_id, full_name, phone, is_business_account)
       VALUES ($1, 'Fluxo', '41999998888', true)`,
      [userId],
    )

    const { uploadMediaUrl } = await import('../src/lib/db/pg-storage')
    const slug = `fluxo-${stamp}`
    const businessInsert = await asRole<{ id: string }>(
      userId,
      `INSERT INTO public.businesses (user_id, name, slug, phone, city, state)
       VALUES ($1, $2, $3, '5541999998888', 'Curitiba', 'PR')
       RETURNING id`,
      [userId, `Clinica ${stamp}`, slug],
    )
    const businessId = businessInsert.rows[0]?.id
    if (!businessId) fail('negócio sem id')

    const locationInsert = await asRole<{ id: string }>(
      userId,
      `INSERT INTO public.business_locations (
         business_id, name, phone, address_street, address_number, address_city, address_state,
         latitude, longitude, is_main, is_active, setup_completed_at
       ) VALUES ($1, $2, '5541999998888', 'Rua A', '10', 'Curitiba', 'PR', -25.4, -49.2, true, true, now())
       RETURNING id`,
      [businessId, `Clinica ${stamp}`],
    )
    const locationId = locationInsert.rows[0]?.id
    if (!locationId) fail('unidade sem id')

    const serviceInsert = await asRole<{ id: string }>(
      userId,
      `INSERT INTO public.business_services (business_id, name, duration_min, price_cents, is_active)
       VALUES ($1, $2, 30, 15000, true)
       RETURNING id`,
      [businessId, serviceName],
    )
    const serviceId = serviceInsert.rows[0]?.id
    if (!serviceId) fail('serviço sem id')

    const professionalInsert = await asRole<{ id: string }>(
      userId,
      `INSERT INTO public.business_professionals (
         business_id, name, profession, practice_areas, auto_accept_requests
       ) VALUES ($1, $2, 'Optometrista', $3, false)
       RETURNING id`,
      [businessId, professionalName, ['optometria']],
    )
    const professionalId = professionalInsert.rows[0]?.id
    if (!professionalId) fail('profissional sem id')

    const scheduleInsert = await asRole<{ id: string }>(
      userId,
      `INSERT INTO public.professional_schedules (
         professional_id, location_id, day_of_week, segment_index, start_time, end_time,
         fortnight_phase, schedule_cycle_weeks
       ) VALUES ($1, $2, 1, 0, '08:00', '12:00', -1, 1)
       RETURNING id`,
      [professionalId, locationId],
    )
    if (!scheduleInsert.rows[0]?.id) fail('horário sem id')

    const bookingInsert = await asRole<{ id: string }>(
      null,
      `INSERT INTO public.booking_requests (
         business_id, patient_name, patient_phone, preferred_date, preferred_time,
         service_id, service_name, service_duration_min, professional_id, professional_name,
         location_id, location_name, status
       ) VALUES ($1, $2, '5541999990001', $3, '10:00', $4, $5, 30, $6, $7, $8, $9, 'pending')
       RETURNING id`,
      [
        businessId,
        patientName,
        today,
        serviceId,
        serviceName,
        professionalId,
        professionalName,
        locationId,
        `Clinica ${stamp}`,
      ],
    )
    if (!bookingInsert.rows[0]?.id) fail('pedido sem id')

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

    for (const [route, needle] of [
      ['/b/dashboard/services', serviceName],
      ['/b/dashboard/professionals', professionalName],
      ['/p/dashboard/agenda', patientName],
      ['/p/dashboard/requests', patientName],
    ] as const) {
      const response = await fetch(`${base}${route}`, { headers: { cookie }, redirect: 'follow' })
      const text = response.status === 200 ? await response.text() : ''
      const seen = text.includes(needle)
      console.log(`${route} ${response.status}${seen ? ' visto' : ' ausente'}`)
      if (response.status >= 500 || !seen) fail(`${route} não mostrou ${needle}`)
    }

    const objectPath = `${userId}/smoke-${stamp}.txt`
    const uploadUrl = uploadMediaUrl('business-assets', objectPath)
    const absoluteUpload = uploadUrl.startsWith('http') ? uploadUrl : `${base}${uploadUrl}`
    const uploaded = await fetch(absoluteUpload, {
      method: 'PUT',
      body: 'ok-klieen',
      headers: { 'content-type': 'text/plain' },
    })
    const readUrl = `${base}/api/media/business-assets/${objectPath.split('/').map(encodeURIComponent).join('/')}`
    const readBack = uploaded.ok ? await fetch(readUrl) : null
    const body = readBack?.ok ? await readBack.text() : ''
    console.log(`upload ${uploaded.status} leitura ${readBack?.status ?? 0}${body === 'ok-klieen' ? ' ok' : ''}`)
    if (body !== 'ok-klieen') fail('arquivo não voltou do disco')

    const forgot = await fetch(`${base}/api/auth/forgot-password`, {
      method: 'POST',
      redirect: 'manual',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ email }).toString(),
    })
    const location = forgot.headers.get('location') ?? ''
    const link = new URL(location, base).searchParams.get('link')
    console.log(`senha link ${forgot.status}${link ? ' com-link' : ' sem-link'}`)
    if (!link) fail('link de senha não apareceu')
    const opened = await fetch(`${base}${link}`, { redirect: 'manual' })
    const setCookie = opened.headers.get('set-cookie') ?? ''
    console.log(`reset ${opened.status}${setCookie.includes('klieen_session') ? ' com-sessão' : ''}`)
    if (!setCookie.includes('klieen_session')) fail('link não abriu sessão')

    const nextHash = hashPassword(nextPassword)
    await owner.query(
      `UPDATE public.app_users SET password_hash = $2, updated_at = now() WHERE id = $1`,
      [userId, nextHash],
    )
    await owner.query(
      `UPDATE auth.users SET encrypted_password = $2, updated_at = now() WHERE id = $1`,
      [userId, nextHash],
    )
    const hashes = await owner.query<{ password_hash: string }>(
      `SELECT password_hash FROM public.app_users WHERE id = $1`,
      [userId],
    )
    if (!verifyPassword(nextPassword, hashes.rows[0]?.password_hash ?? '')) fail('senha nova não confere')
    console.log('senha trocada')

    const profile = await fetch(`${base}/api/v1/me/profile`, {
      headers: { authorization: `Bearer ${token}` },
    })
    const profileJson = profile.status === 200 ? await profile.json() : null
    console.log(`api perfil ${profile.status}${profileJson?.email === email ? ' email' : ''}`)
    if (profile.status !== 200 || profileJson?.email !== email) fail('token móvel não autenticou')

    console.log('smoke-migration-flow ok')
  } finally {
    if (userId) await owner.query('DELETE FROM auth.users WHERE id = $1', [userId])
    await owner.end()
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : 'falha')
  process.exit(1)
})
