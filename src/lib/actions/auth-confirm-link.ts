'use server'

import { redirect } from 'next/navigation'
import type { EmailOtpType } from '@supabase/supabase-js'
import { createClient } from '@/lib/db-client/server'
import {
  AUTHENTICATED_CLIENT_HOME,
  AUTHENTICATED_REGISTER_BUSINESS,
} from '@/lib/auth/mfa-session'
import { beginSessionLifetimeCookies } from '@/lib/auth/session-lifetime'
import { applySubscriptionMaintenanceForUser } from '@/lib/billing/asaas/subscription-maintenance'
import { isMfaGateActive } from '@/lib/auth/mfa-fallback'

export type AuthConfirmLinkType = 'recovery' | 'signup' | 'email_change'

export type ConfirmAuthLinkState = { error: string } | undefined

const LINK_ERROR: Record<AuthConfirmLinkType, string> = {
  recovery: 'Link inválido ou expirado. Solicite uma nova recuperação de senha.',
  signup: 'Link inválido ou expirado. Faça o cadastro novamente ou peça um novo e-mail de confirmação.',
  email_change:
    'Link inválido ou expirado. Solicite a alteração de e-mail novamente em Configurações → Conta.',
}

function parseType(raw: FormDataEntryValue | null): AuthConfirmLinkType | null {
  const value = typeof raw === 'string' ? raw.trim() : ''
  if (value === 'recovery' || value === 'signup' || value === 'email_change') return value
  return null
}

/**
 * Consome token_hash só no clique (GET da página intermediária não chama verifyOtp).
 * Evita que scanners de e-mail queimem links one-shot antes do usuário.
 */
export async function confirmAuthLink(
  _prevState: ConfirmAuthLinkState,
  formData: FormData,
): Promise<ConfirmAuthLinkState> {
  const type = parseType(formData.get('type'))
  const tokenHash = ((formData.get('token_hash') as string | null) ?? '').trim()

  if (!type || !tokenHash || tokenHash.length < 16) {
    return { error: LINK_ERROR.recovery }
  }

  const supabase = await createClient()
  const otpType = type as EmailOtpType
  const { error } = await supabase.auth.verifyOtp({
    type: otpType,
    token_hash: tokenHash,
  })
  if (error) {
    return { error: LINK_ERROR[type] }
  }

  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    return { error: LINK_ERROR[type] }
  }

  await beginSessionLifetimeCookies()

  if (type === 'recovery') {
    redirect('/reset-password')
  }

  if (type === 'email_change') {
    const stillPending =
      typeof user.new_email === 'string' && user.new_email.trim() !== ''
    const message = stillPending
      ? 'Confirmação recebida. Verifique também o outro e-mail para concluir a alteração.'
      : 'E-mail alterado com sucesso.'
    redirect(`/settings/conta?message=${encodeURIComponent(message)}`)
  }

  // signup
  const isBusiness = user.user_metadata?.is_business_account === true
  const next = isBusiness ? AUTHENTICATED_REGISTER_BUSINESS : AUTHENTICATED_CLIENT_HOME
  if (await isMfaGateActive(supabase, user.id)) {
    redirect(`/login/mfa?next=${encodeURIComponent(next)}`)
  }
  await applySubscriptionMaintenanceForUser(user.id)
  redirect(next)
}
