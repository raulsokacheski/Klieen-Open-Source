/**
 * Aplica db/migrations num Postgres nosso.
 * Tira extensão que só existe no Supabase, cria auth/storage mínimos
 * e o papel authenticated para o RLS existente valer com auth.uid().
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const MIGRATIONS = path.join(ROOT, 'db', 'migrations')

function transformSql(sql) {
  return sql
    .replace(/CREATE EXTENSION IF NOT EXISTS "pg_net"[\s\S]*?;/g, '')
    .replace(/CREATE EXTENSION IF NOT EXISTS "pg_graphql"[\s\S]*?;/g, '')
    .replace(/CREATE EXTENSION IF NOT EXISTS "pg_stat_statements"[\s\S]*?;/g, '')
    .replace(/CREATE EXTENSION IF NOT EXISTS "supabase_vault"[\s\S]*?;/g, '')
    .replace(
      /SELECT pg_catalog\.set_config\('search_path', '', false\);/g,
      "SELECT pg_catalog.set_config('search_path', 'public, extensions', false);",
    )
    .replace(/ALTER PUBLICATION "supabase_realtime" OWNER TO "postgres";/g, '')
}

async function ensureRole(client, name, extra = '') {
  await client.query(
    `DO $$ BEGIN
       CREATE ROLE ${name} NOLOGIN ${extra};
     EXCEPTION WHEN duplicate_object THEN NULL;
     END $$`,
  )
}

async function preparePlatform(client) {
  await ensureRole(client, 'anon')
  await ensureRole(client, 'authenticated')
  await ensureRole(client, 'service_role', 'BYPASSRLS')
  await ensureRole(client, 'postgres')
  await client.query('CREATE SCHEMA IF NOT EXISTS extensions')
  await client.query('CREATE SCHEMA IF NOT EXISTS auth')
  await client.query('CREATE SCHEMA IF NOT EXISTS storage')
  await client.query('CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions')
  await client.query('CREATE EXTENSION IF NOT EXISTS "uuid-ossp" WITH SCHEMA extensions')
  await client.query(`
    CREATE TABLE IF NOT EXISTS auth.users (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      aud text,
      role text,
      email text,
      encrypted_password text,
      email_confirmed_at timestamptz,
      invited_at timestamptz,
      confirmation_token text,
      recovery_token text,
      email_change text,
      raw_app_meta_data jsonb NOT NULL DEFAULT '{}'::jsonb,
      raw_user_meta_data jsonb NOT NULL DEFAULT '{}'::jsonb,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now(),
      phone text,
      last_sign_in_at timestamptz,
      banned_until timestamptz,
      deleted_at timestamptz,
      is_sso_user boolean NOT NULL DEFAULT false,
      is_anonymous boolean NOT NULL DEFAULT false
    )
  `)
  await client.query(`
    CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid
    LANGUAGE sql STABLE AS $$
      SELECT NULLIF(current_setting('app.user_id', true), '')::uuid
    $$
  `)
  await client.query(`
    CREATE OR REPLACE FUNCTION auth.jwt() RETURNS jsonb
    LANGUAGE sql STABLE AS $$
      SELECT jsonb_build_object(
        'sub', auth.uid(),
        'role', current_setting('app.role', true),
        'email', current_setting('app.user_email', true)
      )
    $$
  `)
  await client.query(`
    CREATE OR REPLACE FUNCTION auth.role() RETURNS text
    LANGUAGE sql STABLE AS $$
      SELECT COALESCE(NULLIF(current_setting('app.role', true), ''), 'anon')
    $$
  `)
  await client.query('GRANT EXECUTE ON FUNCTION auth.uid() TO anon, authenticated, klieen_app')
  await client.query('GRANT EXECUTE ON FUNCTION auth.jwt() TO anon, authenticated, klieen_app')
  await client.query('GRANT EXECUTE ON FUNCTION auth.role() TO anon, authenticated, klieen_app')
  await client.query(`
    CREATE TABLE IF NOT EXISTS storage.buckets (
      id text PRIMARY KEY,
      name text NOT NULL,
      public boolean NOT NULL DEFAULT false,
      file_size_limit bigint,
      allowed_mime_types text[]
    )
  `)
  await client.query(`
    CREATE TABLE IF NOT EXISTS storage.objects (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      bucket_id text REFERENCES storage.buckets (id),
      name text,
      owner uuid,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now(),
      metadata jsonb
    )
  `)
  await client.query(`
    CREATE OR REPLACE FUNCTION storage.foldername(name text) RETURNS text[]
    LANGUAGE sql IMMUTABLE AS $$
      SELECT string_to_array(COALESCE(name, ''), '/')
    $$
  `)
  await client.query('GRANT USAGE ON SCHEMA storage TO anon, authenticated, klieen_app')
  await client.query('GRANT SELECT, INSERT, UPDATE, DELETE ON storage.objects TO authenticated')
  await client.query('GRANT SELECT ON storage.buckets TO anon, authenticated')
  await client.query('ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY')
  await client.query('ALTER TABLE storage.buckets ENABLE ROW LEVEL SECURITY')
}

async function ensureAppIdentity(client) {
  await client.query(`
    CREATE TABLE IF NOT EXISTS public.app_users (
      id uuid PRIMARY KEY REFERENCES auth.users (id) ON DELETE CASCADE,
      email text NOT NULL,
      password_hash text,
      email_confirmed_at timestamptz,
      full_name text,
      phone text,
      is_business_account boolean NOT NULL DEFAULT false,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now()
    )
  `)
  await client.query(`
    CREATE UNIQUE INDEX IF NOT EXISTS app_users_email_lower_idx
      ON public.app_users (lower(email))
  `)
  await client.query(`
    CREATE TABLE IF NOT EXISTS public.app_sessions (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id uuid NOT NULL REFERENCES public.app_users (id) ON DELETE CASCADE,
      token_hash text NOT NULL,
      expires_at timestamptz NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now()
    )
  `)
  await client.query(`
    CREATE UNIQUE INDEX IF NOT EXISTS app_sessions_token_hash_idx
      ON public.app_sessions (token_hash)
  `)
  await client.query(`
    ALTER TABLE public.app_users
      ADD COLUMN IF NOT EXISTS password_reset_token_hash text,
      ADD COLUMN IF NOT EXISTS password_reset_expires_at timestamptz,
      ADD COLUMN IF NOT EXISTS email_confirm_token_hash text,
      ADD COLUMN IF NOT EXISTS email_confirm_expires_at timestamptz,
      ADD COLUMN IF NOT EXISTS invite_token_hash text,
      ADD COLUMN IF NOT EXISTS invite_token_expires_at timestamptz
  `)
  await client.query('GRANT SELECT, INSERT, UPDATE, DELETE ON public.app_users TO klieen_app')
  await client.query('GRANT SELECT, INSERT, UPDATE, DELETE ON public.app_sessions TO klieen_app')
  await client.query('ALTER TABLE public.app_users DISABLE ROW LEVEL SECURITY')
  await client.query('ALTER TABLE public.app_sessions DISABLE ROW LEVEL SECURITY')
}

async function finishGrants(client) {
  await client.query('GRANT USAGE ON SCHEMA auth TO anon, authenticated, klieen_app')
  await client.query('GRANT USAGE ON SCHEMA extensions TO anon, authenticated, klieen_app')
  await client.query('GRANT USAGE ON SCHEMA public TO anon, authenticated, klieen_app')
  await client.query('GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated')
  await client.query('GRANT SELECT ON ALL TABLES IN SCHEMA public TO anon')
  await client.query('REVOKE ALL ON TABLE public.app_users FROM anon')
  await client.query('REVOKE ALL ON TABLE public.app_sessions FROM anon')
  await client.query('REVOKE ALL ON TABLE public.app_schema_migrations FROM anon')
  await client.query('REVOKE ALL ON TABLE public.app_user_totp_factors FROM anon').catch(() => undefined)
  await client.query('REVOKE ALL ON TABLE public.app_user_totp_challenges FROM anon').catch(() => undefined)

  await client.query('GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated')
  await client.query('GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO authenticated')
  // Postgres 16+: o membro não herda privilégio se INHERIT não vier no GRANT.
  // O Next entra com SET ROLE. Herdar authenticated aqui faria o query() cru
  // enxergar tabela sem RLS.
  await client.query('GRANT anon TO klieen_app WITH INHERIT FALSE, SET TRUE')
  await client.query('GRANT authenticated TO klieen_app WITH INHERIT FALSE, SET TRUE')
  await client.query('ALTER ROLE klieen_app INHERIT')
}

export async function installFullSchema(client) {
  const profiles = await client.query(
    `SELECT 1
       FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = 'user_profiles'`,
  )
  if (profiles.rowCount === 0) {
    await client.query('DROP SCHEMA IF EXISTS public CASCADE')
    await client.query('CREATE SCHEMA public')
    await client.query('GRANT ALL ON SCHEMA public TO CURRENT_USER')
    await client.query('GRANT USAGE ON SCHEMA public TO klieen_app')
  }

  await preparePlatform(client)
  // app_users precisa existir antes das migrations: a 387 referencia public.app_users.
  // No banco novo (ou após DROP SCHEMA public) essa tabela só nascia no fim do install.
  await ensureAppIdentity(client)
  await client.query(`
    CREATE TABLE IF NOT EXISTS public.app_schema_migrations (
      filename text PRIMARY KEY,
      applied_at timestamptz NOT NULL DEFAULT now()
    )
  `)

  const files = fs
    .readdirSync(MIGRATIONS)
    .filter((name) => name.endsWith('.sql'))
    .sort()

  let applied = 0
  for (const filename of files) {
    const seen = await client.query(
      'SELECT 1 FROM public.app_schema_migrations WHERE filename = $1',
      [filename],
    )
    if (seen.rowCount > 0) continue
    const sql = transformSql(fs.readFileSync(path.join(MIGRATIONS, filename), 'utf8'))
    await client.query('BEGIN')
    try {
      await client.query(sql)
      await client.query('INSERT INTO public.app_schema_migrations (filename) VALUES ($1)', [filename])
      await client.query('COMMIT')
      await client.query(`SELECT set_config('search_path', 'public', false)`)
      applied += 1
      console.log(`schema: ${filename}`)
    } catch (error) {
      await client.query('ROLLBACK')
      await client.query(`SELECT set_config('search_path', 'public', false)`).catch(() => undefined)
      const message = error instanceof Error ? error.message : 'falha'
      throw new Error(`${filename}: ${message}`)
    }
  }

  await finishGrants(client)
  await ensureAppIdentity(client)
  return { files: files.length, applied }
}
