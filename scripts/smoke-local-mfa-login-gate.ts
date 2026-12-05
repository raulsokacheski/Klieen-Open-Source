/**
 * Gate AAL2 no login local:
 * - user com TOTP verified: senha sozinha → aal1 (painel bloqueado); após verify → aal2
 * - user sem MFA: login normal (sem step MFA)
 *
 * node --experimental-transform-types --import ./scripts/register-local-ts.mjs scripts/smoke-local-mfa-login-gate.ts
 */
import { randomBytes } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import * as OTPAuth from 'otpauth'
import pg from 'pg'

import { elevateSessionTokenToAal2, issueAppSession } from '../src/lib/auth/app-session-store.ts'
import { hashPassword } from '../src/lib/auth/password.ts'
import { hasVerifiedTotpFactor } from '../src/lib/auth/local-totp.ts'
import { sessionNeedsMfaStep } from '../src/lib/auth/proxy-postgres.ts'
import {
  sessionPayloadAal,
  verifySessionToken,
} from '../src/lib/auth/session-token.ts'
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
    label: 'smoke-gate',
    algorithm: 'SHA1',
    digits: 6,
    period: 30,
    secret: OTPAuth.Secret.fromBase32(secretBase32),
  })
  return totp.generate()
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

async function main() {
  loadEnvLocal()
  if (!process.env.PROFILE_ENCRYPTION_KEY?.trim()) {
    process.env.PROFILE_ENCRYPTION_KEY = randomBytes(32).toString('hex')
  }

  const host = process.env.POSTGRES_HOST ?? ''
  if (!host || host.includes('supabase.co') || host.includes('supabase.com')) fail('host remoto')

  const stamp = Date.now().toString(36)
  const password = `Gate-${stamp}-Aa1!`
  const mfaEmail = `mfa-gate-${stamp}@klieen.local`
  const plainEmail = `plain-gate-${stamp}@klieen.local`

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
    const mfaUserId = await insertUser(db, mfaEmail, password, 'MFA Gate Smoke')
    userIds.push(mfaUserId)

    // Enroll + verify TOTP (sem sessão ainda).
    const enrollAuth = createPgAuth({ userId: mfaUserId, email: mfaEmail, accessToken: null })
    const enrolled = await enrollAuth.mfa.enroll({
      factorType: 'totp',
      friendlyName: 'Smoke gate',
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
    if (!(await hasVerifiedTotpFactor(mfaUserId))) fail('factor não verified após enroll')

    // Login só com senha → sessão aal1 (painel bloqueado).
    const loginAuth = createPgAuth({ userId: null, email: null, accessToken: null })
    const signedIn = await loginAuth.signInWithPassword({ email: mfaEmail, password })
    if (signedIn.error || !signedIn.data.session?.access_token) {
      fail(signedIn.error?.message ?? 'signInWithPassword falhou')
    }
    const partialToken = signedIn.data.session.access_token
    const partialPayload = await verifySessionToken(partialToken)
    if (!partialPayload) fail('token parcial inválido')
    if (sessionPayloadAal(partialPayload) !== 'aal1') fail('após senha: esperado aal1')
    if (!(await sessionNeedsMfaStep(partialPayload))) {
      fail('após senha com TOTP: proxy deveria bloquear painel (mfa pending)')
    }

    const aalPending = await createPgAuth({
      userId: mfaUserId,
      email: mfaEmail,
      accessToken: partialToken,
    }).mfa.getAuthenticatorAssuranceLevel()
    if (aalPending.data?.currentLevel !== 'aal1' || aalPending.data?.nextLevel !== 'aal2') {
      fail(
        `AAL pendente esperado aal1/aal2, got ${aalPending.data?.currentLevel}/${aalPending.data?.nextLevel}`,
      )
    }

    // Verify TOTP no login → eleva aal2.
    const sessionState = {
      userId: mfaUserId,
      email: mfaEmail,
      accessToken: partialToken,
    }
    const sessionAuth = createPgAuth(sessionState)
    const challengeLogin = await sessionAuth.mfa.challenge({ factorId })
    if (challengeLogin.error || !challengeLogin.data?.id) {
      fail(challengeLogin.error?.message ?? 'challenge login falhou')
    }
    const verifyLogin = await sessionAuth.mfa.verify({
      factorId,
      challengeId: challengeLogin.data.id,
      code: currentTotpCode(secret),
    })
    if (verifyLogin.error) fail(verifyLogin.error.message)

    // Fora do Next, cookie não sobe — eleva pelo token retornado/mutado.
    const elevatedToken =
      sessionState.accessToken && sessionState.accessToken !== partialToken
        ? sessionState.accessToken
        : (await elevateSessionTokenToAal2(partialToken))
    if (!elevatedToken) fail('elevação AAL2 falhou')

    const elevatedPayload = await verifySessionToken(elevatedToken)
    if (!elevatedPayload) fail('token elevado inválido')
    if (sessionPayloadAal(elevatedPayload) !== 'aal2') fail('após verify: esperado aal2')
    if (await sessionNeedsMfaStep(elevatedPayload)) {
      fail('após verify TOTP: proxy não deveria bloquear painel')
    }

    const aalOk = await createPgAuth({
      userId: mfaUserId,
      email: mfaEmail,
      accessToken: elevatedToken,
    }).mfa.getAuthenticatorAssuranceLevel()
    if (aalOk.data?.currentLevel !== 'aal2' || aalOk.data?.nextLevel !== 'aal2') {
      fail(`AAL completo esperado aal2/aal2, got ${aalOk.data?.currentLevel}/${aalOk.data?.nextLevel}`)
    }

    // User sem MFA → login normal.
    const plainUserId = await insertUser(db, plainEmail, password, 'Plain Gate Smoke')
    userIds.push(plainUserId)
    const plainLogin = await loginAuth.signInWithPassword({ email: plainEmail, password })
    if (plainLogin.error || !plainLogin.data.session?.access_token) {
      fail(plainLogin.error?.message ?? 'login sem MFA falhou')
    }
    const plainPayload = await verifySessionToken(plainLogin.data.session.access_token)
    if (!plainPayload) fail('token plain inválido')
    if (await sessionNeedsMfaStep(plainPayload)) {
      fail('user sem MFA não deve ter gate MFA')
    }
    const plainAal = await createPgAuth({
      userId: plainUserId,
      email: plainEmail,
      accessToken: plainLogin.data.session.access_token,
    }).mfa.getAuthenticatorAssuranceLevel()
    if (plainAal.data?.nextLevel === 'aal2') {
      fail('sem TOTP, nextLevel não deve ser aal2')
    }

    // issueAppSession aal2 explícito (cadastro / grant path) também passa no gate.
    const issuedAal2 = await issueAppSession(plainUserId, true, { aal: 'aal2' })
    if (!issuedAal2) fail('issueAppSession aal2 falhou')
    const aal2Payload = await verifySessionToken(issuedAal2.token)
    if (!aal2Payload || sessionPayloadAal(aal2Payload) !== 'aal2') fail('claim aal2 ausente')

    console.log(`mfaUserId=${mfaUserId}`)
    console.log(`plainUserId=${plainUserId}`)
    console.log('smoke-local-mfa-login-gate ok')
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
