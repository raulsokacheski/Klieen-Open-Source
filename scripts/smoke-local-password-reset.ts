/**
 * Forgot-password local: gera token + action_link sem SMTP.
 * Consome o token e limpa o ensaio.
 *
 * node --experimental-transform-types --import ./scripts/register-local-ts.mjs scripts/smoke-local-password-reset.ts
 */
import { createHash, randomBytes } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import pg from 'pg'

import { isSafeLocalPasswordResetLink } from '../src/lib/auth/dev-email.ts'
import { consumePasswordResetToken } from '../src/lib/auth/password-reset.ts'
import { createPgAuth } from '../src/lib/db/pg-auth.ts'
import { getAdminPool, getPool } from '../src/lib/db/client.ts'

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

async function main() {
  loadEnvLocal()
  // Smoke força modo log mesmo se NODE_ENV=production no shell.
  process.env.KLIEEN_EMAIL_MODE = 'log'

  const host = process.env.POSTGRES_HOST ?? ''
  if (!host || host.includes('supabase.co') || host.includes('supabase.com')) fail('host remoto')

  const stamp = Date.now().toString(36)
  const email = `reset-${stamp}@klieen.local`
  const passwordHash = createHash('sha256').update(`pw-${stamp}`).digest('hex')

  const db = new pg.Client({
    host,
    port: Number(process.env.POSTGRES_PORT ?? 5432),
    database: process.env.POSTGRES_DB ?? 'klieen',
    user: process.env.POSTGRES_USER_OWNER ?? 'klieen_owner',
    password: process.env.SERVICE_PASSWORD_64_OWNER || process.env.SERVICE_PASSWORD_OWNER,
  })
  await db.connect()

  let userId: string | null = null
  try {
    const created = await db.query<{ id: string }>(
      `WITH created AS (
         INSERT INTO auth.users (email, encrypted_password, email_confirmed_at, role, aud)
         VALUES ($1, $2, now(), 'authenticated', 'authenticated')
         RETURNING id
       ),
       app_row AS (
         INSERT INTO public.app_users (id, email, password_hash, full_name, is_business_account, email_confirmed_at)
         SELECT id, $1, $2, 'Reset Smoke', true, now() FROM created
         RETURNING id
       )
       INSERT INTO public.user_profiles (user_id, full_name, is_business_account)
       SELECT id, 'Reset Smoke', true FROM app_row
       RETURNING user_id AS id`,
      [email, passwordHash],
    )
    userId = created.rows[0]?.id ?? null
    if (!userId) fail('cadastro de smoke falhou')

    const auth = createPgAuth({ userId: null, email: null, accessToken: null })
    const { data, error } = await auth.resetPasswordForEmail(email)
    if (error) fail(error.message)
    const actionLink = (data as { action_link?: string } | null)?.action_link
    if (!actionLink || !isSafeLocalPasswordResetLink(actionLink)) {
      fail(`action_link inválido: ${actionLink ?? '(vazio)'}`)
    }

    const pending = await db.query<{ has_token: boolean }>(
      `SELECT password_reset_token_hash IS NOT NULL AS has_token
         FROM public.app_users WHERE id = $1`,
      [userId],
    )
    if (!pending.rows[0]?.has_token) fail('token de reset não gravado')

    const token = actionLink.slice('/auth/local-reset?token='.length)
    const consumed = await consumePasswordResetToken(token)
    if (!consumed || consumed.id !== userId) fail('consumo do token falhou')

    const cleared = await db.query<{ has_token: boolean }>(
      `SELECT password_reset_token_hash IS NOT NULL AS has_token
         FROM public.app_users WHERE id = $1`,
      [userId],
    )
    if (cleared.rows[0]?.has_token) fail('token não foi limpo após consumo')

    // Segundo consumo deve falhar (one-shot).
    const again = await consumePasswordResetToken(token)
    if (again) fail('token reutilizável — deveria ser one-shot')

    // E-mail inexistente: sem erro e sem link (não vaza existência).
    const missing = await auth.resetPasswordForEmail(`missing-${randomBytes(4).toString('hex')}@klieen.local`)
    if (missing.error) fail(missing.error.message)
    if ((missing.data as { action_link?: string } | null)?.action_link) {
      fail('e-mail inexistente não deve devolver action_link')
    }

    console.log(`action_link=${actionLink}`)
    console.log('smoke-local-password-reset ok')
  } finally {
    if (userId) {
      await db.query('DELETE FROM auth.users WHERE id = $1', [userId])
    }
    await db.end()
    await getPool().end()
    await getAdminPool().end()
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
})
