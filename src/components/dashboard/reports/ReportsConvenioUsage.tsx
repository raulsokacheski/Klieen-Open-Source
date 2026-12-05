import { Building2, IdCard, UserCircle2 } from 'lucide-react'
import type {
  ConvenioUsageByProfessional,
  ConvenioUsageStats,
} from '@/lib/dashboard/convenio-usage-stats'
import { DashboardCard } from '@/components/dashboard/shared/DashboardCard'
import { DashboardSectionHeader } from '@/components/dashboard/shared/DashboardSectionHeader'

type ReportsConvenioUsageProps = {
  stats: ConvenioUsageStats
  className?: string
}

export function ReportsConvenioUsage({
  stats,
  className = '',
}: ReportsConvenioUsageProps) {
  const maxCount = stats.rows.reduce((acc, row) => (row.count > acc ? row.count : acc), 0)

  return (
    <DashboardCard className={`flex h-full min-w-0 flex-col ${className}`}>
      <DashboardSectionHeader
        title="Convênios informados"
        sub="Consultas concluídas no mês com convênio digitado."
        icon={<IdCard className="h-5 w-5" aria-hidden />}
      />

      {stats.rows.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-outline-variant/50 bg-surface-container-low/30 px-5 py-10 text-center">
          <p className="text-sm font-medium text-on-surface">
            Nenhuma consulta concluída com convênio informado neste mês.
          </p>
          {stats.totalDoneWithoutConvenio > 0 ? (
            <p className="mt-1 text-xs text-on-surface-variant">
              {stats.totalDoneWithoutConvenio}{' '}
              {stats.totalDoneWithoutConvenio === 1
                ? 'consulta concluída'
                : 'consultas concluídas'}{' '}
              sem convênio informado.
            </p>
          ) : null}
        </div>
      ) : (
        <>
          <ul className="divide-y divide-outline-variant/30">
            {stats.rows.map((row) => {
              const pct = maxCount > 0 ? Math.round((row.count / maxCount) * 100) : 0
              return (
                <li key={row.key} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-on-surface">{row.label}</p>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface-container-high">
                      <div
                        className="h-full rounded-full bg-primary transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-sm font-bold tabular-nums text-on-surface">{row.count}</p>
                    <p className="text-[10px] text-on-surface-variant">
                      {row.count === 1 ? 'uso' : 'usos'}
                    </p>
                  </div>
                </li>
              )
            })}
          </ul>

          {stats.totalDoneWithoutConvenio > 0 ? (
            <p className="mt-4 text-xs text-on-surface-variant">
              {stats.totalDoneWithoutConvenio}{' '}
              {stats.totalDoneWithoutConvenio === 1
                ? 'consulta concluída'
                : 'consultas concluídas'}{' '}
              sem convênio informado.
            </p>
          ) : null}
        </>
      )}
    </DashboardCard>
  )
}

type ReportsConvenioUsageByProfessionalProps = {
  professionals: ConvenioUsageByProfessional[]
  className?: string
}

export function ReportsConvenioUsageByProfessional({
  professionals,
  className = '',
}: ReportsConvenioUsageByProfessionalProps) {
  return (
    <DashboardCard className={`flex h-full min-w-0 flex-col ${className}`}>
      <DashboardSectionHeader
        title="Convênios por profissional"
        sub="Consultas concluídas no mês, agrupadas por membro da equipe."
        icon={<UserCircle2 className="h-5 w-5" aria-hidden />}
      />

      {professionals.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-outline-variant/50 bg-surface-container-low/30 px-5 py-10 text-center">
          <p className="text-sm font-medium text-on-surface">
            Nenhum profissional concluiu consultas com convênio informado neste mês.
          </p>
        </div>
      ) : (
        <ul className="flex flex-col gap-5">
          {professionals.map((professional) => {
            const maxCount = professional.rows.reduce(
              (acc, row) => (row.count > acc ? row.count : acc),
              0,
            )

            return (
              <li
                key={professional.professionalId}
                className="rounded-2xl border border-outline-variant/30 bg-surface-container-low/40 p-4"
              >
                <div className="mb-3 flex items-baseline justify-between gap-3">
                  <p className="truncate text-sm font-semibold text-on-surface">
                    {professional.professionalName}
                  </p>
                  <p className="shrink-0 text-xs text-on-surface-variant tabular-nums">
                    {professional.totalDoneWithConvenio}{' '}
                    {professional.totalDoneWithConvenio === 1 ? 'consulta' : 'consultas'}
                  </p>
                </div>

                <ul className="divide-y divide-outline-variant/25">
                  {professional.rows.map((row) => {
                    const pct = maxCount > 0 ? Math.round((row.count / maxCount) * 100) : 0
                    return (
                      <li
                        key={`${professional.professionalId}-${row.key}`}
                        className="flex items-start gap-3 py-2.5 first:pt-0 last:pb-0"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="text-sm text-on-surface">{row.label}</p>
                          <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-surface-container-high">
                            <div
                              className="h-full rounded-full bg-secondary transition-all"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                        <p className="shrink-0 text-sm font-semibold tabular-nums text-on-surface">
                          {row.count}
                        </p>
                      </li>
                    )
                  })}
                </ul>
              </li>
            )
          })}
        </ul>
      )}
    </DashboardCard>
  )
}

type ReportsConvenioUsageSectionProps = {
  stats: ConvenioUsageStats
  byProfessional?: ConvenioUsageByProfessional[]
  variant: 'business' | 'professional'
}

export function ReportsConvenioUsageSection({
  stats,
  byProfessional = [],
  variant,
}: ReportsConvenioUsageSectionProps) {
  if (variant === 'professional') {
    return <ReportsConvenioUsage stats={stats} />
  }

  return (
    <section className="min-w-0">
      <DashboardSectionHeader
        kicker="Operacional"
        title="Uso de convênios"
        sub="Texto livre informado nas consultas concluídas no mês atual."
        icon={<Building2 className="h-4 w-4" aria-hidden />}
      />
      <div className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-2">
        <ReportsConvenioUsage stats={stats} />
        <ReportsConvenioUsageByProfessional professionals={byProfessional} />
      </div>
    </section>
  )
}
