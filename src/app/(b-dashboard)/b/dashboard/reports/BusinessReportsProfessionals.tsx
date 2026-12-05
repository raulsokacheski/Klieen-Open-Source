import Link from 'next/link'
import { Trophy } from 'lucide-react'
import type { BusinessProfessionalVolume } from '@/lib/actions/business-overview'
import { DashboardSectionHeader } from '@/components/dashboard/shared/DashboardSectionHeader'
import { ProfessionalAvatarImage } from '@/components/dashboard/shared/ProfessionalAvatarImage'

export function BusinessReportsProfessionals({
  professionals,
}: {
  professionals: BusinessProfessionalVolume[]
}) {
  const max = professionals.reduce(
    (acc, p) => (p.monthAppointments > acc ? p.monthAppointments : acc),
    0,
  )

  return (
    <section className="min-w-0 rounded-3xl bg-surface-container-lowest p-4 shadow-ambient sm:p-6">
      <DashboardSectionHeader
        icon={<Trophy className="h-4 w-4" />}
        title="Quem mais atendeu este mês"
        sub="Atendimentos por profissional no mês atual."
        action={
          <Link
            href="/b/dashboard/professionals"
            className="cursor-pointer text-xs font-semibold text-primary hover:underline"
          >
            Ver equipe
          </Link>
        }
      />

      {professionals.length === 0 ? (
        <p className="py-8 text-center text-sm text-on-surface-variant">
          Ninguém atendeu neste mês ainda.
        </p>
      ) : (
        <ul className="flex flex-col gap-4">
          {professionals.map((pro) => {
            const pct = max > 0 ? Math.round((pro.monthAppointments / max) * 100) : 0
            return (
              <li key={pro.id} className="flex items-start gap-3 sm:items-center sm:gap-4">
                <ProfessionalAvatarImage
                  name={pro.name}
                  avatarUrl={pro.avatar_url}
                  size={44}
                  className="h-10 w-10 shrink-0 rounded-full object-cover sm:h-11 sm:w-11"
                  fallbackClassName="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/15 text-sm font-bold text-primary sm:h-11 sm:w-11"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between sm:gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-on-surface">{pro.name}</p>
                      {pro.specialty && (
                        <p className="truncate text-[11px] text-outline">{pro.specialty}</p>
                      )}
                    </div>
                    <div className="flex shrink-0 items-baseline gap-1.5">
                      <span className="text-lg font-bold tabular-nums text-on-surface">
                        {pro.monthAppointments}
                      </span>
                      <span className="text-[11px] text-on-surface-variant">
                        {pro.monthAppointments === 1 ? 'atendimento' : 'atendimentos'}
                      </span>
                    </div>
                  </div>
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-container-high">
                    <div
                      className="h-full rounded-full bg-primary transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
