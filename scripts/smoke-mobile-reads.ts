/**
 * Leituras GET /api/v1 que o app faz depois do perfil e das consultas,
 * com o token HMAC da sessão local (não o JWT do Supabase).
 * O dono tem negócio ativo, um serviço e o expediente de amanhã (09:00–10:00).
 * Não envia e-mail. Apaga o usuário de ensaio no fim.
 *
 * node --experimental-transform-types --import ./scripts/register-local-ts.mjs scripts/smoke-mobile-reads.ts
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

function tomorrowSaoPaulo(): string {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date())
  const [year, month, day] = today.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, day + 1)).toISOString().slice(0, 10)
}

async function getJson(url: string, token: string): Promise<{ status: number; body: unknown }> {
  const response = await fetch(url, { headers: { authorization: `Bearer ${token}` } })
  const body = response.status === 200 ? await response.json() : await response.text()
  return { status: response.status, body }
}

function detail(body: unknown): string {
  if (typeof body === 'string') return body.slice(0, 180)
  return JSON.stringify(body).slice(0, 180)
}

async function main() {
  loadEnvLocal()
  const host = process.env.POSTGRES_HOST ?? ''
  if (!host || host.includes('supabase.co') || host.includes('supabase.com')) fail('host remoto')

  const base = process.env.SMOKE_BASE_URL ?? 'http://127.0.0.1:3000'
  const stamp = Date.now().toString(36)
  const email = `app-leituras-${stamp}@klieen.local`
  const businessName = `Clinica ${stamp}`
  const serviceName = `Refracao ${stamp}`
  const slug = `app-leituras-${stamp}`
  const agendaDate = tomorrowSaoPaulo()
  const dayOfWeek = new Date(`${agendaDate}T00:00:00`).getDay()
  const slotMark = '09:00'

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
  let serviceId: string | null = null

  try {
    const created = await owner.query<{ id: string }>(
      `WITH created AS (
         INSERT INTO auth.users (email, encrypted_password, email_confirmed_at, role, aud)
         VALUES ($1, 'local', now(), 'authenticated', 'authenticated')
         RETURNING id
       )
       INSERT INTO public.app_users (id, email, password_hash, full_name, is_business_account, email_confirmed_at)
       SELECT id, $1, 'local', 'App Leituras', true, now() FROM created
       RETURNING id`,
      [email],
    )
    userId = created.rows[0]?.id ?? null
    if (!userId) fail('cadastro falhou')
    await owner.query(
      `INSERT INTO public.user_profiles (user_id, full_name, is_business_account)
       VALUES ($1, 'App Leituras', true)`,
      [userId],
    )

    const business = await owner.query<{ id: string }>(
      `INSERT INTO public.businesses (user_id, name, slug, phone, city, state, account_status)
       VALUES ($1, $2, $3, '5541999990011', 'Curitiba', 'PR', 'active')
       RETURNING id`,
      [userId, businessName, slug],
    )
    businessId = business.rows[0]?.id ?? null
    if (!businessId) fail('negócio sem id')

    const service = await owner.query<{ id: string }>(
      `INSERT INTO public.business_services (business_id, name, duration_min, price_cents, is_active)
       VALUES ($1, $2, 30, 15000, true)
       RETURNING id`,
      [businessId, serviceName],
    )
    serviceId = service.rows[0]?.id ?? null
    if (!serviceId) fail('serviço sem id')

    await owner.query(
      `INSERT INTO public.business_working_days (business_id, day_of_week, is_open, open_time, close_time)
       VALUES ($1, $2, true, '09:00', '10:00')`,
      [businessId, dayOfWeek],
    )

    const sid = crypto.randomUUID()
    const exp = Math.floor(Date.now() / 1000) + 60 * 30
    const token = await signSessionToken({ sub: userId, sid, exp, biz: true })
    if (!token) fail('SESSION_SECRET ausente')
    await owner.query(
      `INSERT INTO public.app_sessions (id, user_id, token_hash, expires_at)
       VALUES ($1, $2, $3, to_timestamp($4))`,
      [sid, userId, createHash('sha256').update(token).digest('hex'), exp],
    )

    const businessRes = await getJson(`${base}/api/v1/businesses/${slug}`, token)
    const businessHit =
      businessRes.body &&
      typeof businessRes.body === 'object' &&
      !Array.isArray(businessRes.body) &&
      (businessRes.body as { name?: string; slug?: string }).name === businessName
    console.log(`GET /api/v1/businesses/[slug] ${businessRes.status} ${businessHit ? 'nome' : 'ausente'}`)
    if (businessRes.status !== 200 || !businessHit) fail(`negócio ${businessRes.status} ${detail(businessRes.body)}`)

    const servicesRes = await getJson(`${base}/api/v1/businesses/${slug}/services`, token)
    const services = Array.isArray(servicesRes.body) ? servicesRes.body : []
    const serviceHit = services.find(
      (row) => row && typeof row === 'object' && (row.name === serviceName || row.id === serviceId),
    )
    console.log(`GET /api/v1/businesses/[slug]/services ${servicesRes.status} ${serviceHit ? 'nome' : 'ausente'}`)
    if (servicesRes.status !== 200 || !serviceHit) {
      fail(`serviços ${servicesRes.status} ${detail(servicesRes.body)}`)
    }

    const slotsUrl = `${base}/api/v1/businesses/${slug}/slots?date=${agendaDate}&service_id=${serviceId}`
    const slotsRes = await getJson(slotsUrl, token)
    const slots = Array.isArray(slotsRes.body) ? slotsRes.body : []
    const slotHit = slots.includes(slotMark)
    console.log(`GET /api/v1/businesses/[slug]/slots ${slotsRes.status} ${slotHit ? slotMark : 'ausente'}`)
    if (slotsRes.status !== 200 || !slotHit) fail(`agenda ${slotsRes.status} ${detail(slotsRes.body)}`)

    console.log('smoke-mobile-reads ok')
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
          services: number
          working_days: number
        }>(
          `SELECT
             (SELECT count(*)::int FROM auth.users WHERE id = $1) AS auth_users,
             (SELECT count(*)::int FROM public.app_users WHERE id = $1) AS app_users,
             (SELECT count(*)::int FROM public.app_sessions WHERE user_id = $1) AS sessions,
             (SELECT count(*)::int FROM public.user_profiles WHERE user_id = $1) AS profiles,
             (SELECT count(*)::int FROM public.businesses WHERE user_id = $1 OR id = $2::uuid) AS businesses,
             (SELECT count(*)::int FROM public.business_services WHERE id = $3::uuid OR business_id = $2::uuid) AS services,
             (SELECT count(*)::int FROM public.business_working_days WHERE business_id = $2::uuid) AS working_days`,
          [userId, businessId, serviceId],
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
