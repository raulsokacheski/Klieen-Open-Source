'use client'

import { useAttendanceLiveSync } from '@/hooks/useAttendanceLiveSync'
import { ATTENDANCE_LIVE_POLL_MS } from '@/lib/booking/attendance-live-state'
import { toast } from '@/lib/toast'
import { coalescedRouterRefresh } from '@/lib/navigation/coalesced-router-refresh'
import { useRouter } from 'next/navigation'

type Props = {
  bookingId: string
  sessionStartedAt: string | null
  sessionEndedAt: string | null
  sessionPausedAt: string | null
  status: string
}

/** Mantém a tela de atendimento alinhada se outra aba/dispositivo iniciar, pausar ou encerrar. */
export function AttendanceLiveGuard({
  bookingId,
  sessionStartedAt,
  sessionEndedAt,
  sessionPausedAt,
  status,
}: Props) {
  const router = useRouter()

  useAttendanceLiveSync({
    booking: {
      id: bookingId,
      session_started_at: sessionStartedAt,
      session_ended_at: sessionEndedAt,
      session_paused_at: sessionPausedAt,
      status,
    },
    pollMs: ATTENDANCE_LIVE_POLL_MS,
    onChange: (change) => {
      if (change.kind === 'ended') {
        if (!sessionEndedAt) {
          toast.info('Este atendimento foi encerrado em outro dispositivo.')
        }
        coalescedRouterRefresh(router)
        return
      }
      if (change.kind === 'paused') {
        if (!sessionPausedAt) {
          toast.info('Este atendimento foi pausado em outro dispositivo.')
        }
        coalescedRouterRefresh(router)
        return
      }
      if (change.kind === 'resumed' || change.kind === 'started') {
        coalescedRouterRefresh(router)
      }
    },
  })

  return null
}
