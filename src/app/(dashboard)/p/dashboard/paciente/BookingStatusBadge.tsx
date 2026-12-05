import type { BookingRequest } from '@/lib/actions/booking-request'
import { STATUS_LABELS, STATUS_PILL_CLASSES } from './patient-workspace-status'

type BookingStatusBadgeProps = {
  current: BookingRequest['status']
  /** @deprecated Sempre visual; mantido por compatibilidade de props. */
  id?: string
  /** @deprecated Sempre visual; mantido por compatibilidade de props. */
  readOnly?: boolean
}

/** Pill visual do status do agendamento (sem edição). */
export function BookingStatusBadge({ current }: BookingStatusBadgeProps) {
  return (
    <span
      className={`inline-flex items-center rounded border px-2 py-0.5 text-[11px] font-semibold ${STATUS_PILL_CLASSES[current]}`}
    >
      {STATUS_LABELS[current]}
    </span>
  )
}
