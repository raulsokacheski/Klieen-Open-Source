'use client'

import { useEffect, useRef } from 'react'
import { getAttendanceLiveSnapshot } from '@/lib/actions/attendance-live'
import {
  isLocalAttendanceLiveEcho,
  subscribeAttendanceLiveEvents,
  type AttendanceLiveBroadcast,
} from '@/lib/booking/attendance-live-broadcast'
import {
  diffActiveSessionId,
  diffAttendanceLiveBooking,
  type AttendanceLiveBooking,
  type AttendanceLiveChange,
} from '@/lib/booking/attendance-live-state'

type AppPlugin = {
  addListener: (
    event: string,
    cb: (state: { isActive: boolean }) => void,
  ) => Promise<{ remove: () => void }> | { remove: () => void }
}

type KnownBooking = {
  id: string
  session_started_at: string | null
  session_ended_at: string | null
  session_paused_at?: string | null
  status?: string
}

export function useAttendanceLiveSync(opts: {
  booking?: KnownBooking | null
  pollMs: number
  onChange: (change: AttendanceLiveChange) => void
}): void {
  const { booking, pollMs, onChange } = opts
  const bookingId = booking?.id ?? null
  const onChangeRef = useRef(onChange)
  onChangeRef.current = onChange
  const bookingSnapRef = useRef<AttendanceLiveBooking | null>(
    booking
      ? {
          id: booking.id,
          session_started_at: booking.session_started_at,
          session_ended_at: booking.session_ended_at,
          session_paused_at: booking.session_paused_at ?? null,
          status: booking.status ?? '',
        }
      : null,
  )

  useEffect(() => {
    if (!booking) {
      bookingSnapRef.current = null
      return
    }
    bookingSnapRef.current = {
      id: booking.id,
      session_started_at: booking.session_started_at,
      session_ended_at: booking.session_ended_at,
      session_paused_at: booking.session_paused_at ?? null,
      status: booking.status ?? '',
    }
  }, [
    booking?.id,
    booking?.session_started_at,
    booking?.session_ended_at,
    booking?.session_paused_at,
    booking?.status,
  ])

  useEffect(() => {
    let cancelled = false
    let inFlight = false
    let primed = false
    const activeIdRef = { current: null as string | null }

    const emit = (change: AttendanceLiveChange | null) => {
      if (!change || cancelled) return
      onChangeRef.current(change)
    }

    const pull = async () => {
      if (cancelled || inFlight) return
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return
      inFlight = true
      try {
        const snap = await getAttendanceLiveSnapshot(bookingId)
        if (cancelled) return

        const bookingChange = diffAttendanceLiveBooking(bookingSnapRef.current, snap.booking)
        if (snap.booking) bookingSnapRef.current = snap.booking

        const nextActiveId = snap.activeSession?.id ?? null
        const activeChange = primed
          ? diffActiveSessionId(activeIdRef.current, nextActiveId)
          : null
        activeIdRef.current = nextActiveId
        primed = true

        if (bookingChange) emit(bookingChange)
        if (activeChange) emit(activeChange)
      } finally {
        inFlight = false
      }
    }

    const onBroadcast = (event: AttendanceLiveBroadcast) => {
      if (isLocalAttendanceLiveEcho(event)) return
      void pull()
    }

    const unsubscribe = subscribeAttendanceLiveEvents(onBroadcast)
    void pull()

    const timer = window.setInterval(() => {
      void pull()
    }, pollMs)

    const onVisible = () => {
      if (document.visibilityState === 'visible') void pull()
    }
    document.addEventListener('visibilitychange', onVisible)

    const App = (window.Capacitor?.Plugins as { App?: AppPlugin } | undefined)?.App
    let capHandle: { remove: () => void } | undefined
    const setupCap = async () => {
      if (!App?.addListener) return
      const listener = await App.addListener('appStateChange', ({ isActive }) => {
        if (isActive) void pull()
      })
      if (cancelled) listener.remove()
      else capHandle = listener
    }
    void setupCap()

    return () => {
      cancelled = true
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
      unsubscribe()
      capHandle?.remove()
    }
  }, [bookingId, pollMs])
}
