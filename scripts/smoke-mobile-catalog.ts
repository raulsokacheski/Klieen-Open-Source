/**
 * GET /api/v1/businesses/[slug]/professionals e .../locations
 * no cliente anônimo (createMobileClient). O dono tem negócio com slug,
 * um profissional e uma unidade, cada um com nome único.
 * As rotas não pedem horário. Não envia e-mail. Apaga o usuário de ensaio no fim.
 *
 * node --experimental-transform-types --import ./scripts/register-local-ts.mjs scripts/smoke-mobile-catalog.ts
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

async function getJson(url: string, token: string): Promise<{ status: number; body: unknown }> {
  const response = await fetch(url, { headers: { authorization: `Bearer ${token}` } })
  const body = response.status === 200 ? await response.json() : await response.text()
  return { status: response.status, body }
}

function detail(body: unknown): string {
  if (typeof body === 'string') return body.slice(0, 180)
  return JSON.stringify(body).slice(0, 180)
}

function namedHit(body: unknown, name: string, id: string | null): boolean {
  if (!Array.isArray(body)) return false
  return body.some(
    (row) => row && typeof row === 'object' && (row.name === name || (id != null && row.id === id)),
  )
}

async function main() {
  loadEnvLocal()
  const host = process.env.POSTGRES_HOST ?? ''
  if (!host || host.includes('supabase.co') || host.includes('supabase.com')) fail('host remoto')

  const base = process.env.SMOKE_BASE_URL ?? 'http://127.0.0.1:3000'
  const stamp = Date.now().toString(36)
  const email = `app-catalogo-${stamp}@klieen.local`
  const businessName = `Clinica ${stamp}`
  const professionalName = `Opto ${stamp}`
  const locationName = `Unidade ${stamp}`
  const slug = `app-catalogo-${stamp}`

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
  let professionalId: string | null = null
  let locationId: string | null = null

  try {
    const created = await owner.query<{ id: string }>(
      `WITH created AS (
         INSERT INTO auth.users (email, encrypted_password, email_confirmed_at, role, aud)
         VALUES ($1, 'local', now(), 'authenticated', 'authenticated')
         RETURNING id
       )
       INSERT INTO public.app_users (id, email, password_hash, full_name, is_business_account, email_confirmed_at)
       SELECT id, $1, 'local', 'App Catalogo', true, now() FROM created
       RETURNING id`,
      [email],
    )
    userId = created.rows[0]?.id ?? null
    if (!userId) fail('cadastro falhou')
    await owner.query(
      `INSERT INTO public.user_profiles (user_id, full_name, is_business_account)
       VALUES ($1, 'App Catalogo', true)`,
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

    const professional = await owner.query<{ id: string }>(
      `INSERT INTO public.business_professionals (business_id, name, profession, practice_areas, is_active)
       VALUES ($1, $2, 'Optometrista', $3, true)
       RETURNING id`,
      [businessId, professionalName, ['optometria']],
    )
    professionalId = professional.rows[0]?.id ?? null
    if (!professionalId) fail('profissional sem id')

    const location = await owner.query<{ id: string }>(
      `INSERT INTO public.business_locations (business_id, name, is_main, is_active, address_city, address_state)
       VALUES ($1, $2, true, true, 'Curitiba', 'PR')
       RETURNING id`,
      [businessId, locationName],
    )
    locationId = location.rows[0]?.id ?? null
    if (!locationId) fail('unidade sem id')

    const sid = crypto.randomUUID()
    const exp = Math.floor(Date.now() / 1000) + 60 * 30
    const token = await signSessionToken({ sub: userId, sid, exp, biz: true })
    if (!token) fail('SESSION_SECRET ausente')
    await owner.query(
      `INSERT INTO public.app_sessions (id, user_id, token_hash, expires_at)
       VALUES ($1, $2, $3, to_timestamp($4))`,
      [sid, userId, createHash('sha256').update(token).digest('hex'), exp],
    )

    const professionalsRes = await getJson(`${base}/api/v1/businesses/${slug}/professionals`, token)
    const professionalHit = namedHit(professionalsRes.body, professionalName, professionalId)
    console.log(
      `GET /api/v1/businesses/[slug]/professionals ${professionalsRes.status} ${professionalHit ? 'nome' : 'ausente'}`,
    )
    if (professionalsRes.status !== 200 || !professionalHit) {
      fail(`profissionais ${professionalsRes.status} ${detail(professionalsRes.body)}`)
    }

    const locationsRes = await getJson(`${base}/api/v1/businesses/${slug}/locations`, token)
    const locationHit = namedHit(locationsRes.body, locationName, locationId)
    console.log(
      `GET /api/v1/businesses/[slug]/locations ${locationsRes.status} ${locationHit ? 'nome' : 'ausente'}`,
    )
    if (locationsRes.status !== 200 || !locationHit) {
      fail(`unidades ${locationsRes.status} ${detail(locationsRes.body)}`)
    }

    console.log('smoke-mobile-catalog ok')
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
          professionals: number
          locations: number
        }>(
          `SELECT
             (SELECT count(*)::int FROM auth.users WHERE id = $1) AS auth_users,
             (SELECT count(*)::int FROM public.app_users WHERE id = $1) AS app_users,
             (SELECT count(*)::int FROM public.app_sessions WHERE user_id = $1) AS sessions,
             (SELECT count(*)::int FROM public.user_profiles WHERE user_id = $1) AS profiles,
             (SELECT count(*)::int FROM public.businesses WHERE user_id = $1 OR id = $2::uuid) AS businesses,
             (SELECT count(*)::int FROM public.business_professionals WHERE id = $3::uuid OR business_id = $2::uuid) AS professionals,
             (SELECT count(*)::int FROM public.business_locations WHERE id = $4::uuid OR business_id = $2::uuid) AS locations`,
          [userId, businessId, professionalId, locationId],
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
