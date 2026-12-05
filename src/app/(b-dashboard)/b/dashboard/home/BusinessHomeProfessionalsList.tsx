import Link from 'next/link'
import { Trophy } from 'lucide-react'
import type { BusinessProfessionalVolume } from '@/lib/actions/business-overview'
import { DashboardSectionHeader } from '@/components/dashboard/shared/DashboardSectionHeader'
import { ProfessionalAvatarImage } from '@/components/dashboard/shared/ProfessionalAvatarImage'

export function BusinessHomeProfessionalsList({
  professionals,
}: {
  professionals: BusinessProfessionalVolume[]
}) {
  const max = professionals.reduce(
    (acc, p) => (p.monthAppointments > acc ? p.monthAppointments : acc),
    0,
  )

  return (
    <section className="flex h-full flex-col rounded-3xl bg-surface-container-lowest p-5 shadow-ambient sm:p-6">
      <DashboardSectionHeader
        icon={<Trophy className="h-4 w-4" />}
        title="Mais atendimentos no mês"
        sub="Equipe ordenada por volume."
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
        <div className="flex flex-1 items-center justify-center py-8">
          <p className="text-sm text-on-surface-variant">
            Nenhum atendimento neste mês ainda.
          </p>
        </div>
      ) : (
        <ul className="flex flex-col gap-3">
          {professionals.map((pro) => {
            const pct = max > 0 ? Math.round((pro.monthAppointments / max) * 100) : 0
            return (
              <li key={pro.id} className="flex items-center gap-3">
                <ProfessionalAvatarImage name={pro.name} avatarUrl={pro.avatar_url} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="truncate text-sm font-semibold text-on-surface">
                      {pro.name}
                    </p>
                    <p className="shrink-0 text-sm font-bold tabular-nums text-on-surface">
                      {pro.monthAppointments}
                    </p>
                  </div>
                  <div className="mt-1 flex items-center gap-2">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-container-high">
                      <div
                        className="h-full rounded-full bg-primary transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="shrink-0 text-[10px] text-outline">
                      {pro.monthAppointments === 1 ? 'atendimento' : 'atendimentos'}
                    </span>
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
