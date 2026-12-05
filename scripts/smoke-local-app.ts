/**
 * Confere cadastro, RLS e o select aninhado do painel no Postgres local.
 * Não imprime senha nem URL.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import pg from 'pg'
import { buildRowExpr, parseSelectList, type ForeignKey } from '../src/lib/db/pg-postgrest'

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

loadEnvLocal()

const email = `smoke-${Date.now()}@klieen.local`
const owner = new pg.Client({
  host: process.env.POSTGRES_HOST,
  port: Number(process.env.POSTGRES_PORT ?? 5432),
  database: process.env.POSTGRES_DB ?? 'klieen',
  user: process.env.POSTGRES_USER_OWNER ?? 'klieen_owner',
  password: process.env.SERVICE_PASSWORD_64_OWNER || process.env.SERVICE_PASSWORD_OWNER,
})
const app = new pg.Client({
  host: process.env.POSTGRES_HOST,
  port: Number(process.env.POSTGRES_PORT ?? 5432),
  database: process.env.POSTGRES_DB ?? 'klieen',
  user: process.env.POSTGRES_USER_APP ?? 'klieen_app',
  password: process.env.SERVICE_PASSWORD_64_APP || process.env.SERVICE_PASSWORD_APP,
})

async function main() {
await owner.connect()
await app.connect()
await owner.query(`DELETE FROM auth.users WHERE email LIKE 'smoke-%@klieen.local'`)

const created = await owner.query<{ id: string }>(
  `WITH created AS (
     INSERT INTO auth.users (email, encrypted_password, email_confirmed_at, role, aud)
     VALUES ($1, 'hash', now(), 'authenticated', 'authenticated')
     RETURNING id
   ),
   app_row AS (
     INSERT INTO public.app_users (id, email, password_hash, full_name, is_business_account, email_confirmed_at)
     SELECT id, $1, 'hash', 'Smoke', true, now() FROM created
     RETURNING id
   )
   INSERT INTO public.user_profiles (user_id, full_name, is_business_account)
   SELECT id, 'Smoke', true FROM app_row
   RETURNING user_id AS id`,
  [email],
)
const userId = created.rows[0]?.id
if (!userId) throw new Error('cadastro de smoke falhou')

await owner.query(
  `INSERT INTO public.businesses (user_id, name, slug) VALUES ($1, 'Clinica Smoke', $2)`,
  [userId, `clinica-smoke-${userId.slice(0, 8)}`],
)

const fkRows = await owner.query<{
  from_table: string
  from_col: string
  to_table: string
  to_col: string
  from_unique: boolean
}>(`
  SELECT cl.relname AS from_table,
         a.attname AS from_col,
         cr.relname AS to_table,
         af.attname AS to_col,
         EXISTS (
           SELECT 1 FROM pg_index i
            WHERE i.indrelid = cl.oid AND i.indisunique AND i.indnkeyatts = 1
              AND a.attnum = i.indkey[0]
         ) AS from_unique
    FROM pg_constraint c
    JOIN pg_class cl ON cl.oid = c.conrelid
    JOIN pg_class cr ON cr.oid = c.confrelid
    JOIN pg_namespace n ON n.oid = cl.relnamespace
    JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = c.conkey[1]
    JOIN pg_attribute af ON af.attrelid = c.confrelid AND af.attnum = c.confkey[1]
   WHERE c.contype = 'f' AND n.nspname = 'public' AND cardinality(c.conkey) = 1
`)
const fks: ForeignKey[] = fkRows.rows.map((row) => ({
  fromTable: row.from_table,
  fromCol: row.from_col,
  toTable: row.to_table,
  toCol: row.to_col,
  fromUnique: row.from_unique,
}))

const fields = parseSelectList(`
  id, name, slug,
  business_subscriptions (
    expires_at,
    plan:subscription_plans (slug, name)
  )
`)
const built = buildRowExpr('businesses', 't', fields, fks)
const sql = `SELECT ${built.expr} AS row FROM public.businesses t WHERE t.user_id = $1`

await app.query('BEGIN')
await app.query(`SELECT set_config('app.user_id', $1, true)`, [userId])
await app.query(`SELECT set_config('app.role', 'authenticated', true)`)
await app.query('SET LOCAL ROLE authenticated')
const uid = await app.query<{ uid: string }>('SELECT auth.uid() AS uid')
const selected = await app.query(sql, [userId])
await app.query('ROLLBACK')

if (uid.rows[0]?.uid !== userId) throw new Error('auth.uid não leu app.user_id')
const row = selected.rows[0]?.row as { name?: string; business_subscriptions?: unknown }
if (row?.name !== 'Clinica Smoke') throw new Error('select do painel não devolveu o negócio')
if (!('business_subscriptions' in (row ?? {}))) throw new Error('embed de assinatura ausente')

await owner.query('DELETE FROM auth.users WHERE id = $1', [userId])
await owner.end()
await app.end()
console.log('smoke-local-app ok')
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : 'falha')
  process.exit(1)
})
