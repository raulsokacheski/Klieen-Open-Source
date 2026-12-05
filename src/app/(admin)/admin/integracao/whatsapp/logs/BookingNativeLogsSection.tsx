import type { ReactNode } from 'react'
import {
  getBookingNativeLogAccountFilterOptions,
  getBookingNativeNotificationLogs,
} from '@/lib/actions/admin'
import { ClearBookingNativeLogsButton } from '@/app/(admin)/admin/booking-native-sends/ClearBookingNativeLogsButton'
import { BookingNativeLogsAccountFilter } from '@/app/(admin)/admin/integracao/whatsapp/logs/BookingNativeLogsAccountFilter'
import { BookingNativeLogsGrouped } from '@/app/(admin)/admin/integracao/whatsapp/logs/BookingNativeLogsGrouped'
import { buildLogGroups, buildOperationGroups } from '@/app/(admin)/admin/integracao/whatsapp/logs/bookingNativeLogGrouping'
import {
  buildNativeLogsPageQuery,
  parseNativeLogsContaFilter,
} from '@/app/(admin)/admin/integracao/whatsapp/logs/logsPageQuery'
import { CheckCircle2, Layers, UserRound, XCircle } from 'lucide-react'

interface Props {
  searchParams: Promise<{ page?: string; conta?: string }>
}

function SummaryCard({
  label,
  value,
  accent,
  icon,
}: {
  label: string
  value: number
  accent: string
  icon: ReactNode
}) {
  return (
    <div className="rounded-2xl border border-outline-variant/30 bg-surface-container-low p-4 shadow-sm">
      <div className="flex items-center gap-3">
        <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${accent}`}>
          {icon}
        </span>
        <div>
          <p className="text-lg font-bold tabular-nums text-on-surface">{value.toLocaleString('pt-BR')}</p>
          <p className="text-xs text-on-surface-variant">{label}</p>
        </div>
      </div>
    </div>
  )
}

export async function BookingNativeLogsSection({ searchParams }: Props) {
  const params = await searchParams
  const contaParam = parseNativeLogsContaFilter(params.conta)
  const page = Math.max(1, Number(params.page ?? 1))

  const [accounts, { logs, total }] = await Promise.all([
    getBookingNativeLogAccountFilterOptions(),
    getBookingNativeNotificationLogs(page, contaParam),
  ])
  const totalPages = Math.max(1, Math.ceil(total / 50))
  const groupedLogs = buildLogGroups(logs)
  const operationCount = groupedLogs.reduce(
    (sum, group) => sum + buildOperationGroups(group.logs).length,
    0,
  )
  const successCount = logs.filter((log) => log.status === 'success').length
  const errorCount = logs.filter((log) => log.status === 'error').length
  const skippedCount = logs.filter((log) => log.status === 'skipped').length

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="rounded-2xl border border-outline-variant/25 bg-surface-container-low/50 px-4 py-3 text-sm leading-relaxed text-on-surface-variant dark:bg-surface-container/50">
          Agrupado por clínica e solicitação. Cada envio mostra{' '}
          <strong className="font-semibold text-on-surface">De → Para</strong>; use os detalhes para
          JID, fallback e erros.{' '}
          <span className="tabular-nums font-semibold text-on-surface">
            {total.toLocaleString('pt-BR')}
          </span>{' '}
          registro{total !== 1 ? 's' : ''}
          {contaParam ? ' nesta conta' : ' no total'}
          .
        </div>
        <ClearBookingNativeLogsButton variant="global" />
      </div>

      <BookingNativeLogsAccountFilter
        accounts={accounts}
        selectedAccountId={contaParam}
      />

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryCard
          label="Linhas nesta página"
          value={logs.length}
          accent="bg-[#25D366]/12 text-[#128C7E]"
          icon={<Layers className="h-5 w-5" />}
        />
        <SummaryCard
          label="Sucessos"
          value={successCount}
          accent="bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-300"
          icon={<CheckCircle2 className="h-5 w-5" />}
        />
        <SummaryCard
          label="Erros"
          value={errorCount}
          accent="bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300"
          icon={<XCircle className="h-5 w-5" />}
        />
        <SummaryCard
          label="Solicitações"
          value={operationCount}
          accent="bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300"
          icon={<UserRound className="h-5 w-5" />}
        />
      </section>

      {skippedCount > 0 ? (
        <p className="text-xs text-on-surface-variant">
          {skippedCount} registro(s) marcado(s) como não aplicável nesta página.
        </p>
      ) : null}

      <BookingNativeLogsGrouped logs={logs} />

      {totalPages > 1 && (
        <nav
          className="flex flex-col gap-3 rounded-3xl border border-outline-variant/25 bg-surface-container-low/80 px-4 py-4 dark:bg-surface-container/80 sm:flex-row sm:items-center sm:justify-between sm:px-5"
          aria-label="Paginação do log"
        >
          <p className="text-center text-xs font-medium text-outline sm:text-left">
            Página <span className="tabular-nums text-on-surface">{page}</span> de{' '}
            <span className="tabular-nums text-on-surface">{totalPages}</span>
          </p>
          <div className="flex gap-2 sm:justify-end">
            {page > 1 && (
              <a
                href={buildNativeLogsPageQuery({ page: page - 1, conta: contaParam })}
                className="inline-flex flex-1 cursor-pointer items-center justify-center rounded-2xl border border-outline-variant/35 bg-surface px-4 py-2.5 text-center text-xs font-semibold text-on-surface-variant transition hover:border-primary/35 hover:bg-surface-container-high hover:text-primary sm:flex-initial"
              >
                ← Anterior
              </a>
            )}
            {page < totalPages && (
              <a
                href={buildNativeLogsPageQuery({ page: page + 1, conta: contaParam })}
                className="inline-flex flex-1 cursor-pointer items-center justify-center rounded-2xl border border-primary/30 bg-primary/10 px-4 py-2.5 text-center text-xs font-semibold text-primary transition hover:bg-primary/20 sm:flex-initial"
              >
                Próxima →
              </a>
            )}
          </div>
        </nav>
      )}
    </div>
  )
}
