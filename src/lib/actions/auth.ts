'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/db-client/server'
import { normalizeBrazilLocalPhoneDigits } from '@/lib/phone/normalize-brazil-local-phone'
import { userCanChangeEmail } from '@/lib/auth/user-can-change-email'
import { userCanChangePassword } from '@/lib/auth/user-can-change-password'
import { isEmailMfaEnabled } from '@/lib/auth/mfa-method'
import { resolvePublicSiteOrigin } from '@/lib/site-url'
import { validatePasswordStrength } from '@/lib/auth/password-strength'
import { getVerifiedTotpFactorId } from '@/lib/auth/mfa-session'
import { verifyTotpCodeForCurrentUser } from '@/lib/actions/mfa'
import { verifyEmailOtpForUser } from '@/lib/auth/mfa-login-fallback'
import { revokeMfaGrantsForUser } from '@/lib/auth/mfa-grant'
import {
  clearSessionLifetimeCookies,
} from '@/lib/auth/session-lifetime'
import { normalizePatientDisplayName } from '@/lib/patients/normalize-patient-name'
import { signInWithAppPassword, signUpWithAppPassword } from '@/lib/auth/app-password-login'
import { destroyAppSession } from '@/lib/auth/app-session-store'

function getAppBaseUrl(): string {
  const origin = resolvePublicSiteOrigin()
  return origin.replace(/\/$/, '')
}

export type PasswordResetRequestState = { error: string } | { success: true } | undefined

export async function requestPasswordReset(
  _prevState: PasswordResetRequestState,
  formData: FormData
): Promise<PasswordResetRequestState> {
  const email = ((formData.get('email') as string | null) ?? '').trim().toLowerCase()

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { error: 'Informe um e-mail válido.' }
  }

  const supabase = await createClient()
  const redirectTo = `${getAppBaseUrl()}/auth/callback/reset-password`

  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo })

  if (error) {
    const msg = error.message ?? ''
    if (msg.toLowerCase().includes('rate limit') || msg.includes('security purposes') || msg.includes('over_email_send_rate_limit')) {
      return { error: 'Muitas tentativas. Aguarde alguns minutos e tente novamente.' }
    }
    return { error: 'Não foi possível enviar o e-mail. Tente novamente.' }
  }

  return { success: true }
}

export type UpdatePasswordState = { error: string } | undefined

export type ChangeAccountPasswordState = { error: string } | { success: true } | undefined

export type ChangeAccountEmailState =
  | { error: string }
  | { success: true; pendingEmail: string }
  | undefined

const EMAIL_FORMAT = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function mapPasswordUpdateError(error: { message?: string }): string {
  const msg = error.message ?? ''
  if (msg.includes('Password should be at least')) {
    return 'A senha é muito curta. Escolha uma senha mais segura.'
  }
  if (msg.toLowerCase().includes('same') && msg.toLowerCase().includes('password')) {
    return 'A nova senha deve ser diferente da senha atual.'
  }
  return 'Não foi possível alterar a senha. Tente novamente.'
}

function mapEmailChangeError(error: { message?: string }): string {
  const msg = error.message ?? ''
  if (
    msg.includes('User already registered') ||
    msg.includes('already been registered') ||
    msg.includes('already exists')
  ) {
    return 'Já existe uma conta com este e-mail.'
  }
  if (msg.toLowerCase().includes('same') && msg.toLowerCase().includes('email')) {
    return 'O novo e-mail deve ser diferente do e-mail atual.'
  }
  if (
    msg.toLowerCase().includes('rate limit') ||
    msg.includes('security purposes') ||
    msg.includes('over_email_send_rate_limit')
  ) {
    return 'Muitas tentativas. Aguarde alguns minutos e tente novamente.'
  }
  return 'Não foi possível solicitar a alteração de e-mail. Tente novamente.'
}

/** Alteração de e-mail em Configurações → Conta (sessão ativa + senha atual). */
export async function changeAccountEmail(
  _prevState: ChangeAccountEmailState,
  formData: FormData,
): Promise<ChangeAccountEmailState> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) return { error: 'Não autenticado.' }
  if (!user.email) return { error: 'Conta sem e-mail. Não é possível alterar o e-mail aqui.' }
  if (!userCanChangeEmail(user)) {
    return {
      error: 'Contas com login Google usam o e-mail vinculado ao Google. Altere-o nas configurações da sua conta Google.',
    }
  }

  const currentEmail = user.email.trim().toLowerCase()
  const newEmail = ((formData.get('new_email') as string | null) ?? '').trim().toLowerCase()
  const confirmEmail = ((formData.get('confirm_email') as string | null) ?? '').trim().toLowerCase()
  const currentPassword = (formData.get('current_password') as string | null) ?? ''

  if (!newEmail || !EMAIL_FORMAT.test(newEmail)) {
    return { error: 'Informe um e-mail válido.' }
  }
  if (newEmail !== confirmEmail) {
    return { error: 'Os e-mails não coincidem.' }
  }
  if (newEmail === currentEmail) {
    return { error: 'O novo e-mail deve ser diferente do e-mail atual.' }
  }
  if (!currentPassword) {
    return { error: 'Informe a senha atual.' }
  }

  const { error: verifyError } = await supabase.auth.signInWithPassword({
    email: currentEmail,
    password: currentPassword,
  })
  if (verifyError) {
    const msg = verifyError.message ?? ''
    if (msg.includes('Invalid login credentials')) {
      return { error: 'Senha atual incorreta.' }
    }
    if (msg.toLowerCase().includes('rate limit') || msg.includes('security purposes')) {
      return { error: 'Muitas tentativas. Aguarde alguns minutos e tente novamente.' }
    }
    return { error: 'Não foi possível validar a senha atual. Tente novamente.' }
  }

  const totpFactorId = await getVerifiedTotpFactorId(supabase)
  if (totpFactorId) {
    const mfaResult = await verifyTotpCodeForCurrentUser(
      supabase,
      formData.get('mfa_code') as string | null,
    )
    if ('error' in mfaResult) return { error: mfaResult.error }
  } else if (await isEmailMfaEnabled(user.id)) {
    const emailCode = (formData.get('email_mfa_code') as string | null)?.replace(/\s/g, '') ?? ''
    if (!/^\d{6,8}$/.test(emailCode)) {
      return { error: 'Informe o código enviado ao seu e-mail.' }
    }
    const emailMfaResult = await verifyEmailOtpForUser(
      supabase,
      user.id,
      currentEmail,
      emailCode,
    )
    if ('error' in emailMfaResult) return { error: emailMfaResult.error }
  }

  const emailRedirectTo = `${getAppBaseUrl()}/auth/callback`
  const { error } = await supabase.auth.updateUser(
    { email: newEmail },
    { emailRedirectTo },
  )
  if (error) return { error: mapEmailChangeError(error) }

  revalidatePath('/settings/conta')
  return { success: true, pendingEmail: newEmail }
}

/** Alteração de senha em Configurações → Conta (sessão ativa + senha atual). */
export async function changeAccountPassword(
  _prevState: ChangeAccountPasswordState,
  formData: FormData,
): Promise<ChangeAccountPasswordState> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) return { error: 'Não autenticado.' }
  if (!user.email) return { error: 'Conta sem e-mail. Não é possível alterar a senha aqui.' }
  if (!userCanChangePassword(user)) {
    return { error: 'Esta conta usa login social. Use recuperação de senha no login para definir uma senha.' }
  }

  const currentPassword = (formData.get('current_password') as string | null) ?? ''
  const password = (formData.get('password') as string | null) ?? ''
  const confirmPassword = (formData.get('confirm_password') as string | null) ?? ''

  if (!currentPassword) return { error: 'Informe a senha atual.' }
  if (password !== confirmPassword) return { error: 'As senhas não coincidem.' }

  const strengthError = validatePasswordStrength(password)
  if (strengthError) return { error: strengthError }

  const { error: verifyError } = await supabase.auth.signInWithPassword({
    email: user.email,
    password: currentPassword,
  })
  if (verifyError) {
    const msg = verifyError.message ?? ''
    if (msg.includes('Invalid login credentials')) {
      return { error: 'Senha atual incorreta.' }
    }
    if (msg.toLowerCase().includes('rate limit') || msg.includes('security purposes')) {
      return { error: 'Muitas tentativas. Aguarde alguns minutos e tente novamente.' }
    }
    return { error: 'Não foi possível validar a senha atual. Tente novamente.' }
  }

  const totpFactorId = await getVerifiedTotpFactorId(supabase)
  if (totpFactorId) {
    const mfaResult = await verifyTotpCodeForCurrentUser(
      supabase,
      formData.get('mfa_code') as string | null,
    )
    if ('error' in mfaResult) return { error: mfaResult.error }
  } else if (await isEmailMfaEnabled(user.id)) {
    const emailCode = (formData.get('email_mfa_code') as string | null)?.replace(/\s/g, '') ?? ''
    if (!/^\d{6,8}$/.test(emailCode)) {
      return { error: 'Informe o código enviado ao seu e-mail.' }
    }
    const emailMfaResult = await verifyEmailOtpForUser(
      supabase,
      user.id,
      user.email,
      emailCode,
    )
    if ('error' in emailMfaResult) return { error: emailMfaResult.error }
  }

  const { error } = await supabase.auth.updateUser({ password })
  if (error) return { error: mapPasswordUpdateError(error) }

  await revokeMfaGrantsForUser(user.id)

  revalidatePath('/settings/conta')
  return { success: true }
}

export async function updatePassword(
  _prevState: UpdatePasswordState,
  formData: FormData
): Promise<UpdatePasswordState> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    const fromInvite = formData.get('from') === 'invite'
    return {
      error: fromInvite
        ? 'Link inválido ou expirado. Peça um novo convite ao responsável.'
        : 'Link inválido ou expirado. Solicite uma nova recuperação de senha.',
    }
  }

  const password = (formData.get('password') as string | null) ?? ''
  const confirmPassword = (formData.get('confirm_password') as string | null) ?? ''

  if (password !== confirmPassword) {
    return { error: 'As senhas não coincidem.' }
  }

  const strengthError = validatePasswordStrength(password)
  if (strengthError) {
    return { error: strengthError }
  }

  const { error } = await supabase.auth.updateUser({ password })

  if (error) {
    return { error: mapPasswordUpdateError(error) }
  }

  await revokeMfaGrantsForUser(user.id)

  await supabase.auth.signOut()
  await clearSessionLifetimeCookies()
  revalidatePath('/', 'layout')
  const fromInvite = formData.get('from') === 'invite'
  redirect(
    fromInvite
      ? `/login?message=${encodeURIComponent('Senha definida. Entre com seu e-mail e a nova senha para ver o convite.')}`
      : '/login?message=Sua+senha+foi+alterada.+Entre+com+a+nova+senha.',
  )
}

/** Encerra sessão criada pelo link de recuperação antes de solicitar um novo e-mail. */
export async function abandonPasswordRecovery() {
  const supabase = await createClient()
  await supabase.auth.signOut()
  await clearSessionLifetimeCookies()
  revalidatePath('/', 'layout')
  redirect('/forgot-password')
}

export async function signIn(
  _prevState: { error: string } | undefined,
  formData: FormData
) {
  return signInWithAppPassword(formData)
}

export async function signUp(
  _prevState: { error: string } | undefined,
  formData: FormData
) {
  return signUpWithAppPassword(formData)
}

export async function signOut() {
  await signOutSession()
  redirect('/')
}

/** Encerra sessão sem redirect — para navegação client-side (ex.: login MFA). */
export async function signOutSession(): Promise<{ success: true }> {
  await destroyAppSession()
  await clearSessionLifetimeCookies()
  revalidatePath('/', 'layout')
  return { success: true }
}

/**
 * @deprecated Prefer POST /api/auth/google (cookie PKCE no route handler).
 */
export async function signInWithGoogle(_formData?: FormData) {
  redirect('/login?message=' + encodeURIComponent('Use o botão Google nesta página para entrar.'))
}

export type UserProfileState = { error: string } | { success: true } | undefined

export async function updateUserProfile(
  _prev: UserProfileState,
  formData: FormData
): Promise<UserProfileState> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Não autenticado.' }

  const full_name           = normalizePatientDisplayName((formData.get('full_name') as string | null) ?? '')
  const phoneRaw            = ((formData.get('phone')               as string | null) ?? '').trim()
  let phone: string | null = null
  if (phoneRaw) {
    const n = normalizeBrazilLocalPhoneDigits(phoneRaw)
    if (!n) return { error: 'Telefone inválido.' }
    phone = n
  }
  const birth_date          = (formData.get('birth_date')          as string | null)?.trim() ?? null
  const address_cep         = (formData.get('address_cep')         as string | null)?.trim() ?? ''
  const address_logradouro  = (formData.get('address_logradouro')  as string | null)?.trim() ?? ''
  const address_numero      = (formData.get('address_numero')      as string | null)?.trim() ?? ''
  const address_complemento = (formData.get('address_complemento') as string | null)?.trim() ?? ''
  const address_bairro      = (formData.get('address_bairro')      as string | null)?.trim() ?? ''
  const address_cidade      = (formData.get('address_cidade')      as string | null)?.trim() ?? ''
  const address_estado      = (formData.get('address_estado')      as string | null)?.trim().toUpperCase().slice(0, 2) ?? ''

  // Build the upsert payload
  const upsertPayload: Record<string, unknown> = {
    user_id: user.id,
    full_name,
    phone,
    birth_date: birth_date || null,
    address_cep,
    address_logradouro,
    address_numero,
    address_complemento,
    address_bairro,
    address_cidade,
    address_estado: address_estado || null,
  }

  // Upsert into user_profiles (RLS ensures only the authenticated user can write their own row)
  const { error: profileError } = await supabase
    .from('user_profiles')
    .upsert(upsertPayload, { onConflict: 'user_id' })

  if (profileError) return { error: 'Não foi possível salvar as alterações. Tente novamente.' }

  // Sync display name to auth metadata so the topbar stays current
  await supabase.auth.updateUser({ data: { full_name } })

  revalidatePath('/settings/perfil')
  return { success: true }
}