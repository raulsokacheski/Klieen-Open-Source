export const ATTENDANCE_LIVE_CHANNEL = 'klieen-attendance-live'

export type AttendanceLiveBroadcast = {
  type: 'started' | 'ended' | 'paused' | 'resumed'
  bookingId: string
}

const LOCAL_ECHO_MS = 2_500

let lastLocal: { type: AttendanceLiveBroadcast['type']; bookingId: string; at: number } | null =
  null

export function isAttendanceLiveBroadcast(value: unknown): value is AttendanceLiveBroadcast {
  if (!value || typeof value !== 'object') return false
  const row = value as Record<string, unknown>
  return (
    (row.type === 'started' ||
      row.type === 'ended' ||
      row.type === 'paused' ||
      row.type === 'resumed') &&
    typeof row.bookingId === 'string' &&
    row.bookingId.length > 0
  )
}

export function markLocalAttendanceLiveEvent(event: AttendanceLiveBroadcast): void {
  lastLocal = { ...event, at: Date.now() }
}

export function isLocalAttendanceLiveEcho(event: AttendanceLiveBroadcast): boolean {
  if (!lastLocal) return false
  if (lastLocal.type !== event.type || lastLocal.bookingId !== event.bookingId) return false
  return Date.now() - lastLocal.at < LOCAL_ECHO_MS
}

export function publishAttendanceLiveEvent(event: AttendanceLiveBroadcast): void {
  markLocalAttendanceLiveEvent(event)
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') return
  const channel = new BroadcastChannel(ATTENDANCE_LIVE_CHANNEL)
  channel.postMessage(event)
  channel.close()
}

export function subscribeAttendanceLiveEvents(
  onEvent: (event: AttendanceLiveBroadcast) => void,
): () => void {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') {
    return () => undefined
  }
  const channel = new BroadcastChannel(ATTENDANCE_LIVE_CHANNEL)
  channel.onmessage = (message) => {
    if (!isAttendanceLiveBroadcast(message.data)) return
    onEvent(message.data)
  }
  return () => channel.close()
}
