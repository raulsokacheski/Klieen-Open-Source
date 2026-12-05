'use server'

import { revalidatePath } from 'next/cache'
import { headers } from 'next/headers'
import type { User } from '@supabase/supabase-js'
import { createClient } from '@/lib/db-client/server'
import { elevateAppSessionToAal2 } from '@/lib/auth/app-session-store'
import { collectTotpFactors, isVerifiedTotpFactor } from '@/lib/auth/mfa-factors'
import {
  getVerifiedTotpFactorId,
  needsMfaVerificationStep,
  resolvePostLoginPath,
} from '@/lib/auth/mfa-session'

import {
  assertMfaStepPending,
  completeLoginWithBackupCode,
  completeLoginWithEmailOtp,
  sendAccountEmailOtp,
  sendLoginEmailOtpForUser,
  verifyEmailOtpForUser,
} from '@/lib/auth/mfa-login-fallback'
import {
  createFreshBackupCodes,
  clearEmailMfaRateData,
  clearTotpMfaData,
  clearUserMfaFallbackData,
  ensureUserMfaSettings,
  isMfaGateActive,
} from '@/lib/auth/mfa-fallback'
import {
  consumeMfaGrantForUser,
  createTrustedDeviceGrant,
  revokeAllTrustedDeviceGrants,
  revokeMfaGrantsForUser,
  revokeTrustedDeviceGrant,
} from '@/lib/auth/mfa-grant'
import {
  isEmailMfaEnabled,
  setEmailMfaEnabled,
  setUserMfaMethod,
} from '@/lib/auth/mfa-method'
import { applySubscriptionMaintenanceForUser } from '@/lib/billing/asaas/subscription-maintenance'

export type MfaActionState =
  | { error: string }
  | { success: true; backupCodes?: string[]; redirectTo?: string }
  | undefined

async function mfaLoginSuccessRedirect(
  supabase: Awaited<ReturnType<typeof createClient>>,
  user: User,
  rawNext: string | null,
): Promise<{ success: true; redirectTo: string }> {
  revalidatePath('/', 'layout')
  await applySubscriptionMaintenanceForUser(user.id)
  const redirectTo = await resolvePostLoginPath(supabase, user, rawNext)
  return { success: true, redirectTo }
}

export type EnrollTotpResult =
  | { error: string }
  | { factorId: string; qrCode: string; secret: string }

function mapMfaError(message: string): string {
  const msg = message.toLowerCase()
  if (
    msg.includes('ainda não está disponível') ||
    msg.includes('ainda nao esta disponivel') ||
    msg.includes('não está disponível neste ambiente') ||
    msg.includes('nao esta disponivel neste ambiente')
  ) {
    return 'Autenticação em dois fatores (TOTP) ainda não está disponível neste ambiente local.'
  }
  if (msg.includes('mfa') && (msg.includes('disabled') || msg.includes('not enabled'))) {
    return 'Autenticação em dois fatores não está habilitada no projeto. Contate o suporte.'
  }
  if (msg.includes('already') && msg.includes('factor')) {
    return 'Não foi possível iniciar uma nova configuração. Tente novamente em alguns segundos.'
  }
  if (msg.includes('invalid') || msg.includes('otp')) {
    return 'Código inválido. Verifique o app autenticador e tente novamente.'
  }
  return 'Não foi possível concluir a operação. Tente novamente.'
}

async function removeUnverifiedTotpFactors(
  supabase: Awaited<ReturnType<typeof createClient>>,
): Promise<string | null> {
  const { data, error } = await supabase.auth.mfa.listFactors()
  if (error) return mapMfaError(error.message)

  const pending = collectTotpFactors(data).filter((f) => !isVerifiedTotpFactor(f))
  for (const factor of pending) {
    const { error: unenrollError } = await supabase.auth.mfa.unenroll({ factorId: factor.id })
    if (unenrollError) return mapMfaError(unenrollError.message)
  }
  return null
}

export async function enrollTotpFactor(): Promise<EnrollTotpResult> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { error: 'Não autenticado.' }

  const { data: existing } = await supabase.auth.mfa.listFactors()
  const factors = collectTotpFactors(existing)
  const verified = factors.find(isVerifiedTotpFactor)
  if (verified) return { error: 'A autenticação em dois fatores já está ativa.' }

  const cleanupError = await removeUnverifiedTotpFactors(supabase)
  if (cleanupError) return { error: cleanupError }

  const tryEnroll = async () =>
    supabase.auth.mfa.enroll({
      factorType: 'totp',
      friendlyName: 'App autenticador',
    })

  let { data, error } = await tryEnroll()

  if (error?.message && error.message.toLowerCase().includes('already')) {
    const retryCleanup = await removeUnverifiedTotpFactors(supabase)
    if (retryCleanup) return { error: retryCleanup }
    ;({ data, error } = await tryEnroll())
  }

  if (error || !data?.totp) {
    return { error: mapMfaError(error?.message ?? 'enroll failed') }
  }

  return {
    factorId: data.id,
    qrCode: data.totp.qr_code,
    secret: data.totp.secret,
  }
}

export async function verifyTotpEnrollment(
  _prev: MfaActionState,
  formData: FormData,
): Promise<MfaActionState> {
  const factorId = (formData.get('factor_id') as string | null)?.trim() ?? ''
  const code = (formData.get('code') as string | null)?.replace(/\s/g, '') ?? ''

  if (!factorId) return { error: 'Sessão de configuração inválida. Tente ativar novamente.' }
  if (!/^\d{6}$/.test(code)) return { error: 'Informe o código de 6 dígitos do app autenticador.' }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { error: 'Não autenticado.' }

  const { data: challenge, error: challengeError } = await supabase.auth.mfa.challenge({
    factorId,
  })
  if (challengeError || !challenge) {
    return { error: mapMfaError(challengeError?.message ?? 'challenge failed') }
  }

  const { error: verifyError } = await supabase.auth.mfa.verify({
    factorId,
    challengeId: challenge.id,
    code,
  })
  if (verifyError) {
    return { error: mapMfaError(verifyError.message) }
  }

  let backupCodes: string[] = []
  try {
    backupCodes = await createFreshBackupCodes(user.id)
    await setUserMfaMethod(user.id, 'totp')
  } catch {
    return { error: '2FA ativado, mas não foi possível concluir a configuração. Tente em Conta.' }
  }

  revalidatePath('/settings/conta')
  return { success: true, backupCodes }
}

export async function unenrollTotpFactor(
  _prev: MfaActionState,
  formData: FormData,
): Promise<MfaActionState> {
  const factorId = (formData.get('factor_id') as string | null)?.trim() ?? ''
  if (!factorId) return { error: 'Fator inválido.' }

  const code = (formData.get('code') as string | null)?.replace(/\s/g, '') ?? ''
  if (!/^\d{6}$/.test(code)) {
    return { error: 'Informe o código de 6 dígitos para confirmar a desativação.' }
  }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { error: 'Não autenticado.' }

  const { data: challenge, error: challengeError } = await supabase.auth.mfa.challenge({
    factorId,
  })
  if (challengeError || !challenge) {
    return { error: mapMfaError(challengeError?.message ?? 'challenge failed') }
  }

  const { error: verifyError } = await supabase.auth.mfa.verify({
    factorId,
    challengeId: challenge.id,
    code,
  })
  if (verifyError) {
    return { error: mapMfaError(verifyError.message) }
  }

  const { error: unenrollError } = await supabase.auth.mfa.unenroll({ factorId })
  if (unenrollError) {
    return { error: mapMfaError(unenrollError.message) }
  }

  await clearTotpMfaData(user.id)
  await revokeMfaGrantsForUser(user.id)

  if (await isEmailMfaEnabled(user.id)) {
    await setUserMfaMethod(user.id, 'email')
  } else {
    await clearUserMfaFallbackData(user.id)
  }

  revalidatePath('/settings/conta')
  return { success: true }
}

/** Remove configuração TOTP não finalizada (ex.: QR gerado mas código não confirmado). */
/** Segundo passo do login: valida TOTP e eleva a sessão para AAL2. */
export async function verifyMfaLogin(
  _prev: MfaActionState,
  formData: FormData,
): Promise<MfaActionState> {
  const code = (formData.get('code') as string | null)?.replace(/\s/g, '') ?? ''
  if (!/^\d{6}$/.test(code)) {
    return { error: 'Informe o código de 6 dígitos do app autenticador.' }
  }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { error: 'Sessão expirada. Entre novamente com e-mail e senha.' }

  if (!(await needsMfaVerificationStep(supabase))) {
    return mfaLoginSuccessRedirect(
      supabase,
      user,
      formData.get('next') as string | null,
    )
  }

  const factorId = await getVerifiedTotpFactorId(supabase)
  if (!factorId) {
    return { error: 'Autenticação em dois fatores não está configurada.' }
  }

  const { data: challenge, error: challengeError } = await supabase.auth.mfa.challenge({
    factorId,
  })
  if (challengeError || !challenge) {
    return { error: mapMfaError(challengeError?.message ?? 'challenge failed') }
  }

  const { error: verifyError } = await supabase.auth.mfa.verify({
    factorId,
    challengeId: challenge.id,
    code,
  })
  if (verifyError) {
    return { error: mapMfaError(verifyError.message) }
  }

  const trustDevice = formData.get('trust_device') === 'on'
  if (trustDevice) {
    const headersList = await headers()
    const userAgent = headersList.get('user-agent') ?? ''
    await createTrustedDeviceGrant(user.id, userAgent)
  } else {
    await consumeMfaGrantForUser(user.id)
  }

  // Garante aal2 no cookie mesmo se o adaptador já elevou no verify.
  await elevateAppSessionToAal2()

  return mfaLoginSuccessRedirect(
    supabase,
    user,
    formData.get('next') as string | null,
  )
}

/** Revoga um dispositivo confiado (Configurações → Conta). */
export async function revokeTrustedDeviceAction(
  _prev: MfaActionState,
  formData: FormData,
): Promise<MfaActionState> {
  const grantId = (formData.get('grant_id') as string | null)?.trim() ?? ''
  if (!grantId) return { error: 'Dispositivo inválido.' }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { error: 'Não autenticado.' }

  const result = await revokeTrustedDeviceGrant(user.id, grantId)
  if ('error' in result) return { error: result.error }

  revalidatePath('/settings/conta')
  return { success: true }
}

/** Revoga todos os dispositivos confiados da conta. */
export async function revokeAllTrustedDevicesAction(
  _prev: MfaActionState,
  _formData: FormData,
): Promise<MfaActionState> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { error: 'Não autenticado.' }

  await revokeAllTrustedDeviceGrants(user.id)

  revalidatePath('/settings/conta')
  return { success: true }
}

/** Login MFA: código de backup (uso único). */
export async function verifyMfaLoginBackupCode(
  _prev: MfaActionState,
  formData: FormData,
): Promise<MfaActionState> {
  const rawCode = (formData.get('backup_code') as string | null) ?? ''
  if (!rawCode.trim()) {
    return { error: 'Informe um código de backup.' }
  }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { error: 'Sessão expirada. Entre novamente com e-mail e senha.' }

  if (!(await needsMfaVerificationStep(supabase))) {
    return mfaLoginSuccessRedirect(
      supabase,
      user,
      formData.get('next') as string | null,
    )
  }

  const result = await completeLoginWithBackupCode(user.id, rawCode)
  if ('error' in result) {
    return { error: result.error }
  }

  await elevateAppSessionToAal2()

  return mfaLoginSuccessRedirect(
    supabase,
    user,
    formData.get('next') as string | null,
  )
}

export type MfaEmailOtpSendState = { error: string } | { success: true } | undefined

function stripDebugOtp(
  result: Awaited<ReturnType<typeof sendAccountEmailOtp>>,
): MfaEmailOtpSendState {
  if ('error' in result) return { error: result.error }
  return { success: true }
}

/** Envia OTP por e-mail (e-mail da conta) para fallback no login MFA. */
export async function sendMfaLoginEmailOtp(): Promise<MfaEmailOtpSendState> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user?.email) {
    return { error: 'Sessão expirada. Entre novamente com e-mail e senha.' }
  }

  const pendingError = await assertMfaStepPending(supabase, user.id)
  if (pendingError) return pendingError

  return stripDebugOtp(await sendLoginEmailOtpForUser(user.id, user.email))
}

/** Login MFA: valida OTP enviado ao e-mail da conta. */
export async function verifyMfaLoginEmailOtp(
  _prev: MfaActionState,
  formData: FormData,
): Promise<MfaActionState> {
  const code = (formData.get('code') as string | null)?.replace(/\s/g, '') ?? ''
  if (!/^\d{6,8}$/.test(code)) {
    return { error: 'Informe o código recebido por e-mail.' }
  }

  const supabase = await createClient()
  const {
    data: { user: userBefore },
  } = await supabase.auth.getUser()
  if (!userBefore?.email) {
    return { error: 'Sessão expirada. Entre novamente com e-mail e senha.' }
  }

  if (!(await isMfaGateActive(supabase, userBefore.id))) {
    return mfaLoginSuccessRedirect(
      supabase,
      userBefore,
      formData.get('next') as string | null,
    )
  }

  const result = await completeLoginWithEmailOtp(
    supabase,
    userBefore.id,
    userBefore.email,
    code,
  )
  if ('error' in result) {
    return { error: result.error }
  }

  await elevateAppSessionToAal2()

  return mfaLoginSuccessRedirect(
    supabase,
    userBefore,
    formData.get('next') as string | null,
  )
}

/** Regenera códigos de backup (exige TOTP). */
export async function regenerateMfaBackupCodes(
  _prev: MfaActionState,
  formData: FormData,
): Promise<MfaActionState> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { error: 'Não autenticado.' }

  const mfaResult = await verifyTotpCodeForCurrentUser(
    supabase,
    formData.get('code') as string | null,
  )
  if ('error' in mfaResult) return { error: mfaResult.error }

  try {
    const backupCodes = await createFreshBackupCodes(user.id)
    revalidatePath('/settings/conta')
    return { success: true, backupCodes }
  } catch {
    return { error: 'Não foi possível regenerar os códigos. Tente novamente.' }
  }
}

/** Valida código TOTP do fator verificado da sessão atual (operações sensíveis em Conta). */
export async function verifyTotpCodeForCurrentUser(
  supabase: Awaited<ReturnType<typeof createClient>>,
  rawCode: string | null | undefined,
): Promise<{ error: string } | { success: true }> {
  const code = (rawCode ?? '').replace(/\s/g, '')
  if (!/^\d{6}$/.test(code)) {
    return { error: 'Informe o código de 6 dígitos do app autenticador.' }
  }

  const factorId = await getVerifiedTotpFactorId(supabase)
  if (!factorId) {
    return { error: 'Autenticação em dois fatores não está configurada.' }
  }

  const { data: challenge, error: challengeError } = await supabase.auth.mfa.challenge({
    factorId,
  })
  if (challengeError || !challenge) {
    return { error: mapMfaError(challengeError?.message ?? 'challenge failed') }
  }

  const { error: verifyError } = await supabase.auth.mfa.verify({
    factorId,
    challengeId: challenge.id,
    code,
  })
  if (verifyError) {
    return { error: mapMfaError(verifyError.message) }
  }

  return { success: true }
}

export async function cancelPendingTotpEnrollment(): Promise<MfaActionState> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { error: 'Não autenticado.' }

  const cleanupError = await removeUnverifiedTotpFactors(supabase)
  if (cleanupError) return { error: cleanupError }

  revalidatePath('/settings/conta')
  return { success: true }
}

export type MfaEmailEnrollSendState = { error: string } | { success: true } | undefined

/** Envia OTP para ativar 2FA por e-mail em Conta. */
export async function sendEmailMfaEnrollmentOtp(): Promise<MfaEmailEnrollSendState> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user?.email) return { error: 'Não autenticado.' }

  const totpStatus = await getVerifiedTotpFactorId(supabase)
  if (await isEmailMfaEnabled(user.id)) {
    return { error: 'A verificação por e-mail já está ativa.' }
  }

  if (!totpStatus) {
    const cleanupError = await removeUnverifiedTotpFactors(supabase)
    if (cleanupError) return { error: cleanupError }
  }

  return stripDebugOtp(await sendAccountEmailOtp(user.id, user.email))
}

/** Envia OTP para confirmar troca de e-mail (2FA por e-mail ativo). */
export async function sendChangeEmailMfaOtp(): Promise<MfaEmailEnrollSendState> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user?.email) return { error: 'Não autenticado.' }

  if (!(await isEmailMfaEnabled(user.id))) {
    return { error: 'Confirmação por e-mail não aplicável.' }
  }

  return stripDebugOtp(await sendAccountEmailOtp(user.id, user.email))
}

/** Envia OTP para confirmar troca de senha (2FA por e-mail ativo). */
export async function sendChangePasswordMfaOtp(): Promise<MfaEmailEnrollSendState> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user?.email) return { error: 'Não autenticado.' }

  if (!(await isEmailMfaEnabled(user.id))) {
    return { error: 'Confirmação por e-mail não aplicável.' }
  }

  return stripDebugOtp(await sendAccountEmailOtp(user.id, user.email))
}

/** Confirma OTP e ativa 2FA por e-mail. */
export async function verifyEmailMfaEnrollment(
  _prev: MfaActionState,
  formData: FormData,
): Promise<MfaActionState> {
  const code = (formData.get('code') as string | null)?.replace(/\s/g, '') ?? ''
  if (!/^\d{6,8}$/.test(code)) {
    return { error: 'Informe o código recebido por e-mail.' }
  }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user?.email) return { error: 'Não autenticado.' }

  const verified = await verifyEmailOtpForUser(supabase, user.id, user.email, code)
  if ('error' in verified) return { error: verified.error }

  try {
    await ensureUserMfaSettings(user.id)
    await setEmailMfaEnabled(user.id, true)
    const totpActive = await getVerifiedTotpFactorId(supabase)
    await setUserMfaMethod(user.id, totpActive ? 'totp' : 'email')
  } catch {
    return { error: 'Não foi possível ativar a verificação por e-mail. Tente novamente.' }
  }

  revalidatePath('/settings/conta')
  return { success: true }
}

/** Desativa 2FA por e-mail (confirma com código enviado ao e-mail). */
export async function sendEmailMfaDisableOtp(): Promise<MfaEmailEnrollSendState> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user?.email) return { error: 'Não autenticado.' }

  if (!(await isEmailMfaEnabled(user.id))) {
    return { error: 'A verificação por e-mail não está ativa.' }
  }

  return stripDebugOtp(await sendAccountEmailOtp(user.id, user.email))
}

export async function unenrollEmailMfa(
  _prev: MfaActionState,
  formData: FormData,
): Promise<MfaActionState> {
  const code = (formData.get('code') as string | null)?.replace(/\s/g, '') ?? ''
  if (!/^\d{6,8}$/.test(code)) {
    return { error: 'Informe o código recebido por e-mail.' }
  }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user?.email) return { error: 'Não autenticado.' }

  if (!(await isEmailMfaEnabled(user.id))) {
    return { error: 'A verificação por e-mail não está ativa.' }
  }

  const verified = await verifyEmailOtpForUser(supabase, user.id, user.email, code)
  if ('error' in verified) return { error: verified.error }

  const totpActive = await getVerifiedTotpFactorId(supabase)
  if (totpActive) {
    await setEmailMfaEnabled(user.id, false)
    await setUserMfaMethod(user.id, 'totp')
    await clearEmailMfaRateData(user.id)
  } else {
    await clearUserMfaFallbackData(user.id)
  }

  revalidatePath('/settings/conta')
  return { success: true }
}
