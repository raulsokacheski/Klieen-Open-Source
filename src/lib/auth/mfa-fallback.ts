import { createHash, randomInt, timingSafeEqual } from 'crypto'
import type { SupabaseClient } from '@supabase/supabase-js'
import { createAdminClient } from '@/lib/db-client/admin'
import {
  generateBackupCodes,
  hashBackupCode,
  isValidBackupCodeFormat,
  normalizeBackupCodeInput,
} from '@/lib/auth/mfa-backup-codes'
import {
  getActiveMfaGrantUserId,
  resolveMfaGrantUserId,
  revokeMfaGrantsForUser,
} from '@/lib/auth/mfa-grant'
import { isEmailMfaEnabled, setEmailMfaEnabled } from '@/lib/auth/mfa-method'
import { getVerifiedTotpFactorId } from '@/lib/auth/mfa-session'

export type UserMfaExtras = {
  mfaMethod: 'totp' | 'email' | null
  unusedBackupCodes: number
}

const EMAIL_OTP_MAX_SENDS = 5
const EMAIL_OTP_WINDOW_MS = 30 * 60 * 1000
const EMAIL_OTP_TTL_MS = 10 * 60 * 1000

function getMfaEmailOtpPepper(): string {
  const pepper =
    process.env.MFA_BACKUP_CODE_PEPPER ??
    process.env.SESSION_SECRET ??
    process.env.PROFILE_ENCRYPTION_KEY
  if (!pepper) {
    throw new Error('Missing MFA_BACKUP_CODE_PEPPER, SESSION_SECRET or PROFILE_ENCRYPTION_KEY')
  }
  return pepper
}

export function hashMfaEmailOtp(code: string): string {
  return createHash('sha256').update(`${getMfaEmailOtpPepper()}:mfa-email-otp:${code}`).digest('hex')
}

function generateMfaEmailOtpCode(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, '0')
}

function safeEqualHex(a: string, b: string): boolean {
  try {
    const ba = Buffer.from(a, 'hex')
    const bb = Buffer.from(b, 'hex')
    if (ba.length !== bb.length) return false
    return timingSafeEqual(ba, bb)
  } catch {
    return false
  }
}

export function formatMfaEmailOtpRateLimitError(retryAfterMs: number): string {
  const minutes = Math.max(1, Math.ceil(retryAfterMs / (60 * 1000)))
  return `Muitos e-mails enviados (máx. ${EMAIL_OTP_MAX_SENDS} a cada 30 minutos). Aguarde cerca de ${minutes} minuto(s) e tente novamente.`
}

export async function getMfaEmailOtpRetryAfterMs(userId: string): Promise<number | null> {
  const admin = createAdminClient()
  const { data } = await admin
    .from('user_mfa_email_otp_rate')
    .select('send_count, window_started_at')
    .eq('user_id', userId)
    .maybeSingle()

  if (!data) return null

  const windowStart = new Date(data.window_started_at).getTime()
  const elapsed = Date.now() - windowStart
  if (elapsed > EMAIL_OTP_WINDOW_MS) return null
  if (data.send_count < EMAIL_OTP_MAX_SENDS) return null

  return EMAIL_OTP_WINDOW_MS - elapsed
}

export async function isMfaGateActive(
  supabase: SupabaseClient,
  userId: string,
  grantToken?: string | null,
): Promise<boolean> {
  if (grantToken) {
    const grantUserId = await resolveMfaGrantUserId(grantToken)
    if (grantUserId === userId) return false
  } else if (grantToken === undefined) {
    const grantUserId = await getActiveMfaGrantUserId()
    if (grantUserId === userId) return false
  }

  const [verifiedTotpFactorId, aalResult, emailEnabled] = await Promise.all([
    getVerifiedTotpFactorId(supabase),
    supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
    isEmailMfaEnabled(userId),
  ])

  const aal = aalResult.data
  const totpPending =
    !!verifiedTotpFactorId &&
    !aalResult.error &&
    !!aal &&
    aal.currentLevel === 'aal1' &&
    aal.nextLevel === 'aal2'
  // E-mail-only: pendente até aal2 (ou grant). Sem TOTP, getAAL não usa next aal2.
  const emailMfaPending =
    emailEnabled &&
    !verifiedTotpFactorId &&
    !(aal && !aalResult.error && aal.currentLevel === 'aal2')

  if (!totpPending && !emailMfaPending) return false
  return true
}

export async function getUserMfaExtras(userId: string): Promise<UserMfaExtras> {
  const admin = createAdminClient()

  const [{ data: settings }, { count }] = await Promise.all([
    admin
      .from('user_mfa_settings')
      .select('mfa_method, email_mfa_enabled')
      .eq('user_id', userId)
      .maybeSingle(),
    admin
      .from('user_mfa_backup_codes')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .is('used_at', null),
  ])

  return {
    mfaMethod:
      settings?.mfa_method === 'totp' || settings?.mfa_method === 'email'
        ? settings.mfa_method
        : settings?.email_mfa_enabled
          ? 'email'
          : null,
    unusedBackupCodes: count ?? 0,
  }
}

export async function ensureUserMfaSettings(userId: string): Promise<void> {
  const admin = createAdminClient()
  const { data } = await admin
    .from('user_mfa_settings')
    .select('user_id')
    .eq('user_id', userId)
    .maybeSingle()

  if (!data) {
    const { error } = await admin.from('user_mfa_settings').insert({ user_id: userId })
    if (error) throw error
  }
}

export async function persistBackupCodes(
  userId: string,
  plainCodes: string[],
): Promise<void> {
  const admin = createAdminClient()
  await admin.from('user_mfa_backup_codes').delete().eq('user_id', userId)

  const rows = plainCodes.map((code) => ({
    user_id: userId,
    code_hash: hashBackupCode(normalizeBackupCodeInput(code)),
  }))

  const { error } = await admin.from('user_mfa_backup_codes').insert(rows)
  if (error) throw error
}

export async function createFreshBackupCodes(userId: string): Promise<string[]> {
  const codes = generateBackupCodes()
  await persistBackupCodes(userId, codes)
  await ensureUserMfaSettings(userId)
  return codes
}

export async function verifyAndConsumeBackupCode(
  userId: string,
  rawCode: string,
): Promise<boolean> {
  if (!isValidBackupCodeFormat(rawCode)) return false

  const admin = createAdminClient()
  const codeHash = hashBackupCode(normalizeBackupCodeInput(rawCode))

  const { data, error } = await admin
    .from('user_mfa_backup_codes')
    .select('id')
    .eq('user_id', userId)
    .eq('code_hash', codeHash)
    .is('used_at', null)
    .maybeSingle()

  if (error || !data) return false

  const { error: updateError } = await admin
    .from('user_mfa_backup_codes')
    .update({ used_at: new Date().toISOString() })
    .eq('id', data.id)
    .is('used_at', null)

  return !updateError
}

export async function clearTotpMfaData(userId: string): Promise<void> {
  const admin = createAdminClient()
  await admin.from('user_mfa_backup_codes').delete().eq('user_id', userId)
}

export async function clearEmailMfaRateData(userId: string): Promise<void> {
  const admin = createAdminClient()
  await admin.from('user_mfa_email_otp_rate').delete().eq('user_id', userId)
}

export async function clearUserMfaFallbackData(userId: string): Promise<void> {
  const admin = createAdminClient()
  await Promise.all([
    admin.from('user_mfa_backup_codes').delete().eq('user_id', userId),
    admin.from('user_mfa_settings').delete().eq('user_id', userId),
    admin.from('user_mfa_email_otp_rate').delete().eq('user_id', userId),
  ])
  await revokeMfaGrantsForUser(userId)
}

export async function canSendMfaEmailOtp(userId: string): Promise<boolean> {
  return (await getMfaEmailOtpRetryAfterMs(userId)) === null
}

export async function recordMfaEmailOtpSend(userId: string): Promise<void> {
  const admin = createAdminClient()
  const { data } = await admin
    .from('user_mfa_email_otp_rate')
    .select('send_count, window_started_at')
    .eq('user_id', userId)
    .maybeSingle()

  const now = new Date()
  if (!data || Date.now() - new Date(data.window_started_at).getTime() > EMAIL_OTP_WINDOW_MS) {
    await admin.from('user_mfa_email_otp_rate').upsert(
      {
        user_id: userId,
        send_count: 1,
        window_started_at: now.toISOString(),
      },
      { onConflict: 'user_id' },
    )
    return
  }

  await admin
    .from('user_mfa_email_otp_rate')
    .update({
      send_count: data.send_count + 1,
      window_started_at: data.window_started_at,
    })
    .eq('user_id', userId)
}

/**
 * Gera OTP de 6 dígitos, grava hash+expiry e incrementa rate limit.
 * Retorna o código em claro só para log/smoke — nunca expor ao cliente HTTP.
 */
export async function issueAndStoreMfaEmailOtp(userId: string): Promise<string> {
  const admin = createAdminClient()
  const code = generateMfaEmailOtpCode()
  const otpHash = hashMfaEmailOtp(code)
  const otpExpiresAt = new Date(Date.now() + EMAIL_OTP_TTL_MS).toISOString()

  const { data } = await admin
    .from('user_mfa_email_otp_rate')
    .select('send_count, window_started_at')
    .eq('user_id', userId)
    .maybeSingle()

  const now = new Date()
  const windowExpired =
    !data || Date.now() - new Date(data.window_started_at).getTime() > EMAIL_OTP_WINDOW_MS
  const sendCount = windowExpired ? 1 : data.send_count + 1
  const windowStartedAt = windowExpired ? now.toISOString() : data.window_started_at

  const { error } = await admin.from('user_mfa_email_otp_rate').upsert(
    {
      user_id: userId,
      send_count: sendCount,
      window_started_at: windowStartedAt,
      otp_code_hash: otpHash,
      otp_expires_at: otpExpiresAt,
    },
    { onConflict: 'user_id' },
  )
  if (error) throw error

  return code
}

/** Valida OTP e limpa hash (one-shot). */
export async function verifyAndConsumeMfaEmailOtp(
  userId: string,
  rawCode: string,
): Promise<boolean> {
  const code = rawCode.replace(/\s/g, '')
  if (!/^\d{6,8}$/.test(code)) return false

  const admin = createAdminClient()
  const { data, error } = await admin
    .from('user_mfa_email_otp_rate')
    .select('otp_code_hash, otp_expires_at')
    .eq('user_id', userId)
    .maybeSingle()

  if (error || !data?.otp_code_hash || !data.otp_expires_at) return false
  if (new Date(data.otp_expires_at).getTime() <= Date.now()) {
    await admin
      .from('user_mfa_email_otp_rate')
      .update({ otp_code_hash: null, otp_expires_at: null })
      .eq('user_id', userId)
    return false
  }

  const expected = data.otp_code_hash
  const actual = hashMfaEmailOtp(code)
  if (!safeEqualHex(expected, actual)) return false

  const { error: clearError } = await admin
    .from('user_mfa_email_otp_rate')
    .update({ otp_code_hash: null, otp_expires_at: null })
    .eq('user_id', userId)
    .eq('otp_code_hash', expected)

  return !clearError
}

export async function canUseEmailMfaLogin(
  userId: string,
  _supabase?: SupabaseClient,
): Promise<boolean> {
  return isEmailMfaEnabled(userId)
}

/** @deprecated Use canUseEmailMfaLogin — mantido para compatibilidade interna. */
export async function isEmailFallbackEnabled(
  userId: string,
  supabase?: SupabaseClient,
): Promise<boolean> {
  return canUseEmailMfaLogin(userId, supabase)
}

export async function setEmailFallbackEnabled(userId: string, enabled: boolean): Promise<void> {
  await setEmailMfaEnabled(userId, enabled)
}
