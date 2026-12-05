import Link from 'next/link'
import type { BookingNativeLogAccountOption } from '@/lib/actions/admin'
import { buildNativeLogsPageQuery } from '@/app/(admin)/admin/integracao/whatsapp/logs/logsPageQuery'
import { Building2, ChevronDown, Filter, X } from 'lucide-react'

type Props = {
  accounts: BookingNativeLogAccountOption[]
  selectedAccountId: string | null
}

export function BookingNativeLogsAccountFilter({ accounts, selectedAccountId }: Props) {
  const selected = accounts.find((a) => a.id === selectedAccountId)

  return (
    <section className="relative z-10 space-y-2" aria-label="Filtrar logs por conta">
      <form
        method="get"
        className="flex flex-col gap-3 rounded-3xl border border-outline-variant/30 bg-gradient-to-br from-surface-container-high/60 to-surface-container-low/40 p-3 shadow-sm dark:from-surface-container-high/30 dark:to-surface-container/40 sm:flex-row sm:items-center sm:gap-3 sm:p-2 sm:pl-3"
      >
        <div className="relative min-w-0 flex-1">
          <label htmlFor="log-filter-conta" className="sr-only">
            Filtrar por conta
          </label>
          <Filter
            className="pointer-events-none absolute left-3 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-outline"
            aria-hidden
          />
          <select
            id="log-filter-conta"
            name="conta"
            defaultValue={selectedAccountId ?? ''}
            className="min-h-11 w-full cursor-pointer appearance-none rounded-2xl border border-outline-variant/30 bg-surface py-2.5 pl-10 pr-10 text-sm text-on-surface shadow-sm transition placeholder:text-on-surface-variant/50 focus:border-primary/40 focus:outline-none focus:ring-2 focus:ring-primary/25 dark:bg-surface-container-high"
          >
            <option value="">Todas as contas com log</option>
            {accounts.map((account) => (
              <option key={account.id} value={account.id}>
                {account.name}
                {account.slug ? ` (/${account.slug})` : ''}
              </option>
            ))}
          </select>
          <ChevronDown
            className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-outline"
            aria-hidden
          />
        </div>

        <div className="flex shrink-0 gap-2">
          <button
            type="submit"
            className="gradient-primary flex h-11 flex-1 cursor-pointer items-center justify-center rounded-2xl px-5 text-sm font-bold text-on-primary shadow-md shadow-primary/25 transition hover:brightness-110 active:scale-[0.99] sm:flex-initial sm:px-6"
          >
            Aplicar
          </button>
          {selectedAccountId ? (
            <Link
              href={buildNativeLogsPageQuery({})}
              className="inline-flex h-11 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-2xl border border-outline-variant/35 bg-surface px-4 text-sm font-semibold text-on-surface-variant transition hover:border-primary/35 hover:bg-surface-container-high hover:text-primary dark:bg-surface-container-high sm:flex-initial"
              title="Remover filtro de conta"
            >
              <X className="h-4 w-4 shrink-0 sm:hidden" aria-hidden />
              Limpar
            </Link>
          ) : null}
        </div>
      </form>

      {selected ? (
        <p className="flex flex-wrap items-center gap-2 px-1 text-xs text-on-surface-variant">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/25 bg-primary/10 px-2.5 py-1 font-semibold text-primary">
            <Building2 className="h-3.5 w-3.5 shrink-0" aria-hidden />
            {selected.name}
            {selected.slug ? (
              <span className="font-normal text-primary/80">· /{selected.slug}</span>
            ) : null}
          </span>
        </p>
      ) : null}
    </section>
  )
}
