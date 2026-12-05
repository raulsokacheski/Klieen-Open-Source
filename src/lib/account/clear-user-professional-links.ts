import 'server-only'

import { createAdminClient } from '@/lib/db-client/admin'

/**
 * Remove vínculos de profissional em todos os negócios (ex.: exclusão de conta).
 * Usa service role e recebe `userId` do chamador: só para código de servidor que derivou o
 * usuário da sessão. Nunca exportar via 'use server'.
 */
export async function clearUserProfessionalLinks(
  userId: string,
  email?: string | null,
): Promise<void> {
  const admin = createAdminClient()
  const normalizedEmail = email?.trim().toLowerCase() ?? null

  await admin
    .from('business_professionals')
    .update({ linked_user_id: null, linked_user_email: null })
    .eq('linked_user_id', userId)

  if (normalizedEmail) {
    await admin
      .from('business_professionals')
      .update({ linked_user_email: null })
      .is('linked_user_id', null)
      .ilike('linked_user_email', normalizedEmail)
  }
}
