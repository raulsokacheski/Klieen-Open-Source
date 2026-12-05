import { cache } from 'react'

import { readAppSessionUser } from '@/lib/auth/app-session-store'
import { isPostgresAuthEnabled } from '@/lib/auth/postgres-auth'

export type ServerUser = {
  id: string
  email: string | null
  user_metadata: { full_name?: string; is_business_account?: boolean } | null
}

/**
 * Usuário da sessão app (Postgres local), deduplicado por request.
 * Sem fallback para Supabase Cloud neste sandbox.
 */
export const getServerUser = cache(async (): Promise<ServerUser | null> => {
  if (!isPostgresAuthEnabled()) return null
  return readAppSessionUser()
})
