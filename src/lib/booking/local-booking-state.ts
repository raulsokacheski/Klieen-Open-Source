export type LocalAgendaState = 'open' | 'paused' | 'done' | 'pending' | 'scheduled'

export function localBookingState(booking: {
  status: string
  session_started_at: string | null
  session_ended_at: string | null
  session_paused_at?: string | null
}): LocalAgendaState {
  if (booking.session_ended_at || booking.status === 'done') return 'done'
  if (booking.session_started_at && booking.session_paused_at) return 'paused'
  if (booking.session_started_at) return 'open'
  if (booking.status === 'pending') return 'pending'
  return 'scheduled'
}
