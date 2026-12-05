/**
 * Cria o role klieen_app e aplica db/migrations no boot do Next.
 * Roda com o dono (klieen_owner). Não copia dado do Supabase.
 * Sem bind no container do Postgres: no Coolify um arquivo montado vira diretório.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import pg from 'pg'
import { installFullSchema } from './install-full-schema.mjs'

function loadEnvLocal() {
  const file = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '.env.local')
  if (!fs.existsSync(file)) return
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    const eq = trimmed.indexOf('=')
    if (eq < 1) continue
    const key = trimmed.slice(0, eq).trim()
    let value = trimmed.slice(eq + 1).trim()
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1)
    }
    if (process.env[key] === undefined) process.env[key] = value
  }
}

const APP_ROLE = 'klieen_app'

function adminConfig() {
  const password = process.env.SERVICE_PASSWORD_64_OWNER || process.env.SERVICE_PASSWORD_OWNER
  const host = process.env.POSTGRES_HOST
  if (host && password) {
    return {
      host,
      port: Number(process.env.POSTGRES_PORT ?? 5432),
      database: process.env.POSTGRES_DB ?? 'klieen',
      user: process.env.POSTGRES_USER_OWNER ?? 'klieen_owner',
      password,
    }
  }

  const raw = process.env.DATABASE_ADMIN_URL
  if (!raw) return null
  const url = new URL(raw)
  return {
    host: url.hostname,
    port: Number(url.port || 5432),
    database: url.pathname.replace(/^\//, '') || 'klieen',
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
  }
}

function assertNotSupabase(host) {
  if (host.includes('supabase.co') || host.includes('supabase.com')) {
    throw new Error('bootstrap-db recusa host do Supabase')
  }
}

async function connectAdmin(config) {
  let lastError = null
  for (let attempt = 1; attempt <= 30; attempt += 1) {
    // Novo Client por tentativa: após connect() falhar o pg.Client não pode ser reutilizado.
    const client = new pg.Client({ ...config, connectionTimeoutMillis: 5000 })
    try {
      await client.connect()
      return client
    } catch (error) {
      lastError = error
      try {
        await client.end()
      } catch {
        // ignora falha ao fechar cliente que nunca conectou
      }
      if (attempt < 30) {
        await new Promise((resolve) => setTimeout(resolve, 1000))
      }
    }
  }
  const detail =
    lastError instanceof Error
      ? lastError.message
      : typeof lastError === 'string'
        ? lastError
        : 'desconhecido'
  throw new Error(`Postgres indisponível após 30 tentativas: ${detail}`, {
    cause: lastError ?? undefined,
  })
}

async function ensureAppRole(client, ownerRole, appPassword) {
  const existing = await client.query('SELECT 1 FROM pg_roles WHERE rolname = $1', [APP_ROLE])
  if (existing.rowCount === 0) {
    await client.query(`CREATE ROLE ${APP_ROLE} LOGIN`)
  }

  const { rows } = await client.query(
    `SELECT format(
       'ALTER ROLE ${APP_ROLE} WITH LOGIN PASSWORD %L NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS NOINHERIT CONNECTION LIMIT 20',
       $1::text
     ) AS stmt`,
    [appPassword],
  )
  await client.query(rows[0].stmt)

  const database = process.env.POSTGRES_DB ?? 'klieen'
  await client.query(`GRANT CONNECT ON DATABASE ${quoteIdent(database)} TO ${APP_ROLE}`)
  await client.query(`GRANT USAGE ON SCHEMA public TO ${APP_ROLE}`)
  await client.query(`ALTER ROLE ${APP_ROLE} SET search_path TO public`)
  const owner = quoteIdent(ownerRole)
  await client.query(
    `ALTER DEFAULT PRIVILEGES FOR ROLE ${owner} IN SCHEMA public
       GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO ${APP_ROLE}`,
  )
  await client.query(
    `ALTER DEFAULT PRIVILEGES FOR ROLE ${owner} IN SCHEMA public
       GRANT USAGE, SELECT ON SEQUENCES TO ${APP_ROLE}`,
  )
}

function quoteIdent(name) {
  if (!/^[a-z_][a-z0-9_]*$/.test(name)) {
    throw new Error('Nome de banco inválido')
  }
  return name
}

async function assertAppRole(client) {
  const { rows } = await client.query(
    `SELECT rolsuper, rolbypassrls, rolcanlogin
       FROM pg_roles
      WHERE rolname = $1`,
    [APP_ROLE],
  )
  const role = rows[0]
  if (!role?.rolcanlogin || role.rolsuper || role.rolbypassrls) {
    throw new Error('klieen_app ficou com privilégio acima do combinado')
  }
}

async function assertAppLogin(admin, appPassword) {
  const app = new pg.Client({
    host: admin.host,
    port: admin.port,
    database: admin.database,
    user: APP_ROLE,
    password: appPassword,
    connectionTimeoutMillis: 5000,
  })
  await app.connect()
  try {
    await app.query('SELECT current_user AS role')
    await app.query('SELECT count(*)::int AS users FROM public.app_users')
  } finally {
    await app.end()
  }
}

async function main() {
  loadEnvLocal()
  const admin = adminConfig()
  const appPassword = process.env.SERVICE_PASSWORD_64_APP || process.env.SERVICE_PASSWORD_APP
  if (!admin?.password || !appPassword) {
    throw new Error('Defina SERVICE_PASSWORD_64_OWNER e SERVICE_PASSWORD_64_APP')
  }
  assertNotSupabase(admin.host)

  const client = await connectAdmin(admin)
  let schema = { files: 0, applied: 0 }
  try {
    await ensureAppRole(client, admin.user, appPassword)
    await assertAppRole(client)
    schema = await installFullSchema(client)
  } finally {
    await client.end()
  }

  await assertAppLogin(admin, appPassword)
  console.log(
    `bootstrap-db: role klieen_app pronto, schema ${schema.applied} novo(s) de ${schema.files}`,
  )
}

main().catch((error) => {
  console.error('bootstrap-db:', error instanceof Error ? error.message : 'falha')
  process.exit(1)
})
