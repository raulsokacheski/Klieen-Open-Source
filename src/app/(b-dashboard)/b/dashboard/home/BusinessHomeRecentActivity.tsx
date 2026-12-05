import { Activity } from 'lucide-react'
import type { BusinessRecentActivity } from '@/lib/actions/business-overview'
import { DashboardSectionHeader } from '@/components/dashboard/shared/DashboardSectionHeader'

const ACTIVITY_DOT: Record<BusinessRecentActivity['type'], string> = {
  success: 'bg-secondary',
  warning: 'bg-tertiary',
  info: 'bg-primary',
}

export function BusinessHomeRecentActivity({
  items,
}: {
  items: BusinessRecentActivity[]
}) {
  return (
    <section className="flex h-full flex-col rounded-3xl bg-surface-container-lowest p-5 shadow-ambient sm:p-6">
      <DashboardSectionHeader
        icon={<Activity className="h-4 w-4" />}
        title="Últimos movimentos"
        sub="Eventos recentes da clínica."
      />

      {items.length === 0 ? (
        <div className="flex flex-1 items-center justify-center py-8">
          <p className="text-sm text-on-surface-variant">
            Sem movimento por aqui ainda.
          </p>
        </div>
      ) : (
        <ul className="flex flex-col gap-4">
          {items.map((item) => (
            <li key={item.id} className="flex items-start gap-3">
              <span
                className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                  ACTIVITY_DOT[item.type]
                }`}
              />
              <div className="min-w-0 flex-1">
                <p className="text-sm leading-snug text-on-surface">{item.label}</p>
                <p className="mt-0.5 text-xs text-on-surface-variant">
                  {item.relativeTime}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
