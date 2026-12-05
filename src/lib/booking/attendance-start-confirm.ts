export function shouldConfirmAttendanceStart(request: {
  session_started_at: string | null
  session_ended_at: string | null
  status: string
}): boolean {
  if (request.session_started_at || request.session_ended_at) return false
  if (request.status === 'done' || request.status === 'cancelled') return false
  return true
}
