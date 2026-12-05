/**
 * MFA e-mail OTP stub (modo log): gera código, grava hash+expiry, verify → grant + aal2.
 * UI real: e-mail pode ser método único (email_mfa_enabled sem TOTP) ou fallback com TOTP.
 * Este smoke cobre o caminho e-mail-only + elevação aal2 (mesmo pós-verify da action web).
 *
 * node --experimental-transform-types --import ./scripts/register-local-ts.mjs scripts/smoke-local-mfa-email-otp.ts
 */
import { createHash, randomBytes } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import pg from 'pg'

import { elevateSessionTokenToAal2, issueAppSession } from '../src/lib/auth/app-session-store.ts'
import { hashMfaEmailOtp } from '../src/lib/auth/mfa-fallback.ts'
import {
  completeLoginWithEmailOtp,
  sendLoginEmailOtpForUser,
} from '../src/lib/auth/mfa-login-fallback.ts'
import { sessionPayloadAal, verifySessionToken } from '../src/lib/auth/session-token.ts'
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
  process.env.KLIEEN_EMAIL_MODE = 'log'
  if (!process.env.SESSION_SECRET?.trim()) {
    process.env.SESSION_SECRET = randomBytes(32).toString('hex')
  }
  if (!process.env.MFA_BACKUP_CODE_PEPPER?.trim()) {
    process.env.MFA_BACKUP_CODE_PEPPER = process.env.SESSION_SECRET
  }
  if (!process.env.MFA_GRANT_PEPPER?.trim()) {
    process.env.MFA_GRANT_PEPPER = process.env.SESSION_SECRET
  }

  const host = process.env.POSTGRES_HOST ?? ''
  if (!host || host.includes('supabase.co') || host.includes('supabase.com')) fail('host remoto')

  const stamp = Date.now().toString(36)
  const email = `mfa-email-otp-${stamp}@klieen.local`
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
         SELECT id, $1, $2, 'MFA Email OTP Smoke', true, now() FROM created
         RETURNING id
       ),
       profile AS (
         INSERT INTO public.user_profiles (user_id, full_name, is_business_account)
         SELECT id, 'MFA Email OTP Smoke', true FROM app_row
         RETURNING user_id AS id
       )
       INSERT INTO public.user_mfa_settings (user_id, email_mfa_enabled, mfa_method)
       SELECT id, true, 'email' FROM profile
       RETURNING user_id AS id`,
      [email, passwordHash],
    )
    userId = created.rows[0]?.id ?? null
    if (!userId) fail('cadastro de smoke falhou')

    const issued = await issueAppSession(userId, true, { aal: 'aal1' })
    if (!issued) fail('issueAppSession falhou')

    const sent1 = await sendLoginEmailOtpForUser(userId, email)
    if ('error' in sent1) fail(sent1.error)
    if (!sent1.debugOtp || !/^\d{6}$/.test(sent1.debugOtp)) {
      fail(`debugOtp ausente/inválido: ${sent1.debugOtp ?? '(vazio)'}`)
    }

    const hash1 = await db.query<{ otp_code_hash: string }>(
      `SELECT otp_code_hash FROM public.user_mfa_email_otp_rate WHERE user_id = $1`,
      [userId],
    )
    if (hash1.rows[0]?.otp_code_hash !== hashMfaEmailOtp(sent1.debugOtp)) {
      fail('hash OTP #1 diverge')
    }

    // Reenvio: upsert com onConflict deve atualizar hash (não duplicate key).
    const sent2 = await sendLoginEmailOtpForUser(userId, email)
    if ('error' in sent2) fail(`reenvio OTP falhou: ${sent2.error}`)
    if (!sent2.debugOtp || !/^\d{6}$/.test(sent2.debugOtp)) {
      fail(`debugOtp #2 ausente/inválido: ${sent2.debugOtp ?? '(vazio)'}`)
    }
    if (sent2.debugOtp === sent1.debugOtp) fail('reenvio deveria gerar OTP diferente')

    const pending = await db.query<{
      otp_code_hash: string | null
      otp_expires_at: string | null
      send_count: number
    }>(
      `SELECT otp_code_hash, otp_expires_at, send_count
         FROM public.user_mfa_email_otp_rate
        WHERE user_id = $1`,
      [userId],
    )
    const row = pending.rows[0]
    if (!row?.otp_code_hash || !row.otp_expires_at) fail('OTP não gravado após reenvio')
    if (row.otp_code_hash === hashMfaEmailOtp(sent1.debugOtp)) {
      fail('hash ainda é do OTP antigo após reenvio')
    }
    if (row.otp_code_hash !== hashMfaEmailOtp(sent2.debugOtp)) fail('hash OTP #2 diverge')
    if (row.send_count < 2) fail(`send_count esperado ≥2, got ${row.send_count}`)

    const auth = createPgAuth({ userId, email, accessToken: issued.token })
    const stale = await completeLoginWithEmailOtp(auth as never, userId, email, sent1.debugOtp, {
      setCookie: false,
    })
    if (!('error' in stale)) fail('OTP antigo deveria falhar após reenvio')

    const verified = await completeLoginWithEmailOtp(auth as never, userId, email, sent2.debugOtp, {
      setCookie: false,
    })
    if ('error' in verified) fail(verified.error)

    const cleared = await db.query<{ otp_code_hash: string | null }>(
      `SELECT otp_code_hash FROM public.user_mfa_email_otp_rate WHERE user_id = $1`,
      [userId],
    )
    if (cleared.rows[0]?.otp_code_hash) fail('OTP deveria ser one-shot (hash limpo)')

    const grant = await db.query<{ method: string }>(
      `SELECT method FROM public.user_mfa_session_grants
        WHERE user_id = $1 AND method = 'email_otp' AND consumed_at IS NULL
        ORDER BY created_at DESC LIMIT 1`,
      [userId],
    )
    if (!grant.rows[0]) fail('grant email_otp não criado')

    const elevated = await elevateSessionTokenToAal2(issued.token)
    if (!elevated) fail('elevate aal2 falhou')
    const payload = await verifySessionToken(elevated)
    if (!payload || sessionPayloadAal(payload) !== 'aal2') {
      fail(`esperado aal2, got ${payload ? sessionPayloadAal(payload) : 'null'}`)
    }

    const reuse = await completeLoginWithEmailOtp(auth as never, userId, email, sent2.debugOtp, {
      setCookie: false,
    })
    if (!('error' in reuse)) fail('OTP reutilizável — deveria falhar')

    // Fora do modo log: não finge envio.
    process.env.KLIEEN_EMAIL_MODE = 'smtp'
    const blocked = await sendLoginEmailOtpForUser(userId, email)
    if (!('error' in blocked) || !blocked.error.includes('não está configurado')) {
      fail(`produção sem SMTP deveria negar envio: ${JSON.stringify(blocked)}`)
    }
    process.env.KLIEEN_EMAIL_MODE = 'log'

    console.log(`otp1=${sent1.debugOtp} otp2=${sent2.debugOtp}`)
    console.log('smoke-local-mfa-email-otp ok')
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
