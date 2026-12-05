export const ATTENDANCE_LIVE_POLL_MS = 4_000
export const DASHBOARD_LIVE_POLL_MS = 8_000

export type AttendanceLiveBooking = {
  id: string
  session_started_at: string | null
  session_ended_at: string | null
  session_paused_at: string | null
  status: string
}

export type AttendanceLiveSnapshot = {
  activeSession: {
    id: string
    patient_name: string
    session_started_at: string
  } | null
  booking: AttendanceLiveBooking | null
}

export type AttendanceLiveChange =
  | { kind: 'started'; bookingId: string }
  | { kind: 'ended'; bookingId: string }
  | { kind: 'paused'; bookingId: string }
  | { kind: 'resumed'; bookingId: string }
  | { kind: 'active-session'; bookingId: string | null }

export function diffAttendanceLiveBooking(
  prev: AttendanceLiveBooking | null,
  next: AttendanceLiveBooking | null,
): Extract<
  AttendanceLiveChange,
  { kind: 'started' | 'ended' | 'paused' | 'resumed' }
> | null {
  if (!next) return null
  if (prev && prev.id !== next.id) return null

  const wasEnded = Boolean(prev?.session_ended_at) || prev?.status === 'done'
  const isEnded = Boolean(next.session_ended_at) || next.status === 'done'
  if (!wasEnded && isEnded) {
    return { kind: 'ended', bookingId: next.id }
  }

  if (!prev?.session_started_at && next.session_started_at) {
    return { kind: 'started', bookingId: next.id }
  }

  const wasPaused = Boolean(prev?.session_paused_at)
  const isPaused = Boolean(next.session_paused_at)
  if (!wasEnded && !isEnded && prev?.session_started_at && next.session_started_at) {
    if (!wasPaused && isPaused) {
      return { kind: 'paused', bookingId: next.id }
    }
    if (wasPaused && !isPaused) {
      return { kind: 'resumed', bookingId: next.id }
    }
  }

  return null
}

export function diffActiveSessionId(
  prevId: string | null,
  nextId: string | null,
): Extract<AttendanceLiveChange, { kind: 'active-session' }> | null {
  if (prevId === nextId) return null
  return { kind: 'active-session', bookingId: nextId }
}
