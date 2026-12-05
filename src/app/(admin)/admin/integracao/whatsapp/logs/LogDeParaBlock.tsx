import { ArrowRight } from 'lucide-react'
import { getLogFromLabel, getLogToLabel } from '@/app/(admin)/admin/integracao/whatsapp/logs/bookingNativeLogLabels'
import type { BookingNativeNotificationLogView } from '@/lib/actions/admin'

type Props = {
  log: BookingNativeNotificationLogView
  compact?: boolean
}

export function LogDeParaBlock({ log, compact = false }: Props) {
  const from = getLogFromLabel(log)
  const to = getLogToLabel(log)

  return (
    <div
      className={
        compact
          ? 'flex flex-col gap-2 sm:flex-row sm:items-stretch sm:gap-2'
          : 'grid gap-2 sm:grid-cols-[1fr_auto_1fr]'
      }
    >
      <div className="min-w-0 flex-1 rounded-2xl border border-outline-variant/20 bg-surface-container-low px-3 py-2.5">
        <p className="text-[10px] font-bold uppercase tracking-wide text-outline">De</p>
        <p className="mt-1 text-sm font-semibold text-on-surface">{from.title}</p>
        <p className="mt-0.5 text-xs text-on-surface-variant">{from.subtitle}</p>
      </div>

      <div className="flex items-center justify-center py-0.5 sm:py-0">
        <ArrowRight className="h-4 w-4 shrink-0 text-[#128C7E]" aria-hidden />
      </div>

      <div className="min-w-0 flex-1 rounded-2xl border border-outline-variant/20 bg-surface-container-low px-3 py-2.5">
        <p className="text-[10px] font-bold uppercase tracking-wide text-outline">Para</p>
        <p className="mt-1 text-sm font-semibold text-on-surface">{to.title}</p>
        <p className="mt-0.5 text-xs text-on-surface-variant">{to.subtitle}</p>
      </div>
    </div>
  )
}
