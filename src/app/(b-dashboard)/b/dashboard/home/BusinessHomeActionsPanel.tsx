import Link from 'next/link'
import {
  AlertCircle,
  ArrowRight,
  BarChart2,
  Calendar,
  CalendarRange,
} from 'lucide-react'
import { DashboardSectionHeader } from '@/components/dashboard/shared/DashboardSectionHeader'

export function BusinessHomeActionsPanel({
  pendingRequestsCount,
}: {
  pendingRequestsCount: number
}) {
  const hasPending = pendingRequestsCount > 0

  return (
    <aside className="flex h-full flex-col gap-4 rounded-3xl bg-surface-container-lowest p-5 shadow-ambient sm:p-6">
      <DashboardSectionHeader
        kicker={hasPending ? 'Precisa de você' : 'Fila do dia'}
        title="Fila de ações"
        sub={
          hasPending
            ? 'Solicitações sem retorno aguardam contato.'
            : 'Sem solicitações pendentes agora.'
        }
        className="mb-0"
      />

      {hasPending ? (
        <Link
          href="/p/dashboard/requests"
          className="group flex items-start gap-3 rounded-2xl bg-error-container/40 p-4 transition-colors hover:bg-error-container/60"
        >
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-error/15 text-error">
            <AlertCircle className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline gap-2">
              <p className="text-2xl font-extrabold tabular-nums text-error">
                {pendingRequestsCount}
              </p>
              <p className="text-xs font-medium text-on-surface">
                {pendingRequestsCount === 1
                  ? 'solicitação pendente'
                  : 'solicitações pendentes'}
              </p>
            </div>
            <p className="mt-0.5 text-xs text-on-surface-variant">
              Responder agora
            </p>
          </div>
          <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-on-surface-variant transition-transform group-hover:translate-x-0.5" />
        </Link>
      ) : (
        <div className="flex items-center gap-3 rounded-2xl bg-secondary-container/30 p-4">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-secondary/15 text-on-secondary-container">
            <Calendar className="h-5 w-5" />
          </div>
          <p className="text-sm text-on-surface">
            Tudo em dia por aqui. Bom dia de trabalho.
          </p>
        </div>
      )}

      <div className="border-t border-outline-variant/30 pt-4">
        <p className="mb-2 text-[10px] font-bold uppercase tracking-widest text-outline">
          Atalhos
        </p>
        <div className="flex flex-col gap-1">
          <ShortcutLink
            href="/p/dashboard/agenda"
            icon={<Calendar className="h-4 w-4" />}
            label="Agenda"
          />
          <ShortcutLink
            href="/p/dashboard/consultas"
            icon={<CalendarRange className="h-4 w-4" />}
            label="Consultas por período"
          />
          <ShortcutLink
            href="/b/dashboard/reports"
            icon={<BarChart2 className="h-4 w-4" />}
            label="Relatórios"
          />
        </div>
      </div>
    </aside>
  )
}

function ShortcutLink({
  href,
  icon,
  label,
}: {
  href: string
  icon: React.ReactNode
  label: string
}) {
  return (
    <Link
      href={href}
      className="flex cursor-pointer items-center gap-3 rounded-xl px-2.5 py-2 text-sm font-medium text-on-surface transition-colors hover:bg-surface-container-low"
    >
      <span className="text-on-surface-variant">{icon}</span>
      <span className="min-w-0 flex-1 truncate">{label}</span>
      <ArrowRight className="h-3.5 w-3.5 shrink-0 text-on-surface-variant" />
    </Link>
  )
}
