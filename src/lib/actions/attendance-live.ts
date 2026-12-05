'use server'

import { cookies } from 'next/headers'

import { getServerUser } from '@/lib/auth/server-user'
import { ACTIVE_BUSINESS_COOKIE } from '@/lib/billing/prepare-plan-checkout'
import type { AttendanceLiveSnapshot } from '@/lib/booking/attendance-live-state'
import { SELECTED_PROFESSIONAL_COOKIE } from '@/lib/dashboard/selected-professional-filter'
import { createClient } from '@/lib/db-client/server'

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

const EMPTY_SNAPSHOT: AttendanceLiveSnapshot = { activeSession: null, booking: null }

type LiveScope = {
  businessId: string
  /** Recorte da tela do dashboard. Não autoriza — o RLS autoriza. */
  professionalId: string | null
}

async function readLiveScope(): Promise<LiveScope | null> {
  const user = await getServerUser()
  if (!user) return null

  const cookieStore = await cookies()
  const businessId = cookieStore.get(ACTIVE_BUSINESS_COOKIE)?.value ?? ''
  if (!UUID_RE.test(businessId)) return null

  const rawProfessionalId = cookieStore.get(SELECTED_PROFESSIONAL_COOKIE)?.value ?? ''
  return {
    businessId,
    professionalId: UUID_RE.test(rawProfessionalId) ? rawProfessionalId : null,
  }
}

/** Snapshot mínimo dos campos de sessão — poll entre abas e aparelhos. */
export async function getAttendanceLiveSnapshot(
  bookingId?: string | null,
): Promise<AttendanceLiveSnapshot> {
  const scope = await readLiveScope()
  if (!scope) return EMPTY_SNAPSHOT

  const supabase = await createClient()
  let activeQuery = supabase
    .from('booking_requests')
    .select('id, patient_name, session_started_at')
    .eq('business_id', scope.businessId)
    .not('session_started_at', 'is', null)
    .is('session_ended_at', null)
    .is('session_paused_at', null)
    .neq('status', 'done')
    .limit(1)

  if (scope.professionalId) {
    activeQuery = activeQuery.eq('professional_id', scope.professionalId)
  }

  const id = typeof bookingId === 'string' ? bookingId.trim() : ''
  // A tela aberta é este agendamento. O cookie do seletor não esconde a linha.
  const bookingQuery = UUID_RE.test(id)
    ? supabase
        .from('booking_requests')
        .select('id, session_started_at, session_ended_at, session_paused_at, status')
        .eq('id', id)
        .eq('business_id', scope.businessId)
        .maybeSingle()
    : null

  const [activeResult, bookingResult] = await Promise.all([
    activeQuery.maybeSingle(),
    bookingQuery,
  ])

  const active = activeResult.data
  const row = bookingResult?.data

  return {
    activeSession: active?.session_started_at
      ? {
          id: active.id as string,
          patient_name: String(active.patient_name ?? ''),
          session_started_at: active.session_started_at as string,
        }
      : null,
    booking: row
      ? {
          id: row.id as string,
          session_started_at: (row.session_started_at as string | null) ?? null,
          session_ended_at: (row.session_ended_at as string | null) ?? null,
          session_paused_at: (row.session_paused_at as string | null) ?? null,
          status: String(row.status ?? ''),
        }
      : null,
  }
}
