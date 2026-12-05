import 'server-only'

import { createClient } from '@/lib/db-client/server'
import { getUserBusiness } from '@/lib/actions/business'

type OwnerBusiness = NonNullable<Awaited<ReturnType<typeof getUserBusiness>>>

/**
 * Garante sessão autenticada e negócio ativo pertencente ao usuário dono.
 * Não considera vínculos de profissional convidado.
 */
export async function requireBusinessOwner(): Promise<{ userId: string; business: OwnerBusiness }> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    throw new Error('Not authenticated')
  }

  const business = await getUserBusiness()
  if (!business) {
    throw new Error('Not authorized')
  }

  return { userId: user.id, business }
}
