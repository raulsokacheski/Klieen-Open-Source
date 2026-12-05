/**
 * Aplica db/schema/*.sql com o dono, em ordem de nome.
 * Arquivo já registrado em app_schema_migrations não roda de novo.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const SCHEMA_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'db', 'schema')
const FILE_NAME = /^\d{3}_[a-z0-9_]+\.sql$/

export async function applySchema(client) {
  if (!fs.existsSync(SCHEMA_DIR)) {
    throw new Error(`Pasta de schema ausente: ${SCHEMA_DIR}`)
  }

  await client.query(`
    CREATE TABLE IF NOT EXISTS public.app_schema_migrations (
      filename text PRIMARY KEY,
      applied_at timestamptz NOT NULL DEFAULT now()
    )
  `)
  await client.query('REVOKE ALL ON TABLE public.app_schema_migrations FROM klieen_app')

  const files = fs
    .readdirSync(SCHEMA_DIR)
    .filter((name) => FILE_NAME.test(name))
    .sort()

  let applied = 0
  for (const filename of files) {
    const seen = await client.query(
      'SELECT 1 FROM public.app_schema_migrations WHERE filename = $1',
      [filename],
    )
    if (seen.rowCount > 0) continue

    const sql = fs.readFileSync(path.join(SCHEMA_DIR, filename), 'utf8')
    await client.query('BEGIN')
    try {
      await client.query(sql)
      await client.query('INSERT INTO public.app_schema_migrations (filename) VALUES ($1)', [filename])
      await client.query('COMMIT')
      applied += 1
    } catch (error) {
      await client.query('ROLLBACK')
      throw error
    }
  }

  return { files: files.length, applied }
}
