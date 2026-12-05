/**
 * Contrato AAL2 mobile `/api/v1/auth`:
 * - sign-in senha + MFA → mfa_required + Bearer aal1
 * - mfa.verify (TOTP) → Bearer aal2
 * - mfa/email/verify → Bearer aal2 + mfa_grant_token
 * - mfa/verify-backup → Bearer aal2 + mfa_grant_token
 *
 * Sem device real / SMTP: chama helpers + route handlers via register-local-ts.
 *
 * node --experimental-transform-types --import ./scripts/register-local-ts.mjs scripts/smoke-mobile-mfa-aal.ts
 */
import { randomBytes } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import * as OTPAuth from 'otpauth'
import pg from 'pg'
import { NextRequest } from 'next/server'

import { POST as postSignIn } from '../src/app/api/v1/auth/signin/route.ts'
import { POST as postMfaVerify } from '../src/app/api/v1/auth/mfa/verify/route.ts'
import { POST as postMfaEmailVerify } from '../src/app/api/v1/auth/mfa/email/verify/route.ts'
import { POST as postMfaBackup } from '../src/app/api/v1/auth/mfa/verify-backup/route.ts'
import { createFreshBackupCodes } from '../src/lib/auth/mfa-fallback.ts'
import { hashPassword } from '../src/lib/auth/password.ts'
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

function currentTotpCode(secretBase32: string): string {
  const totp = new OTPAuth.TOTP({
    issuer: 'Klieen',
    label: 'smoke-mobile-aal',
    algorithm: 'SHA1',
    digits: 6,
    period: 30,
    secret: OTPAuth.Secret.fromBase32(secretBase32),
  })
  return totp.generate()
}

function bearerReq(url: string, token: string, body?: Record<string, unknown>): NextRequest {
  return new NextRequest(url, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${token}`,
      'content-type': 'application/json',
      'x-forwarded-for': '127.0.0.1',
    },
    body: body ? JSON.stringify(body) : undefined,
  })
}

async function insertUser(
  db: pg.Client,
  email: string,
  password: string,
  fullName: string,
): Promise<string> {
  const passwordHash = hashPassword(password)
  const created = await db.query<{ id: string }>(
    `WITH created AS (
       INSERT INTO auth.users (email, encrypted_password, email_confirmed_at, role, aud)
       VALUES ($1, $2, now(), 'authenticated', 'authenticated')
       RETURNING id
     ),
     app_row AS (
       INSERT INTO public.app_users (id, email, password_hash, full_name, is_business_account, email_confirmed_at)
       SELECT id, $1, $2, $3, true, now() FROM created
       RETURNING id
     )
     INSERT INTO public.user_profiles (user_id, full_name, is_business_account)
     SELECT id, $3, true FROM app_row
     RETURNING user_id AS id`,
    [email, passwordHash, fullName],
  )
  const id = created.rows[0]?.id
  if (!id) fail(`cadastro ${email} falhou`)
  return id
}

async function assertAal(token: string, expected: 'aal1' | 'aal2', label: string) {
  const payload = await verifySessionToken(token)
  if (!payload) fail(`${label}: token inválido`)
  if (sessionPayloadAal(payload) !== expected) {
    fail(`${label}: esperado ${expected}, got ${sessionPayloadAal(payload)}`)
  }
}

async function main() {
  loadEnvLocal()
  process.env.KLIEEN_EMAIL_MODE = 'log'
  if (!process.env.PROFILE_ENCRYPTION_KEY?.trim()) {
    process.env.PROFILE_ENCRYPTION_KEY = randomBytes(32).toString('hex')
  }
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
  const password = `MobileAal-${stamp}-Aa1!`
  const totpEmail = `mobile-aal-totp-${stamp}@klieen.local`
  const emailOtpEmail = `mobile-aal-email-${stamp}@klieen.local`
  const backupEmail = `mobile-aal-backup-${stamp}@klieen.local`

  const db = new pg.Client({
    host,
    port: Number(process.env.POSTGRES_PORT ?? 5432),
    database: process.env.POSTGRES_DB ?? 'klieen',
    user: process.env.POSTGRES_USER_OWNER ?? 'klieen_owner',
    password: process.env.SERVICE_PASSWORD_64_OWNER || process.env.SERVICE_PASSWORD_OWNER,
  })
  await db.connect()

  const userIds: string[] = []
  try {
    // --- TOTP path ---
    const totpUserId = await insertUser(db, totpEmail, password, 'Mobile AAL TOTP')
    userIds.push(totpUserId)

    const enrollAuth = createPgAuth({ userId: totpUserId, email: totpEmail, accessToken: null })
    const enrolled = await enrollAuth.mfa.enroll({
      factorType: 'totp',
      friendlyName: 'Smoke mobile',
    })
    if (enrolled.error || !enrolled.data?.totp?.secret) {
      fail(enrolled.error?.message ?? 'enroll falhou')
    }
    const factorId = enrolled.data.id
    const secret = enrolled.data.totp.secret
    const challengeEnroll = await enrollAuth.mfa.challenge({ factorId })
    if (challengeEnroll.error || !challengeEnroll.data?.id) {
      fail(challengeEnroll.error?.message ?? 'challenge enroll falhou')
    }
    const verifyEnroll = await enrollAuth.mfa.verify({
      factorId,
      challengeId: challengeEnroll.data.id,
      code: currentTotpCode(secret),
    })
    if (verifyEnroll.error) fail(verifyEnroll.error.message)

    const signInRes = await postSignIn(
      new NextRequest('http://local.invalid/api/v1/auth/signin', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-forwarded-for': '127.0.0.1',
        },
        body: JSON.stringify({ email: totpEmail, password }),
      }),
    )
    const signInBody = (await signInRes.json()) as {
      mfa_required?: boolean
      mfa_method?: string
      access_token?: string
      error?: string
    }
    if (!signInRes.ok) fail(`signin TOTP: ${signInBody.error ?? signInRes.status}`)
    if (signInBody.mfa_required !== true) fail('signin TOTP: esperado mfa_required=true')
    if (!signInBody.access_token) fail('signin TOTP: access_token ausente')
    await assertAal(signInBody.access_token, 'aal1', 'signin TOTP')

    const verifyRes = await postMfaVerify(
      bearerReq('http://local.invalid/api/v1/auth/mfa/verify', signInBody.access_token, {
        code: currentTotpCode(secret),
      }),
    )
    const verifyBody = (await verifyRes.json()) as {
      mfa_required?: boolean
      access_token?: string
      error?: string
    }
    if (!verifyRes.ok) fail(`mfa.verify: ${verifyBody.error ?? verifyRes.status}`)
    if (verifyBody.mfa_required !== false) fail('mfa.verify: esperado mfa_required=false')
    if (!verifyBody.access_token) fail('mfa.verify: access_token ausente')
    await assertAal(verifyBody.access_token, 'aal2', 'mfa.verify TOTP')

    // --- E-mail OTP path ---
    const emailUserId = await insertUser(db, emailOtpEmail, password, 'Mobile AAL Email')
    userIds.push(emailUserId)
    await db.query(
      `INSERT INTO public.user_mfa_settings (user_id, email_mfa_enabled, mfa_method)
       VALUES ($1, true, 'email')
       ON CONFLICT (user_id) DO UPDATE
         SET email_mfa_enabled = true, mfa_method = 'email'`,
      [emailUserId],
    )

    const emailSignIn = await postSignIn(
      new NextRequest('http://local.invalid/api/v1/auth/signin', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-forwarded-for': '127.0.0.2',
        },
        body: JSON.stringify({ email: emailOtpEmail, password }),
      }),
    )
    const emailSignInBody = (await emailSignIn.json()) as {
      mfa_required?: boolean
      access_token?: string
      error?: string
    }
    if (!emailSignIn.ok) fail(`signin email: ${emailSignInBody.error ?? emailSignIn.status}`)
    if (emailSignInBody.mfa_required !== true) fail('signin email: esperado mfa_required=true')
    if (!emailSignInBody.access_token) fail('signin email: access_token ausente')
    await assertAal(emailSignInBody.access_token, 'aal1', 'signin email')

    // Modo log: helper devolve debugOtp (send route usa o mesmo helper e não expõe o código).
    const { sendLoginEmailOtpForUser } = await import('../src/lib/auth/mfa-login-fallback.ts')
    const sent = await sendLoginEmailOtpForUser(emailUserId, emailOtpEmail)
    if ('error' in sent || !sent.debugOtp) fail(`debugOtp: ${'error' in sent ? sent.error : 'ausente'}`)

    const emailVerifyRes = await postMfaEmailVerify(
      bearerReq('http://local.invalid/api/v1/auth/mfa/email/verify', emailSignInBody.access_token, {
        code: sent.debugOtp,
      }),
    )
    const emailVerifyBody = (await emailVerifyRes.json()) as {
      mfa_required?: boolean
      access_token?: string
      mfa_grant_token?: string
      error?: string
    }
    if (!emailVerifyRes.ok) fail(`email verify: ${emailVerifyBody.error ?? emailVerifyRes.status}`)
    if (emailVerifyBody.mfa_required !== false) fail('email verify: esperado mfa_required=false')
    if (!emailVerifyBody.mfa_grant_token) fail('email verify: mfa_grant_token ausente')
    if (!emailVerifyBody.access_token) fail('email verify: access_token ausente')
    await assertAal(emailVerifyBody.access_token, 'aal2', 'email OTP verify')

    // --- Backup path ---
    const backupUserId = await insertUser(db, backupEmail, password, 'Mobile AAL Backup')
    userIds.push(backupUserId)
    const backupEnroll = createPgAuth({
      userId: backupUserId,
      email: backupEmail,
      accessToken: null,
    })
    const backupFactor = await backupEnroll.mfa.enroll({
      factorType: 'totp',
      friendlyName: 'Smoke backup',
    })
    if (backupFactor.error || !backupFactor.data?.totp?.secret) {
      fail(backupFactor.error?.message ?? 'backup enroll falhou')
    }
    const bfId = backupFactor.data.id
    const bfSecret = backupFactor.data.totp.secret
    const bfChallenge = await backupEnroll.mfa.challenge({ factorId: bfId })
    if (bfChallenge.error || !bfChallenge.data?.id) fail('backup challenge enroll falhou')
    const bfVerify = await backupEnroll.mfa.verify({
      factorId: bfId,
      challengeId: bfChallenge.data.id,
      code: currentTotpCode(bfSecret),
    })
    if (bfVerify.error) fail(bfVerify.error.message)

    const codes = await createFreshBackupCodes(backupUserId)
    const backupCode = codes[0]
    if (!backupCode) fail('backup code não gerado')

    const backupSignIn = await postSignIn(
      new NextRequest('http://local.invalid/api/v1/auth/signin', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-forwarded-for': '127.0.0.3',
        },
        body: JSON.stringify({ email: backupEmail, password }),
      }),
    )
    const backupSignInBody = (await backupSignIn.json()) as {
      mfa_required?: boolean
      access_token?: string
      error?: string
    }
    if (!backupSignIn.ok) fail(`signin backup: ${backupSignInBody.error ?? backupSignIn.status}`)
    if (!backupSignInBody.access_token) fail('signin backup: access_token ausente')
    await assertAal(backupSignInBody.access_token, 'aal1', 'signin backup')

    const backupRes = await postMfaBackup(
      bearerReq('http://local.invalid/api/v1/auth/mfa/verify-backup', backupSignInBody.access_token, {
        backup_code: backupCode,
      }),
    )
    const backupBody = (await backupRes.json()) as {
      mfa_required?: boolean
      access_token?: string
      mfa_grant_token?: string
      error?: string
    }
    if (!backupRes.ok) fail(`backup verify: ${backupBody.error ?? backupRes.status}`)
    if (backupBody.mfa_required !== false) fail('backup verify: esperado mfa_required=false')
    if (!backupBody.mfa_grant_token) fail('backup verify: mfa_grant_token ausente')
    if (!backupBody.access_token) fail('backup verify: access_token ausente')
    await assertAal(backupBody.access_token, 'aal2', 'backup verify')

    console.log(`totpUserId=${totpUserId}`)
    console.log(`emailUserId=${emailUserId}`)
    console.log(`backupUserId=${backupUserId}`)
    console.log('smoke-mobile-mfa-aal ok')
  } finally {
    for (const id of userIds) {
      await db.query('DELETE FROM auth.users WHERE id = $1', [id])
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
