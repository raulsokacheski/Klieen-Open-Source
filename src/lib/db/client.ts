import 'server-only'

import { Pool, type QueryResultRow } from 'pg'

type PgGlobal = typeof globalThis & { klieenPool?: Pool; klieenAdminPool?: Pool }

function ownerConfig() {
  const password = process.env.SERVICE_PASSWORD_64_OWNER || process.env.SERVICE_PASSWORD_OWNER
  const host = process.env.POSTGRES_HOST
  if (!host || !password) return null
  return {
    host,
    port: Number(process.env.POSTGRES_PORT ?? 5432),
    database: process.env.POSTGRES_DB ?? 'klieen',
    user: process.env.POSTGRES_USER_OWNER ?? 'klieen_owner',
    password,
    max: 3,
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 5_000,
    application_name: 'klieen-admin',
    statement_timeout: 30_000,
  }
}

function poolConfig() {
  const password = process.env.SERVICE_PASSWORD_64_APP || process.env.SERVICE_PASSWORD_APP
  const host = process.env.POSTGRES_HOST
  const base = {
    max: 10,
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 5_000,
    application_name: 'klieen',
    statement_timeout: 30_000,
  }

  if (host && password) {
    return {
      ...base,
      host,
      port: Number(process.env.POSTGRES_PORT ?? 5432),
      database: process.env.POSTGRES_DB ?? 'klieen',
      user: process.env.POSTGRES_USER_APP ?? 'klieen_app',
      password,
    }
  }

  const connectionString = process.env.DATABASE_URL
  if (!connectionString) {
    throw new Error('DATABASE_URL não configurada')
  }
  if (connectionString.includes('supabase.co') || connectionString.includes('supabase.com')) {
    throw new Error('DATABASE_URL aponta para o Supabase')
  }
  return { ...base, connectionString }
}

export function getPool(): Pool {
  const g = globalThis as PgGlobal
  if (!g.klieenPool) {
    g.klieenPool = new Pool(poolConfig())
    g.klieenPool.on('error', (error) => {
      console.error('Postgres:', error.message)
    })
  }
  return g.klieenPool
}

export function getAdminPool(): Pool {
  const g = globalThis as PgGlobal
  if (!g.klieenAdminPool) {
    const config = ownerConfig()
    if (!config) throw new Error('DATABASE_ADMIN_URL não configurada')
    g.klieenAdminPool = new Pool(config)
    g.klieenAdminPool.on('error', (error) => {
      console.error('Postgres admin:', error.message)
    })
  }
  return g.klieenAdminPool
}

export async function query<T extends QueryResultRow>(
  text: string,
  params: readonly unknown[] = [],
): Promise<T[]> {
  const result = await getPool().query<T>(text, params as unknown[])
  return result.rows
}

/** Dono do banco, no servidor. Equivale ao service role: ignora RLS. */
export async function queryAdmin<T extends QueryResultRow>(
  text: string,
  params: readonly unknown[] = [],
): Promise<T[]> {
  const result = await getAdminPool().query<T>(text, params as unknown[])
  return result.rows
}
