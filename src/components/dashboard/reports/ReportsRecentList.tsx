import type { BookingRequest } from '@/lib/actions/booking-request'
import { DashboardSectionHeader } from '@/components/dashboard/shared/DashboardSectionHeader'
import {
  formatReportDate,
  formatReportPhone,
  patientInitials,
  STATUS_META,
} from './reports-format'

type ReportsRecentListScope = 'professional' | 'business'

export function ReportsRecentList({
  recent,
  scope = 'business',
}: {
  recent: BookingRequest[]
  scope?: ReportsRecentListScope
}) {
  const sub =
    scope === 'professional'
      ? 'Suas solicitações mais recentes'
      : 'Mais recentes da equipe'

  return (
    <section className="flex min-w-0 flex-col rounded-3xl bg-surface-container-lowest p-4 shadow-ambient sm:p-6">
      <DashboardSectionHeader title="Últimas solicitações" sub={sub} />

      {recent.length === 0 ? (
        <div className="flex flex-1 items-center justify-center py-8">
          <p className="text-sm text-on-surface-variant">Nada chegou por aqui ainda.</p>
        </div>
      ) : (
        <ul className="flex flex-col gap-2">
          {recent.map((r) => {
            const meta = STATUS_META[r.status] ?? STATUS_META.pending
            return (
              <li
                key={r.id}
                className="flex items-start gap-3 rounded-2xl bg-surface-container-low px-3 py-3"
              >
                <div className="flex h-9 w-9 shrink-0 select-none items-center justify-center rounded-xl bg-gradient-to-br from-primary/20 to-secondary/20 text-[11px] font-bold text-on-surface">
                  {patientInitials(r.patient_name)}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-on-surface">
                    {r.patient_name}
                  </p>
                  <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-outline">
                    {formatReportPhone(r.patient_phone)}
                    {r.preferred_date && ` · ${formatReportDate(r.preferred_date)}`}
                    {r.service_name && ` · ${r.service_name}`}
                  </p>
                  <span
                    className={`mt-1.5 inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold ${meta.badgeClass}`}
                  >
                    {meta.label}
                  </span>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
