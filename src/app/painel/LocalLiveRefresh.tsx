'use client'

import { useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'

import { readLocalLiveRevision } from '@/lib/actions/local-attendance-live'
import { DASHBOARD_LIVE_POLL_MS } from '@/lib/booking/attendance-live-state'
import { coalescedRouterRefresh } from '@/lib/navigation/coalesced-router-refresh'

type Props = {
  revision: string
}

/** Aba visível acompanha início, check-in e encerramento no outro aparelho. */
export function LocalLiveRefresh({ revision }: Props) {
  const router = useRouter()
  const seen = useRef(revision)

  useEffect(() => {
    seen.current = revision
  }, [revision])

  useEffect(() => {
    let cancelled = false

    const pull = async () => {
      if (cancelled || document.visibilityState === 'hidden') return
      const next = await readLocalLiveRevision()
      if (cancelled || !next || next === seen.current) return
      seen.current = next
      coalescedRouterRefresh(router)
    }

    const timer = window.setInterval(() => {
      void pull()
    }, DASHBOARD_LIVE_POLL_MS)

    const onVisible = () => {
      if (document.visibilityState === 'visible') void pull()
    }
    document.addEventListener('visibilitychange', onVisible)

    return () => {
      cancelled = true
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [router])

  return null
}
