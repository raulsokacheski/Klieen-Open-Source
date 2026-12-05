/**
 * MFA TOTP local: enroll → challenge → verify → listFactors (verified) → unenroll.
 * Sem SMTP; secret cifrado com PROFILE_ENCRYPTION_KEY.
 *
 * node --experimental-transform-types --import ./scripts/register-local-ts.mjs scripts/smoke-local-mfa-totp.ts
 */
import { createHash, randomBytes } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import * as OTPAuth from 'otpauth'
import pg from 'pg'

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

function currentTotpCode(secretBase32: string): string {
  const totp = new OTPAuth.TOTP({
    issuer: 'Klieen',
    label: 'smoke',
    algorithm: 'SHA1',
    digits: 6,
    period: 30,
    secret: OTPAuth.Secret.fromBase32(secretBase32),
  })
  return totp.generate()
}

async function main() {
  loadEnvLocal()
  if (!process.env.PROFILE_ENCRYPTION_KEY?.trim()) {
    process.env.PROFILE_ENCRYPTION_KEY = randomBytes(32).toString('hex')
  }

  const host = process.env.POSTGRES_HOST ?? ''
  if (!host || host.includes('supabase.co') || host.includes('supabase.com')) fail('host remoto')

  const stamp = Date.now().toString(36)
  const email = `mfa-totp-${stamp}@klieen.local`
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
         SELECT id, $1, $2, 'MFA TOTP Smoke', true, now() FROM created
         RETURNING id
       )
       INSERT INTO public.user_profiles (user_id, full_name, is_business_account)
       SELECT id, 'MFA TOTP Smoke', true FROM app_row
       RETURNING user_id AS id`,
      [email, passwordHash],
    )
    userId = created.rows[0]?.id ?? null
    if (!userId) fail('cadastro de smoke falhou')

    const auth = createPgAuth({ userId, email, accessToken: null })

    const enrolled = await auth.mfa.enroll({
      factorType: 'totp',
      friendlyName: 'Smoke autenticador',
    })
    if (enrolled.error || !enrolled.data?.totp?.secret) {
      fail(enrolled.error?.message ?? 'enroll falhou')
    }
    const factorId = enrolled.data.id
    const secret = enrolled.data.totp.secret
    if (!enrolled.data.totp.qr_code?.startsWith('data:image/')) {
      fail('qr_code inválido')
    }

    const pending = await auth.mfa.listFactors()
    if (pending.error) fail(pending.error.message)
    const pendingFactor = pending.data.all.find((f) => f.id === factorId)
    if (!pendingFactor || pendingFactor.status !== 'unverified') {
      fail('factor deveria estar unverified em all')
    }
    if (pending.data.totp.some((f) => f.id === factorId)) {
      fail('totp (verified-only) não deveria listar unverified')
    }

    const challenge = await auth.mfa.challenge({ factorId })
    if (challenge.error || !challenge.data?.id) {
      fail(challenge.error?.message ?? 'challenge falhou')
    }

    const code = currentTotpCode(secret)
    const verified = await auth.mfa.verify({
      factorId,
      challengeId: challenge.data.id,
      code,
    })
    if (verified.error) fail(verified.error.message)

    const listed = await auth.mfa.listFactors()
    if (listed.error) fail(listed.error.message)
    const verifiedFactor = listed.data.totp.find((f) => f.id === factorId)
    if (!verifiedFactor || verifiedFactor.status !== 'verified') {
      fail('listFactors.totp deveria mostrar factor verified')
    }

    const aal = await auth.mfa.getAuthenticatorAssuranceLevel()
    if (aal.error) fail(aal.error.message)
    if (aal.data?.currentLevel !== 'aal1' || aal.data?.nextLevel !== 'aal2') {
      fail(
        `após verify sem sessão: esperado aal1/aal2, got ${aal.data?.currentLevel}/${aal.data?.nextLevel}`,
      )
    }

    const removed = await auth.mfa.unenroll({ factorId })
    if (removed.error) fail(removed.error.message)

    const after = await auth.mfa.listFactors()
    if (after.error) fail(after.error.message)
    if (after.data.all.some((f) => f.id === factorId) || after.data.totp.length > 0) {
      fail('factor deveria ter sido removido')
    }

    const aalGone = await auth.mfa.getAuthenticatorAssuranceLevel()
    if (aalGone.data?.nextLevel === 'aal2') {
      fail('sem factor verified, nextLevel não deve ser aal2')
    }

    console.log(`factorId=${factorId}`)
    console.log('smoke-local-mfa-totp ok')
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
