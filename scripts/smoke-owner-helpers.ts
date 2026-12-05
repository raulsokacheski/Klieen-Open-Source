/**
 * Base compartilhada dos smokes "id alheio" do lado do dono: banco local, sessão, fixtures,
 * guardCase (intruso / intocado / dono / aplicado) e limpeza dos usuários de ensaio.
 */
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import pg from 'pg'
import { signSessionToken } from '../src/lib/auth/session-token.ts'
import { getAdminPool, getPool } from '../src/lib/db/client.ts'

type CookieJar = { __klieenCookieJar?: Record<string, string> }
export type ActionResult = { error?: string } | { success: true } | undefined | void

export const UNSAFE_ERROR = /relation|column|violat|permission denied|syntax|postgres|sql|constraint|42\d{3}|23\d{3}/i

export function fail(message: string): never {
  throw new Error(message)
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

/** Carrega .env.local e conecta como owner no Postgres local (recusa host Supabase). */
export async function connectLocalDb() {
  loadEnvLocal()
  const host = process.env.POSTGRES_HOST ?? ''
  if (!host || host.includes('supabase.co') || host.includes('supabase.com')) fail('host remoto')
  const db = new pg.Client({
    host,
    port: Number(process.env.POSTGRES_PORT ?? 5432),
    database: process.env.POSTGRES_DB ?? 'klieen',
    user: process.env.POSTGRES_USER_OWNER ?? 'klieen_owner',
    password: process.env.SERVICE_PASSWORD_64_OWNER || process.env.SERVICE_PASSWORD_OWNER,
  })
  await db.connect()
  return db
}

export type SessionOptions = {
  businessAccount?: boolean
  extraCookies?: Record<string, string>
}

export async function openSession(
  db: pg.Client,
  userId: string,
  businessId: string,
  { businessAccount = true, extraCookies = {} }: SessionOptions = {},
) {
  const sid = crypto.randomUUID()
  const exp = Math.floor(Date.now() / 1000) + 60 * 30
  const token = await signSessionToken({ sub: userId, sid, exp, biz: businessAccount })
  if (!token) fail('SESSION_SECRET ausente')
  await db.query(
    `INSERT INTO public.app_sessions (id, user_id, token_hash, expires_at)
     VALUES ($1, $2, $3, to_timestamp($4))`,
    [sid, userId, createHash('sha256').update(token).digest('hex'), exp],
  )
  const jar = globalThis as CookieJar
  jar.__klieenCookieJar = { ...extraCookies, klieen_session: token, active_business_id: businessId }
}

/** Usuário de ensaio; `businessAccount = false` para convidado/secretariado. */
export async function createOwner(db: pg.Client, email: string, name: string, businessAccount = true) {
  const res = await db.query<{ id: string }>(
    `WITH created AS (
       INSERT INTO auth.users (email, encrypted_password, email_confirmed_at, last_sign_in_at, role, aud)
       VALUES ($1, 'local', now(), now(), 'authenticated', 'authenticated')
       RETURNING id
     )
     INSERT INTO public.app_users (id, email, password_hash, full_name, is_business_account, email_confirmed_at)
     SELECT id, $1, 'local', $2, $3, now() FROM created
     RETURNING id`,
    [email, name, businessAccount],
  )
  const id = res.rows[0]?.id ?? fail(`${name} sem id`)
  await db.query(
    `INSERT INTO public.user_profiles (user_id, full_name, is_business_account) VALUES ($1, $2, $3)`,
    [id, name, businessAccount],
  )
  return id
}

export async function insertId(db: pg.Client, sql: string, params: unknown[], label: string) {
  const res = await db.query<{ id: string }>(sql, params)
  return res.rows[0]?.id ?? fail(`${label} sem id`)
}

export async function createLocation(db: pg.Client, businessId: string, name: string, isMain: boolean) {
  return insertId(
    db,
    `INSERT INTO public.business_locations (
       business_id, name, phone, address_street, address_number, address_city, address_state,
       latitude, longitude, is_main, is_active, setup_completed_at
     ) VALUES ($1, $2, '41999990000', 'Rua A', '10', 'Curitiba', 'PR', -25.4, -49.2, $3, true, now())
     RETURNING id`,
    [businessId, name, isMain],
    'unidade',
  )
}

export async function createBusinessWithMainLocation(db: pg.Client, ownerId: string, name: string, slug: string) {
  const businessId = await insertId(
    db,
    `INSERT INTO public.businesses (user_id, name, slug, phone, city, state, account_status)
     VALUES ($1, $2, $3, '41999990000', 'Curitiba', 'PR', 'active') RETURNING id`,
    [ownerId, name, slug],
    'negócio',
  )
  const locationId = await createLocation(db, businessId, `Unidade ${name}`, true)
  return { businessId, locationId }
}

export function createProfessional(db: pg.Client, businessId: string, name: string) {
  return insertId(
    db,
    `INSERT INTO public.business_professionals (
       business_id, name, profession, practice_areas, auto_accept_requests, is_active
     ) VALUES ($1, $2, 'Optometrista', '{optometria}', false, true)
     RETURNING id`,
    [businessId, name],
    name,
  )
}

/** Secretariado (professional_type temp) com acesso à agenda da unidade. */
export async function createSecretariado(
  db: pg.Client,
  businessId: string,
  userId: string,
  locationId: string,
  name: string,
) {
  const id = await insertId(
    db,
    `INSERT INTO public.business_professionals (
       business_id, name, profession, practice_areas, auto_accept_requests, is_active, professional_type, linked_user_id
     ) VALUES ($1, $2, 'Secretariado', '{}', false, true, 'temp', $3)
     RETURNING id`,
    [businessId, name, userId],
    name,
  )
  await db.query(
    `INSERT INTO public.professional_agenda_location_access (business_id, professional_id, location_id) VALUES ($1, $2, $3)`,
    [businessId, id, locationId],
  )
  return id
}

export async function cell<T>(db: pg.Client, sql: string, id: string): Promise<T | null> {
  const res = await db.query<{ v: T }>(sql, [id])
  return res.rows[0]?.v ?? null
}

/** CPF sintético com dígitos verificadores válidos (base derivada do seed do ensaio). */
export function syntheticCpf(seed: string): string {
  const base = seed.replace(/\D/g, '').padStart(9, '7').slice(-9)
  const digit = (digits: string) => {
    const sum = [...digits].reduce((acc, d, i) => acc + Number(d) * (digits.length + 1 - i), 0)
    const rest = (sum * 10) % 11
    return String(rest === 10 ? 0 : rest)
  }
  const first = digit(base)
  return `${base}${first}${digit(base + first)}`
}

export function form(entries: Record<string, string>) {
  const fd = new FormData()
  for (const [key, value] of Object.entries(entries)) fd.set(key, value)
  return fd
}

export function errorOf(result: ActionResult): string | null {
  return result && 'error' in result && result.error ? result.error : null
}

export type GuardSteps = {
  intruder: () => Promise<ActionResult>
  untouched: () => Promise<boolean>
  owner: () => Promise<ActionResult>
  applied: () => Promise<boolean>
}

/** Intruso recebe a mensagem exata e segura sem alterar o banco; depois o dono aplica com sucesso. */
export function makeGuardCase(asIntruder: () => Promise<void>, asOwner: () => Promise<void>) {
  return async (label: string, expected: string, steps: GuardSteps) => {
    await asIntruder()
    const message = errorOf(await steps.intruder()) ?? fail(`${label}: intruso conseguiu sucesso`)
    if (UNSAFE_ERROR.test(message)) fail(`${label}: erro inseguro "${message}"`)
    if (message !== expected) fail(`${label}: mensagem inesperada "${message}"`)
    if (!(await steps.untouched())) fail(`${label}: intruso alterou o banco`)
    await asOwner()
    const ownerError = errorOf(await steps.owner())
    if (ownerError) fail(`${label}: dono falhou: ${ownerError}`)
    if (!(await steps.applied())) fail(`${label}: banco não refletiu a ação do dono`)
    console.log(`${label}: intruso="${message}" dono=ok`)
  }
}

/** Captura erros logados pelo tradutor supabase-js → pg enquanto as actions rodam. */
export function captureTranslatorErrors() {
  const errors: string[] = []
  const originalError = console.error.bind(console)
  console.error = (...args: unknown[]) => {
    const line = args.map((item) => (item instanceof Error ? item.message : String(item))).join(' ')
    if (line.startsWith('Postgres query:') || line.startsWith('Postgres rpc:')) errors.push(line)
    originalError(...args)
  }
  return { errors, restore: () => { console.error = originalError } }
}

async function deleteRehearsal(db: pg.Client, userIds: string[], bizIds: string[]): Promise<string | null> {
  if (userIds.length === 0) return null
  await db.query('DELETE FROM auth.users WHERE id = ANY($1::uuid[])', [userIds])
  const left = await db.query<Record<string, number>>(
    `SELECT
       (SELECT count(*)::int FROM auth.users WHERE id = ANY($1::uuid[])) AS auth_users,
       (SELECT count(*)::int FROM public.app_users WHERE id = ANY($1::uuid[])) AS app_users,
       (SELECT count(*)::int FROM public.app_sessions WHERE user_id = ANY($1::uuid[])) AS sessions,
       (SELECT count(*)::int FROM public.businesses WHERE user_id = ANY($1::uuid[]) OR id = ANY($2::uuid[])) AS businesses,
       (SELECT count(*)::int FROM public.business_locations WHERE business_id = ANY($2::uuid[])) AS locations,
       (SELECT count(*)::int FROM public.business_services WHERE business_id = ANY($2::uuid[])) AS services,
       (SELECT count(*)::int FROM public.business_professionals WHERE business_id = ANY($2::uuid[])) AS professionals,
       (SELECT count(*)::int FROM public.business_schedule_blocks WHERE business_id = ANY($2::uuid[])) AS blocks,
       (SELECT count(*)::int FROM public.business_closed_dates WHERE business_id = ANY($2::uuid[])) AS closed_dates,
       (SELECT count(*)::int FROM public.booking_requests WHERE business_id = ANY($2::uuid[])) AS bookings,
       (SELECT count(*)::int FROM public.consultation_recalls WHERE business_id = ANY($2::uuid[])) AS recalls,
       (SELECT count(*)::int FROM public.business_patients WHERE business_id = ANY($2::uuid[])) AS patients,
       (SELECT count(*)::int FROM public.patient_identity_aliases WHERE business_id = ANY($2::uuid[])) AS aliases,
       (SELECT count(*)::int FROM public.manual_patients WHERE business_id = ANY($2::uuid[])) AS manual_patients`,
    [userIds, bizIds],
  )
  const row = left.rows[0]
  const remaining = row
    ? Object.entries(row).filter((entry) => Number(entry[1]) > 0).map((entry) => `${entry[0]}=${entry[1]}`)
    : ['leitura do resto falhou']
  if (remaining.length > 0) return `restou após DELETE auth.users: ${remaining.join(' ')}`
  console.log('ensaio apagado')
  return null
}

/** Apaga o ensaio, fecha conexões e relança a falha da action e/ou da limpeza. */
export async function finishRehearsal(db: pg.Client, userIds: string[], bizIds: string[], actionError: unknown) {
  let leftover: string | null = null
  try {
    leftover = await deleteRehearsal(db, userIds, bizIds)
  } catch (error) {
    leftover = error instanceof Error ? error.message : 'falha ao apagar o ensaio'
  } finally {
    await db.end()
    await getPool().end()
    await getAdminPool().end()
  }
  const actionMessage = actionError instanceof Error ? actionError.message : actionError ? 'falha' : null
  if (leftover && actionMessage) throw new Error(`${actionMessage}; ${leftover}`)
  if (leftover) throw new Error(leftover)
  if (actionMessage) throw new Error(actionMessage)
}

export function runSmoke(main: () => Promise<void>) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : 'falha')
    process.exit(1)
  })
}
