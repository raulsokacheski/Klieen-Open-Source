import { createHash, randomBytes } from 'crypto'
import { cookies } from 'next/headers'
import { createAdminClient } from '@/lib/db-client/admin'

export const MFA_GRANT_COOKIE = 'klieen_mfa_grant'
/** Header enviado pelo app mobile após backup/e-mail MFA (par com cookie web). */
export const MFA_GRANT_HEADER = 'x-klieen-mfa-grant'

/** Fallback backup/e-mail no login MFA. */
const FALLBACK_GRANT_TTL_MS = 7 * 24 * 60 * 60 * 1000
/** Dispositivo confiado após TOTP no login web. */
export const TRUSTED_DEVICE_GRANT_TTL_MS = 30 * 24 * 60 * 60 * 1000

export type MfaGrantMethod = 'backup_code' | 'email_otp' | 'trusted_device'

export type TrustedDeviceGrant = {
  id: string
  deviceLabel: string
  createdAt: string
  expiresAt: string
}

type CreateGrantOptions = {
  ttlMs?: number
  deviceLabel?: string
  userAgent?: string
}

function getGrantPepper(): string {
  const pepper = process.env.MFA_GRANT_PEPPER ?? process.env.SUPABASE_SECRET_KEY
  if (!pepper) {
    throw new Error('Missing MFA_GRANT_PEPPER or SUPABASE_SECRET_KEY')
  }
  return pepper
}

function hashGrantToken(token: string): string {
  return createHash('sha256')
    .update(`${getGrantPepper()}:${token}`)
    .digest('hex')
}

export function generateGrantToken(): string {
  return randomBytes(32).toString('hex')
}

export function parseDeviceLabel(userAgent: string): string {
  const ua = userAgent.trim()
  if (!ua) return 'Dispositivo desconhecido'

  let browser = 'Navegador'
  if (/Edg\//i.test(ua)) browser = 'Microsoft Edge'
  else if (/Chrome\//i.test(ua) && !/Chromium/i.test(ua)) browser = 'Chrome'
  else if (/Firefox\//i.test(ua)) browser = 'Firefox'
  else if (/Safari\//i.test(ua) && !/Chrome/i.test(ua)) browser = 'Safari'
  else if (/Opera|OPR\//i.test(ua)) browser = 'Opera'

  let os = 'desconhecido'
  if (/Windows NT/i.test(ua)) os = 'Windows'
  else if (/Mac OS X|Macintosh/i.test(ua)) os = 'macOS'
  else if (/Android/i.test(ua)) os = 'Android'
  else if (/iPhone|iPad|iPod/i.test(ua)) os = 'iOS'
  else if (/Linux/i.test(ua)) os = 'Linux'

  return `${browser} · ${os}`
}

function grantTtlForMethod(method: MfaGrantMethod, override?: number): number {
  if (override != null) return override
  if (method === 'trusted_device') return TRUSTED_DEVICE_GRANT_TTL_MS
  return FALLBACK_GRANT_TTL_MS
}

export async function createMfaSessionGrant(
  userId: string,
  method: MfaGrantMethod,
  options?: CreateGrantOptions,
): Promise<string> {
  const token = generateGrantToken()
  const tokenHash = hashGrantToken(token)
  const ttlMs = grantTtlForMethod(method, options?.ttlMs)
  const expiresAt = new Date(Date.now() + ttlMs).toISOString()

  const admin = createAdminClient()
  const row: Record<string, unknown> = {
    user_id: userId,
    token_hash: tokenHash,
    method,
    expires_at: expiresAt,
  }
  if (method === 'trusted_device') {
    row.device_label = options?.deviceLabel ?? 'Dispositivo'
    row.user_agent = options?.userAgent?.slice(0, 512) ?? null
  }

  const { error } = await admin.from('user_mfa_session_grants').insert(row)
  if (error) throw error

  return token
}

export async function createTrustedDeviceGrant(
  userId: string,
  userAgent: string,
): Promise<string> {
  const deviceLabel = parseDeviceLabel(userAgent)
  const token = await createMfaSessionGrant(userId, 'trusted_device', {
    deviceLabel,
    userAgent,
  })
  await setMfaGrantCookie(token, TRUSTED_DEVICE_GRANT_TTL_MS / 1000)
  return token
}

export async function setMfaGrantCookie(
  token: string,
  maxAgeSeconds?: number,
): Promise<void> {
  const jar = await cookies()
  jar.set(MFA_GRANT_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: maxAgeSeconds ?? FALLBACK_GRANT_TTL_MS / 1000,
  })
}

export async function clearMfaGrantCookie(): Promise<void> {
  const jar = await cookies()
  jar.delete(MFA_GRANT_COOKIE)
}

/** Retorna user_id se o token tiver grant válido e não consumido. */
export async function resolveMfaGrantUserId(token: string): Promise<string | null> {
  const tokenHash = hashGrantToken(token)
  const admin = createAdminClient()
  const now = new Date().toISOString()

  const { data, error } = await admin
    .from('user_mfa_session_grants')
    .select('user_id')
    .eq('token_hash', tokenHash)
    .is('consumed_at', null)
    .gt('expires_at', now)
    .maybeSingle()

  if (error || !data) return null
  return data.user_id
}

/** Retorna user_id se o cookie tiver grant válido e não consumido. */
export async function getActiveMfaGrantUserId(): Promise<string | null> {
  const jar = await cookies()
  const token = jar.get(MFA_GRANT_COOKIE)?.value
  if (!token) return null
  return resolveMfaGrantUserId(token)
}

export async function listTrustedDeviceGrants(userId: string): Promise<TrustedDeviceGrant[]> {
  const admin = createAdminClient()
  const now = new Date().toISOString()

  const { data, error } = await admin
    .from('user_mfa_session_grants')
    .select('id, device_label, created_at, expires_at')
    .eq('user_id', userId)
    .eq('method', 'trusted_device')
    .is('consumed_at', null)
    .gt('expires_at', now)
    .order('created_at', { ascending: false })

  if (error || !data) return []

  return data.map((row) => ({
    id: row.id,
    deviceLabel: row.device_label ?? 'Dispositivo',
    createdAt: row.created_at,
    expiresAt: row.expires_at,
  }))
}

async function isCurrentDeviceGrant(grantId: string, token: string | undefined): Promise<boolean> {
  if (!token) return false
  const tokenHash = hashGrantToken(token)
  const admin = createAdminClient()
  const { data } = await admin
    .from('user_mfa_session_grants')
    .select('id')
    .eq('token_hash', tokenHash)
    .eq('id', grantId)
    .maybeSingle()
  return !!data
}

export async function revokeTrustedDeviceGrant(
  userId: string,
  grantId: string,
): Promise<{ error: string } | { success: true }> {
  const admin = createAdminClient()
  const now = new Date().toISOString()

  const { data, error } = await admin
    .from('user_mfa_session_grants')
    .update({ consumed_at: now })
    .eq('id', grantId)
    .eq('user_id', userId)
    .eq('method', 'trusted_device')
    .is('consumed_at', null)
    .select('id')
    .maybeSingle()

  if (error || !data) {
    return { error: 'Dispositivo não encontrado ou já revogado.' }
  }

  const jar = await cookies()
  const token = jar.get(MFA_GRANT_COOKIE)?.value
  if (await isCurrentDeviceGrant(grantId, token)) {
    await clearMfaGrantCookie()
  }

  return { success: true }
}

export async function revokeAllTrustedDeviceGrants(
  userId: string,
): Promise<{ success: true }> {
  const admin = createAdminClient()
  const now = new Date().toISOString()

  await admin
    .from('user_mfa_session_grants')
    .update({ consumed_at: now })
    .eq('user_id', userId)
    .eq('method', 'trusted_device')
    .is('consumed_at', null)

  await clearMfaGrantCookie()
  return { success: true }
}

export async function consumeMfaGrantForUser(userId: string): Promise<void> {
  const jar = await cookies()
  const token = jar.get(MFA_GRANT_COOKIE)?.value
  if (!token) return

  const tokenHash = hashGrantToken(token)
  const admin = createAdminClient()
  const now = new Date().toISOString()

  await admin
    .from('user_mfa_session_grants')
    .update({ consumed_at: now })
    .eq('user_id', userId)
    .eq('token_hash', tokenHash)
    .is('consumed_at', null)

  jar.delete(MFA_GRANT_COOKIE)
}

export async function revokeMfaGrantsForUser(userId: string): Promise<void> {
  const admin = createAdminClient()
  const now = new Date().toISOString()
  await admin
    .from('user_mfa_session_grants')
    .update({ consumed_at: now })
    .eq('user_id', userId)
    .is('consumed_at', null)

  await clearMfaGrantCookie()
}
