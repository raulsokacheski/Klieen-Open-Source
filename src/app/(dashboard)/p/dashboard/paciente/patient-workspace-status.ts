import type { BookingRequest } from '@/lib/actions/booking-request'
import { sessionElapsedSeconds } from '@/lib/booking/booking-waiting-state'

export const STATUS_LABELS: Record<BookingRequest['status'], string> = {
  pending: 'Pendente',
  contacted: 'Pendente',
  scheduled: 'Agendado',
  cancelled: 'Cancelado',
  done: 'Concluído',
  late: 'Não Compareceu',
}

/** Cores semânticas por status (pill só visual). */
export const STATUS_PILL_CLASSES: Record<BookingRequest['status'], string> = {
  pending:
    'bg-amber-100 text-amber-800 border-amber-300/70 dark:bg-amber-900/35 dark:text-amber-200 dark:border-amber-700/50',
  contacted:
    'bg-amber-100 text-amber-800 border-amber-300/70 dark:bg-amber-900/35 dark:text-amber-200 dark:border-amber-700/50',
  scheduled:
    'bg-primary/15 text-primary border-primary/30 dark:bg-primary/20 dark:text-primary dark:border-primary/40',
  cancelled:
    'bg-surface-container-high text-on-surface-variant border-outline-variant/50',
  done:
    'bg-green-100 text-green-800 border-green-300/70 dark:bg-green-900/35 dark:text-green-200 dark:border-green-700/50',
  late:
    'bg-error-container/40 text-error border-error/35 dark:bg-error/20 dark:text-error dark:border-error/40',
}

export function formatDate(d: string | null): string {
  if (!d) return '-'
  const [y, m, day] = d.split('-')
  return `${day}/${m}/${y}`
}

export function formatDateLong(d: string): string {
  const [y, m, day] = d.split('-').map(Number)
  const date = new Date(y, m - 1, day)
  return date.toLocaleDateString('pt-BR', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}

export function formatPhone(p: string): string {
  let digits = p.replace(/\D/g, '')
  if (digits.startsWith('55') && (digits.length === 12 || digits.length === 13)) {
    digits = digits.slice(2)
  }
  if (digits.length === 11) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`
  }
  if (digits.length === 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`
  }
  return p
}

export function stripDependentPrefix(notes: string | null): string | null {
  if (!notes) return null
  const stripped = notes.replace(/^Dependente:\s*.+?(?:\r?\n|$)/, '').trim()
  return stripped || null
}

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

/** Duração amigável de tempo útil da sessão (exclui pausas). */
export function formatSessionDurationLabel(
  startedAt: string | null | undefined,
  endedAt: string | null | undefined,
  pauseAccumulatedSeconds?: number | null,
): string | null {
  if (!startedAt || !endedAt) return null
  const sec = sessionElapsedSeconds({
    startedAt,
    endedAt,
    pauseAccumulatedSeconds,
  })
  const h = Math.floor(sec / 3600)
  const m = Math.floor((sec % 3600) / 60)
  const s = sec % 60
  if (h > 0) return `${h}h ${m}min`
  if (m > 0) return s > 0 ? `${m}min ${s}s` : `${m} minutos`
  return `${s} segundos`
}

export function formatTimeHHMM(iso: string): string {
  const d = new Date(iso)
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`
}
