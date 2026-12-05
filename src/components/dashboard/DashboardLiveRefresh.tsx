'use client'

import { useEffect, useRef } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { coalescedRouterRefresh } from '@/lib/navigation/coalesced-router-refresh'
import { useAttendanceLiveSync } from '@/hooks/useAttendanceLiveSync'
import { DASHBOARD_LIVE_POLL_MS } from '@/lib/booking/attendance-live-state'

/**
 * O layout do dashboard não remonta na navegação client-side.
 * Escuta início/fim de atendimento (outra aba ou outro aparelho) e atualiza chip/FAB/agenda.
 */
export function DashboardLiveRefresh() {
  const pathname = usePathname()
  const router = useRouter()
  const skipFirstNav = useRef(true)

  useEffect(() => {
    if (skipFirstNav.current) {
      skipFirstNav.current = false
      return
    }
    coalescedRouterRefresh(router)
  }, [pathname, router])

  useAttendanceLiveSync({
    pollMs: DASHBOARD_LIVE_POLL_MS,
    onChange: () => {
      coalescedRouterRefresh(router)
    },
  })

  return null
}
