'use server'

import { readActiveBusinessId } from '@/lib/actions/local-business'
import { getServerUser } from '@/lib/auth/server-user'
import { formatLocalLiveRevision, type LocalLiveCounters } from '@/lib/booking/local-live-revision'
import { query } from '@/lib/db/client'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * Checagem leve do painel local. Só contadores e carimbos de sessão,
 * no consultório do usuário da sessão. Sem reler profissionais nem ficha.
 */
export async function readLocalLiveRevision(): Promise<string | null> {
  try {
    const user = await getServerUser()
    const businessId = await readActiveBusinessId()
    if (!user || !businessId || !UUID_RE.test(businessId)) return null
    const rows = await query<LocalLiveCounters>(
      `SELECT count(*) FILTER (WHERE br.status <> 'cancelled')::int AS active_count,
              count(*) FILTER (WHERE br.status = 'pending')::int AS pending_count,
              count(*) FILTER (
                WHERE br.session_started_at IS NOT NULL
                  AND br.session_ended_at IS NULL
                  AND br.session_paused_at IS NULL
                  AND br.status <> 'done'
              )::int AS open_count,
              count(*) FILTER (
                WHERE br.session_started_at IS NOT NULL
                  AND br.session_ended_at IS NULL
                  AND br.session_paused_at IS NOT NULL
                  AND br.status <> 'done'
              )::int AS paused_count,
              coalesce(max(br.created_at)::text, '') AS max_created,
              coalesce(max(br.session_started_at)::text, '') AS max_started,
              coalesce(max(br.session_ended_at)::text, '') AS max_ended,
              coalesce(max(br.checked_in_at)::text, '') AS max_checked,
              coalesce(max(br.session_paused_at)::text, '') AS max_paused
         FROM public.booking_requests br
         JOIN public.businesses b
           ON b.id = br.business_id
          AND b.user_id = $2
        WHERE br.business_id = $1`,
      [businessId, user.id],
    )
    const row = rows[0]
    if (!row) return null
    return formatLocalLiveRevision(row)
  } catch (error) {
    console.error('Postgres live:', error instanceof Error ? error.message : 'falha')
    return null
  }
}
