'use server'

import { ownedActiveBusinessId } from '@/lib/actions/local-business'
import { saoPauloNow } from '@/lib/booking/local-open-slots'
import { query } from '@/lib/db/client'

export type LocalTodayItem = {
  id: string
  patient_name: string
  preferred_time: string
  status: string
  service_name: string | null
  professional_name: string | null
  checked_in_at: string | null
  session_started_at: string | null
  session_ended_at: string | null
  session_paused_at: string | null
}

export type LocalToday = {
  date: string
  items: LocalTodayItem[]
  pendingCount: number
  openPatientName: string | null
}

export async function readLocalToday(): Promise<LocalToday> {
  const businessId = await ownedActiveBusinessId()
  const date = saoPauloNow().date
  if (!businessId) return { date, items: [], pendingCount: 0, openPatientName: null }

  const [items, counts, open] = await Promise.all([
    query<LocalTodayItem>(
      `SELECT id,
              patient_name,
              to_char(preferred_time, 'HH24:MI') AS preferred_time,
              status,
              service_name,
              professional_name,
              checked_in_at::text AS checked_in_at,
              session_started_at::text AS session_started_at,
              session_ended_at::text AS session_ended_at,
              session_paused_at::text AS session_paused_at
         FROM public.booking_requests
        WHERE business_id = $1
          AND preferred_date = $2::date
          AND status <> 'cancelled'
          AND preferred_time IS NOT NULL
        ORDER BY preferred_time`,
      [businessId, date],
    ),
    query<{ pending_count: number }>(
      `SELECT count(*)::int AS pending_count
         FROM public.booking_requests
        WHERE business_id = $1
          AND status = 'pending'`,
      [businessId],
    ),
    query<{ patient_name: string }>(
      `SELECT patient_name
         FROM public.booking_requests
        WHERE business_id = $1
          AND session_started_at IS NOT NULL
          AND session_ended_at IS NULL
          AND session_paused_at IS NULL
          AND status <> 'done'
        LIMIT 1`,
      [businessId],
    ),
  ])

  return {
    date,
    items,
    pendingCount: counts[0]?.pending_count ?? 0,
    openPatientName: open[0]?.patient_name ?? null,
  }
}
