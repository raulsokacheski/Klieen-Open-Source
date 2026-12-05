/** Paciente fez check-in e ainda não iniciou atendimento. */
export function isBookingWaiting(booking: {
  checked_in_at?: string | null
  session_started_at?: string | null
}): boolean {
  return Boolean(booking.checked_in_at) && !booking.session_started_at
}

/** Sessão iniciada e ainda não encerrada (ativa ou pausada). */
export function isBookingSessionOpen(booking: {
  session_started_at?: string | null
  session_ended_at?: string | null
}): boolean {
  return Boolean(booking.session_started_at) && !booking.session_ended_at
}

/** Sessão pausada (iniciada, não encerrada, com session_paused_at). */
export function isBookingPaused(booking: {
  session_started_at?: string | null
  session_ended_at?: string | null
  session_paused_at?: string | null
}): boolean {
  return isBookingSessionOpen(booking) && Boolean(booking.session_paused_at)
}

/**
 * Sessão em atendimento ativo (iniciada, não encerrada, não pausada).
 * Status do agendamento costuma continuar `scheduled`.
 */
export function isBookingInSession(booking: {
  session_started_at?: string | null
  session_ended_at?: string | null
  session_paused_at?: string | null
}): boolean {
  return isBookingSessionOpen(booking) && !booking.session_paused_at
}

/**
 * Segundos de tempo útil da sessão (exclui pausas).
 * Se `pausedAt` estiver set e ainda não encerrada, congela em `now` (ou no instante da pausa).
 */
export function sessionElapsedSeconds(params: {
  startedAt: string | null | undefined
  endedAt?: string | null | undefined
  pausedAt?: string | null | undefined
  pauseAccumulatedSeconds?: number | null | undefined
  nowMs?: number
}): number {
  const { startedAt, endedAt, pausedAt, pauseAccumulatedSeconds } = params
  if (!startedAt) return 0

  const startMs = new Date(startedAt).getTime()
  if (Number.isNaN(startMs)) return 0

  const accumulated = Math.max(0, Math.floor(pauseAccumulatedSeconds ?? 0))
  const endMs = endedAt
    ? new Date(endedAt).getTime()
    : pausedAt
      ? new Date(pausedAt).getTime()
      : (params.nowMs ?? Date.now())

  if (Number.isNaN(endMs)) return 0

  return Math.max(0, Math.floor((endMs - startMs) / 1000) - accumulated)
}

/** Label HH:MM:SS ou MM:SS a partir de segundos úteis. */
export function formatElapsedClockLabel(totalSeconds: number): string {
  const sec = Math.max(0, Math.floor(totalSeconds))
  const h = Math.floor(sec / 3600)
  const m = Math.floor((sec % 3600) / 60)
  const s = sec % 60
  const pad = (n: number) => String(n).padStart(2, '0')
  if (h > 0) return `${pad(h)}:${pad(m)}:${pad(s)}`
  return `${pad(m)}:${pad(s)}`
}

export const BOOKING_WAITING_CHIP =
  'bg-amber-50 dark:bg-amber-950/45 text-amber-950 dark:text-amber-50 border-2 border-amber-400/70 dark:border-amber-500/60 ring-2 ring-amber-400/20 shadow-sm'

export const BOOKING_WAITING_DOT = 'bg-amber-500 animate-pulse'

export const BOOKING_WAITING_ROW =
  'bg-amber-50/90 dark:bg-amber-950/35 border-l-4 border-amber-500 ring-1 ring-inset ring-amber-400/25'

export const BOOKING_WAITING_LABEL = 'Aguardando'

export const BOOKING_IN_SESSION_CHIP =
  'bg-secondary-container/55 dark:bg-secondary/20 text-secondary dark:text-secondary border-2 border-secondary/45 dark:border-secondary/50 ring-2 ring-secondary/15 shadow-sm'

export const BOOKING_IN_SESSION_DOT = 'bg-secondary animate-pulse'

export const BOOKING_IN_SESSION_LABEL = 'Em atendimento'

export const BOOKING_PAUSED_CHIP =
  'bg-surface-container-high text-on-surface-variant border-2 border-outline-variant/60 ring-2 ring-outline-variant/15 shadow-sm'

export const BOOKING_PAUSED_DOT = 'bg-outline'

export const BOOKING_PAUSED_ROW =
  'bg-surface-container-low/90 border-l-4 border-outline-variant ring-1 ring-inset ring-outline-variant/25'

export const BOOKING_PAUSED_LABEL = 'Pausado'

/** Pré-atendimento concluído (pausado + pre_attendance_ready_at). */
export function isBookingPreAttendanceReady(booking: {
  session_started_at?: string | null
  session_ended_at?: string | null
  session_paused_at?: string | null
  pre_attendance_ready_at?: string | null
}): boolean {
  return isBookingPaused(booking) && Boolean(booking.pre_attendance_ready_at)
}

export const BOOKING_PRE_READY_CHIP =
  'bg-primary/10 text-primary border-2 border-primary/40 ring-2 ring-primary/15 shadow-sm'

export const BOOKING_PRE_READY_DOT = 'bg-primary'

export const BOOKING_PRE_READY_ROW =
  'bg-primary/5 border-l-4 border-primary ring-1 ring-inset ring-primary/20'

export const BOOKING_PRE_READY_LABEL = 'Pré pronto'
