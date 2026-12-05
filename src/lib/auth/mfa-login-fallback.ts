import type { SupabaseClient } from '@supabase/supabase-js'
import { isAuthEmailLogMode, logDevAuthEmail } from '@/lib/auth/dev-email'
import {
  canSendMfaEmailOtp,
  canUseEmailMfaLogin,
  formatMfaEmailOtpRateLimitError,
  getMfaEmailOtpRetryAfterMs,
  isMfaGateActive,
  issueAndStoreMfaEmailOtp,
  verifyAndConsumeBackupCode,
  verifyAndConsumeMfaEmailOtp,
} from '@/lib/auth/mfa-fallback'
import { createMfaSessionGrant, setMfaGrantCookie } from '@/lib/auth/mfa-grant'
import { needsMfaVerificationStep } from '@/lib/auth/mfa-session'

export type MfaFallbackError = { error: string }

export type MfaEmailOtpSendResult =
  | MfaFallbackError
  | { success: true; /** Só em modo log — nunca devolver ao browser. */ debugOtp?: string }

export async function assertMfaStepPending(
  supabase: SupabaseClient,
  userId: string,
): Promise<MfaFallbackError | null> {
  if (!(await isMfaGateActive(supabase, userId))) {
    return { error: 'A verificação em duas etapas já foi concluída.' }
  }
  return null
}

/** TOTP pendente (AAL1→AAL2) — usado no fluxo de backup do app autenticador. */
export async function assertTotpMfaStepPending(
  supabase: SupabaseClient,
): Promise<MfaFallbackError | null> {
  if (!(await needsMfaVerificationStep(supabase))) {
    return { error: 'A verificação em duas etapas já foi concluída.' }
  }
  return null
}

/** Valida backup code, cria grant e opcionalmente seta cookie (web). */
export async function completeLoginWithBackupCode(
  userId: string,
  rawCode: string,
  options?: { setCookie?: boolean },
): Promise<{ grantToken: string } | MfaFallbackError> {
  const valid = await verifyAndConsumeBackupCode(userId, rawCode)
  if (!valid) {
    return { error: 'Código de backup inválido ou já utilizado.' }
  }

  const grantToken = await createMfaSessionGrant(userId, 'backup_code')
  if (options?.setCookie !== false) {
    await setMfaGrantCookie(grantToken)
  }
  return { grantToken }
}

export async function sendLoginEmailOtpForUser(
  userId: string,
  email: string,
): Promise<MfaEmailOtpSendResult> {
  if (!(await canUseEmailMfaLogin(userId))) {
    return { error: 'Envio por e-mail não está disponível para esta conta.' }
  }
  if (!(await canSendMfaEmailOtp(userId))) {
    const retryAfterMs = await getMfaEmailOtpRetryAfterMs(userId)
    return {
      error: retryAfterMs
        ? formatMfaEmailOtpRateLimitError(retryAfterMs)
        : 'Muitos e-mails enviados. Aguarde cerca de 1 hora e tente novamente.',
    }
  }

  return sendMfaEmailOtpLocal(userId, email)
}

/** Valida OTP de e-mail para o usuário autenticado (Conta / operações sensíveis). */
export async function verifyEmailOtpForUser(
  _supabase: SupabaseClient,
  userId: string,
  _email: string,
  code: string,
): Promise<MfaFallbackError | { success: true }> {
  const ok = await verifyAndConsumeMfaEmailOtp(userId, code)
  if (!ok) {
    return { error: 'Código inválido ou expirado. Solicite um novo e-mail.' }
  }
  return { success: true }
}

/** OTP por e-mail para ativar/desativar 2FA por e-mail em Conta. */
export async function sendAccountEmailOtp(
  userId: string,
  email: string,
): Promise<MfaEmailOtpSendResult> {
  if (!(await canSendMfaEmailOtp(userId))) {
    const retryAfterMs = await getMfaEmailOtpRetryAfterMs(userId)
    return {
      error: retryAfterMs
        ? formatMfaEmailOtpRateLimitError(retryAfterMs)
        : 'Muitos e-mails enviados. Aguarde cerca de 1 hora e tente novamente.',
    }
  }

  return sendMfaEmailOtpLocal(userId, email)
}

/**
 * Stub local de OTP MFA (sem SMTP / sem signInWithOtp).
 * Em modo log: gera código, grava hash+expiry e loga via logDevAuthEmail.
 * Fora do modo log: mensagem segura — não finge que enviou.
 */
async function sendMfaEmailOtpLocal(
  userId: string,
  email: string,
): Promise<MfaEmailOtpSendResult> {
  if (!isAuthEmailLogMode()) {
    return { error: 'Envio de e-mail não está configurado neste ambiente.' }
  }

  const normalized = email.trim().toLowerCase()
  try {
    const code = await issueAndStoreMfaEmailOtp(userId)
    logDevAuthEmail('mfa_email_otp', normalized, `otp=${code}`)
    return { success: true, debugOtp: code }
  } catch (error) {
    console.error('mfa email otp:', error instanceof Error ? error.message : 'falha')
    return { error: 'Não foi possível gerar o código por e-mail. Tente novamente.' }
  }
}

/**
 * Valida OTP de e-mail local, cria grant e opcionalmente seta cookie (web).
 * Sessão AAL2: web via elevateAppSessionToAal2; mobile via buildMobileMfaGrantSessionPayload.
 * Tokens devolvidos são os da sessão atual (não há magic-link/OTP do Auth Cloud).
 */
export async function completeLoginWithEmailOtp(
  supabase: SupabaseClient,
  userId: string,
  _email: string,
  code: string,
  options?: { setCookie?: boolean },
): Promise<
  | {
      grantToken: string
      accessToken: string
      refreshToken: string
      expiresAt: number | null
    }
  | MfaFallbackError
> {
  if (!(await canUseEmailMfaLogin(userId))) {
    return { error: 'Envio por e-mail não está disponível para esta conta.' }
  }

  const ok = await verifyAndConsumeMfaEmailOtp(userId, code)
  if (!ok) {
    return { error: 'Código inválido ou expirado. Solicite um novo e-mail.' }
  }

  const grantToken = await createMfaSessionGrant(userId, 'email_otp')
  if (options?.setCookie !== false) {
    await setMfaGrantCookie(grantToken)
  }

  // Mantém a sessão atual (Bearer / cookie). Não há verifyOtp Cloud neste sandbox.
  let accessToken = ''
  let refreshToken = ''
  let expiresAt: number | null = null
  try {
    const sessionResult = await (
      supabase.auth as {
        getSession?: () => Promise<{
          data: {
            session: {
              access_token: string
              refresh_token: string
              expires_at?: number | null
            } | null
          }
        }>
      }
    ).getSession?.()
    const session = sessionResult?.data?.session
    if (session?.access_token) {
      accessToken = session.access_token
      refreshToken = session.refresh_token ?? ''
      expiresAt = session.expires_at ?? null
    }
  } catch {
    // Sem getSession no adaptador local — mobile usa o Bearer da request.
  }

  return {
    grantToken,
    accessToken,
    refreshToken,
    expiresAt,
  }
}
