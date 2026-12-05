import 'server-only'

import { cookies } from 'next/headers'
import type { SupabaseClient } from '@supabase/supabase-js'

import { isPostgresAuthEnabled } from '@/lib/auth/postgres-auth'
import { readAppSessionUser } from '@/lib/auth/app-session-store'
import { APP_SESSION_COOKIE } from '@/lib/auth/session-token'
import { createPgSupabase } from '@/lib/db/pg-supabase'

function assertPostgresSandbox() {
  if (!isPostgresAuthEnabled()) {
    throw new Error(
      'Postgres local é obrigatório neste sandbox (DATABASE_URL / POSTGRES_HOST). Supabase Cloud não é suportado.',
    )
  }
}

/** Cliente servidor — sempre adaptador Postgres local (`createPgSupabase`). */
export async function createClient(): Promise<SupabaseClient> {
  // cookies() antes do assert: no `next build` (Docker/Coolify) não há DATABASE_URL.
  // Sem opt-in dinâmico primeiro, o prerender quebra com o throw do sandbox.
  const store = await cookies()
  assertPostgresSandbox()
  const accessToken = store.get(APP_SESSION_COOKIE)?.value ?? null
  const user = await readAppSessionUser()
  return createPgSupabase({
    userId: user?.id ?? null,
    email: user?.email ?? null,
    accessToken,
  }) as unknown as SupabaseClient
}
