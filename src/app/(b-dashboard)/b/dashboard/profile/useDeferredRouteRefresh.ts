'use client'

import { useCallback, useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'

export function useDeferredRouteRefresh(delayMs = 180) {
  const router = useRouter()
  const timerRef = useRef<number | null>(null)

  const scheduleRefresh = useCallback(() => {
    if (timerRef.current) {
      window.clearTimeout(timerRef.current)
    }
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null
      router.refresh()
    }, delayMs)
  }, [delayMs, router])

  useEffect(() => {
    return () => {
      if (timerRef.current) {
        window.clearTimeout(timerRef.current)
        timerRef.current = null
      }
    }
  }, [])

  return scheduleRefresh
}
