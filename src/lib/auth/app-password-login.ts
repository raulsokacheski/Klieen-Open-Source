import 'server-only'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'

import { query, queryAdmin } from '@/lib/db/client'
import { createAppSession } from '@/lib/auth/app-session-store'
import { issueSignupConfirmToken } from '@/lib/auth/auth-email-tokens'
import { getActiveMfaGrantUserId } from '@/lib/auth/mfa-grant'
import { hasVerifiedTotpFactor } from '@/lib/auth/local-totp'
import { provisionAppUser } from '@/lib/auth/provision-app-user'
import { verifyPassword } from '@/lib/auth/password'
import { validatePasswordStrength } from '@/lib/auth/password-strength'
import {
  AUTHENTICATED_CLIENT_HOME,
  AUTHENTICATED_P_HOME,
  AUTHENTICATED_REGISTER_BUSINESS,
} from '@/lib/auth/mfa-session'
import { beginSessionLifetimeCookies } from '@/lib/auth/session-lifetime'
import { deliverAuthEmail } from '@/lib/email/auth-mail'
import { isSmtpEmailConfigured } from '@/lib/email/smtp-config'
import { normalizeBrazilLocalPhoneDigits } from '@/lib/phone/normalize-brazil-local-phone'
import type { SessionAal } from '@/lib/auth/session-token'

type UserLoginRow = {
  id: string
  password_hash: string | null
  is_business_account: boolean
  email_confirmed_at: string | null
}

function uniqueViolation(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === '23505'
}

async function resolvePostPasswordAal(userId: string): Promise<{ aal: SessionAal; mfaPending: boolean }> {
  const hasTotp = await hasVerifiedTotpFactor(userId)
  if (!hasTotp) {
    return { aal: 'aal1', mfaPending: false }
  }
  // Dispositivo confiado / grant ativo: sobe direto para aal2 (mesma UX do isMfaGateActive).
  const grantUserId = await getActiveMfaGrantUserId()
  if (grantUserId === userId) {
    return { aal: 'aal2', mfaPending: false }
  }
  return { aal: 'aal1', mfaPending: true }
}

export async function signInWithAppPassword(formData: FormData): Promise<{ error: string }> {
  const email = ((formData.get('email') as string | null) ?? '').trim().toLowerCase()
  const password = (formData.get('password') as string | null) ?? ''
  if (!email || !password) {
    return { error: 'E-mail ou senha incorretos.' }
  }

  const rows = await query<UserLoginRow>(
    `SELECT id, password_hash, is_business_account, email_confirmed_at
       FROM public.app_users
      WHERE lower(email) = $1`,
    [email],
  )
  const user = rows[0]
  if (!user?.password_hash || !verifyPassword(password, user.password_hash)) {
    return {
      error: 'E-mail ou senha incorretos. Neste ambiente a conta só existe se você a criou em Cadastrar.',
    }
  }

  if (!user.email_confirmed_at) {
    return {
      error:
        'Confirme seu e-mail antes de entrar. Abra a mensagem que enviamos e clique no link de confirmação.',
    }
  }

  // Só depois da senha ok: não vazar existência de MFA antes.
  const { aal, mfaPending } = await resolvePostPasswordAal(user.id)
  await createAppSession(user.id, user.is_business_account, { aal })
  await beginSessionLifetimeCookies()
  revalidatePath('/', 'layout')

  if (mfaPending) {
    redirect('/login/mfa')
  }

  redirect(user.is_business_account ? AUTHENTICATED_P_HOME : AUTHENTICATED_CLIENT_HOME)
}

export async function signUpWithAppPassword(formData: FormData): Promise<{ error: string }> {
  const name = ((formData.get('name') as string | null) ?? '').trim()
  const email = ((formData.get('email') as string | null) ?? '').trim().toLowerCase()
  const confirmEmail = ((formData.get('confirm_email') as string | null) ?? '').trim().toLowerCase()
  const password = (formData.get('password') as string | null) ?? ''
  const phoneRaw = ((formData.get('phone') as string | null) ?? '').trim()
  const registerAsBusiness = formData.get('register_as_business') === 'true'
  const acceptedTerms = formData.get('accepted_terms') === 'on'

  if (!acceptedTerms) {
    return { error: 'Você precisa aceitar os Termos de Uso e a Política de Privacidade para continuar.' }
  }
  if (!email) return { error: 'E-mail é obrigatório.' }
  if (email !== confirmEmail) return { error: 'Os e-mails não coincidem.' }
  if (!phoneRaw) return { error: 'Telefone é obrigatório.' }

  const phone = normalizeBrazilLocalPhoneDigits(phoneRaw)
  if (!phone || phone.length !== 11 || phone[2] !== '9') {
    return { error: 'Informe um celular válido com DDD (ex.: (41) 99999-9999).' }
  }

  const strengthError = validatePasswordStrength(password)
  if (strengthError) return { error: strengthError }

  const requireConfirm = isSmtpEmailConfigured()
  let userId: string

  try {
    const created = await provisionAppUser({
      email,
      password,
      fullName: name,
      phone,
      isBusinessAccount: registerAsBusiness,
      emailConfirmed: !requireConfirm,
    })
    userId = created.id

    if (requireConfirm) {
      const token = await issueSignupConfirmToken(userId)
      const sent = await deliverAuthEmail({ kind: 'signup', to: email, token })
      if (!sent.ok) {
        await queryAdmin('DELETE FROM auth.users WHERE id = $1', [userId])
        return { error: sent.error }
      }
    } else {
      await createAppSession(userId, registerAsBusiness, { aal: 'aal1' })
    }
  } catch (error) {
    if (uniqueViolation(error)) {
      return { error: 'Já existe uma conta com este e-mail.' }
    }
    console.error('cadastro local:', error instanceof Error ? error.message : 'falha')
    return { error: 'Não foi possível concluir o cadastro. Tente novamente.' }
  }

  if (requireConfirm) {
    redirect(`/register/check-email?email=${encodeURIComponent(email)}`)
  }

  await beginSessionLifetimeCookies()
  revalidatePath('/', 'layout')
  redirect(registerAsBusiness ? AUTHENTICATED_REGISTER_BUSINESS : AUTHENTICATED_CLIENT_HOME)
}
