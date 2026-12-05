/**
 * Abre o painel real com um cookie de sessão local e confere que a página responde.
 */
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import pg from 'pg'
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

async function main() {
  loadEnvLocal()
  const base = process.env.SMOKE_BASE_URL ?? 'http://127.0.0.1:3000'
  const email = `smoke-http-${Date.now()}@klieen.local`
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
         VALUES ($1, 'hash', now(), 'authenticated', 'authenticated')
         RETURNING id
       )
       INSERT INTO public.app_users (id, email, password_hash, full_name, is_business_account, email_confirmed_at)
       SELECT id, $1, 'hash', 'Smoke Http', true, now() FROM created
       RETURNING id`,
      [email],
    )
    userId = created.rows[0]?.id ?? null
    if (!userId) throw new Error('cadastro http falhou')
    await owner.query(
      `INSERT INTO public.user_profiles (user_id, full_name, is_business_account) VALUES ($1, 'Smoke Http', true)`,
      [userId],
    )
    const slug = `clinica-http-${userId.slice(0, 8)}`
    const business = await owner.query<{ id: string }>(
      `INSERT INTO public.businesses (user_id, name, slug, phone, city, state, street, number, neighborhood, zip_code)
       VALUES ($1, 'Clinica Http', $2, '5541999999999', 'Curitiba', 'PR', 'Rua A', '10', 'Centro', '80010000')
       RETURNING id`,
      [userId, slug],
    )
    const businessId = business.rows[0]?.id
    if (!businessId) throw new Error('negócio http falhou')
    await owner.query(
      `INSERT INTO public.business_locations (
         business_id, name, phone, address_street, address_number, address_city, address_state,
         latitude, longitude, is_main, is_active, setup_completed_at
       ) VALUES ($1, 'Clinica Http', '5541999999999', 'Rua A', '10', 'Curitiba', 'PR', -25.4, -49.2, true, true, now())`,
      [businessId],
    )
    await owner.query(
      `INSERT INTO public.business_services (business_id, name, duration_min, price_cents, is_active)
       VALUES ($1, 'Consulta', 30, 15000, true)`,
      [businessId],
    )
    await owner.query(
      `INSERT INTO public.business_professionals (business_id, name, is_active)
       VALUES ($1, 'Dra. Smoke', true)`,
      [businessId],
    )

    const sid = crypto.randomUUID()
    const exp = Math.floor(Date.now() / 1000) + 60 * 30
    const token = await signSessionToken({ sub: userId, sid, exp, biz: true })
    if (!token) throw new Error('SESSION_SECRET ausente')
    const tokenHash = createHash('sha256').update(token).digest('hex')
    await owner.query(
      `INSERT INTO public.app_sessions (id, user_id, token_hash, expires_at)
       VALUES ($1, $2, $3, to_timestamp($4))`,
      [sid, userId, tokenHash, exp],
    )

    const anon = await fetch(`${base}/login`, { redirect: 'manual' })
    console.log(`login ${anon.status}`)
    const paths = [
      '/home',
      '/b/dashboard/locations',
      '/b/dashboard/services',
      '/b/dashboard/professionals',
      '/p/dashboard/home',
      '/p/dashboard/agenda',
      '/p/dashboard/patients',
    ]
    for (const path of paths) {
      let current = `${base}${path}`
      let broken = false
      let sawClinic = false
      const hops: string[] = []
      for (let hop = 0; hop < 4; hop += 1) {
        const response = await fetch(current, {
          redirect: 'manual',
          headers: { cookie: `klieen_session=${token}; active_business_id=${businessId}` },
        })
        const location = response.headers.get('location')
        hops.push(`${response.status}${location ? ` -> ${location}` : ''}`)
        if (response.status >= 500) {
          broken = true
          break
        }
        if (!location || response.status < 300 || response.status >= 400) {
          const text = response.status === 200 ? await response.text() : ''
          broken = text.includes('Application error') || text.includes('Não foi possível consultar o banco')
          sawClinic = text.includes('Clinica Http')
          break
        }
        current = new URL(location, current).toString()
      }
      console.log(`${path} ${hops.join(' | ')}${broken ? ' ERRO' : ''}${sawClinic ? ' com-clinica' : ''}`)
      if (anon.status >= 500 || broken) process.exitCode = 1
    }

    const app = new pg.Client({
      host: process.env.POSTGRES_HOST,
      port: Number(process.env.POSTGRES_PORT ?? 5432),
      database: process.env.POSTGRES_DB ?? 'klieen',
      user: process.env.POSTGRES_USER_APP ?? 'klieen_app',
      password: process.env.SERVICE_PASSWORD_64_APP || process.env.SERVICE_PASSWORD_APP,
    })
    await app.connect()
    try {
      await app.query('BEGIN')
      await app.query(`SELECT set_config('app.user_id', $1, true)`, [userId])
      await app.query(`SELECT set_config('app.role', 'authenticated', true)`)
      await app.query('SET LOCAL ROLE authenticated')
      await app.query(
        `INSERT INTO public.businesses (user_id, name, slug, city, state)
         VALUES ($1, 'RLS', $2, 'Curitiba', 'PR')`,
        [userId, `rls-${userId.slice(0, 8)}`],
      )
      console.log('rls insert businesses ok')
      await app.query('ROLLBACK')
    } catch (error) {
      console.log(`rls insert businesses falhou: ${error instanceof Error ? error.message : 'falha'}`)
      await app.query('ROLLBACK').catch(() => undefined)
      process.exitCode = 1
    } finally {
      await app.end()
    }

    const publicPage = await fetch(`${base}/c/${slug}`, { redirect: 'follow' })
    const publicText = publicPage.status === 200 ? await publicPage.text() : ''
    const publicOk = publicText.includes('Clinica Http')
    console.log(`/c/${slug} -> ${publicPage.status}${publicOk ? ' com-clinica' : ''}`)
    if (publicPage.status >= 500 || !publicOk) process.exitCode = 1
  } finally {
    if (userId) await owner.query('DELETE FROM auth.users WHERE id = $1', [userId])
    await owner.end()
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : 'falha')
  process.exit(1)
})
