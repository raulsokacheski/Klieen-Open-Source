import Link from 'next/link'
import type { LucideIcon } from 'lucide-react'
import { ArrowRight, CalendarDays, Clock, Compass } from 'lucide-react'
import { clientCard, clientIconTile } from './client-home-styles'

type QuickAction = {
  label: string
  href: string
  icon: LucideIcon
  comingSoon?: boolean
}

const QUICK_ACTIONS: QuickAction[] = [
  { label: 'Minhas consultas', href: '/home/appointments', icon: CalendarDays },
  { label: 'Histórico', href: '/home/history', icon: Clock },
  { label: 'Explorar clínicas', href: '/home/explore', icon: Compass, comingSoon: true },
]

export function ClientHomeQuickActions() {
  return (
    <section aria-label="Acesso rápido" className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
      {QUICK_ACTIONS.map((action) =>
        action.comingSoon ? (
          <div
            key={action.label}
            aria-disabled="true"
            className={`${clientCard} cursor-not-allowed p-4 opacity-65 sm:p-5`}
          >
            <QuickActionContent action={action} disabled />
          </div>
        ) : (
          <Link
            key={action.label}
            href={action.href}
            className={`${clientCard} cursor-pointer p-4 transition-colors hover:border-primary/30 hover:bg-surface-container-low sm:p-5`}
          >
            <QuickActionContent action={action} />
          </Link>
        ),
      )}
    </section>
  )
}

function QuickActionContent({ action, disabled }: { action: QuickAction; disabled?: boolean }) {
  const Icon = action.icon

  return (
    <div className="flex items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-3">
        <span className={clientIconTile}>
          <Icon className="h-5 w-5" />
        </span>
        <span className="truncate text-sm font-semibold text-on-surface sm:text-base">{action.label}</span>
      </div>
      {disabled ? (
        <span className="shrink-0 rounded-full border border-outline-variant/50 bg-surface-container px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-on-surface-variant">
          Em breve
        </span>
      ) : (
        <ArrowRight className="h-4 w-4 shrink-0 text-on-surface-variant" />
      )}
    </div>
  )
}
