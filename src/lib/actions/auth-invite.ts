'use server'

import { redirect } from 'next/navigation'
import { createClient } from '@/lib/db-client/server'
import { ensureUserProfileAfterSignup } from '@/lib/beta/signup-flow'
import { beginSessionLifetimeCookies } from '@/lib/auth/session-lifetime'

export type AcceptAuthInviteState = { error: string } | undefined

const INVITE_LINK_ERROR = 'Link inválido ou expirado. Peça um novo convite ao responsável.'

/**
 * Consome o token de convite Auth só no clique (GET da página não chama verifyOtp).
 * Convite de negócio existente cria o perfil sem código beta.
 */
export async function acceptAuthInvite(
  _prevState: AcceptAuthInviteState,
  formData: FormData,
): Promise<AcceptAuthInviteState> {
  const tokenHash = ((formData.get('token_hash') as string | null) ?? '').trim()
  if (!tokenHash || tokenHash.length < 16) {
    return { error: INVITE_LINK_ERROR }
  }

  const supabase = await createClient()
  const {
    data: { user: current },
  } = await supabase.auth.getUser()

  if (current && formData.get('sign_out_first') === '1') {
    await supabase.auth.signOut()
  }

  const { error } = await supabase.auth.verifyOtp({
    type: 'invite',
    token_hash: tokenHash,
  })
  if (error) {
    return { error: INVITE_LINK_ERROR }
  }

  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    return { error: INVITE_LINK_ERROR }
  }

  await ensureUserProfileAfterSignup({
    userId: user.id,
    fullName: typeof user.user_metadata?.full_name === 'string' ? user.user_metadata.full_name : '',
    createdAt: user.created_at,
  })
  await beginSessionLifetimeCookies()

  redirect('/reset-password?from=invite')
}
