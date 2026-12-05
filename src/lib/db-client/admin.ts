import type { SupabaseClient } from '@supabase/supabase-js'

import { isPostgresAuthEnabled } from '@/lib/auth/postgres-auth'
import { createPgSupabase } from '@/lib/db/pg-supabase'

/**
 * Cliente privilegiado — somente no servidor.
 * Postgres local: papel dono do banco (equivalente ao service role).
 */
export function createAdminClient(): SupabaseClient {
  if (!isPostgresAuthEnabled()) {
    throw new Error(
      'Postgres local é obrigatório neste sandbox (DATABASE_URL / POSTGRES_HOST). Supabase Cloud não é suportado.',
    )
  }

  return createPgSupabase({ userId: null, admin: true }) as unknown as SupabaseClient
}
