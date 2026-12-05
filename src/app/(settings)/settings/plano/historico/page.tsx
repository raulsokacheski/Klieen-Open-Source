import Link from 'next/link'
import { ArrowLeft, Building2, Receipt } from 'lucide-react'
import { getAccountBusinessContext } from '@/lib/actions/account-context'
import { getBusinessBillingOverview } from '@/lib/billing/asaas/billing-overview'
import { BillingPaymentHistoryTable } from '@/components/plans/BillingPaymentHistoryTable'

export const metadata = { title: 'Configurações — Histórico de cobranças' }

type PageProps = {
  searchParams: Promise<{ businessId?: string }>
}

export default async function PlanoHistoricoPage({ searchParams }: PageProps) {
  const { businessId: businessIdParam } = await searchParams
  const accountCtx = await getAccountBusinessContext()
  const ownedBusinesses = accountCtx.ownedBusinesses

  const entries = (
    await Promise.all(
      ownedBusinesses.map(async (business) => {
        const overview = await getBusinessBillingOverview(business.id, { paymentLimit: 100 })
        if (!overview) return null
        return {
          businessId: business.id,
          businessName: business.name,
          businessLocation: [business.city, business.state].filter(Boolean).join(', ') || null,
          overview,
        }
      }),
    )
  ).filter((entry): entry is NonNullable<typeof entry> => entry !== null)

  const filteredEntries =
    businessIdParam && entries.some((e) => e.businessId === businessIdParam)
      ? entries.filter((e) => e.businessId === businessIdParam)
      : entries

  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <Link
            href="/settings/plano"
            className="mb-3 inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Plano &amp; Faturamento
          </Link>
          <h2 className="text-base font-bold text-on-surface sm:text-lg">Histórico de cobranças</h2>
          <p className="mt-1 text-xs text-on-surface-variant sm:text-sm">
            Todas as cobranças registradas no Asaas para seus negócios.
          </p>
        </div>
      </div>

      {entries.length === 0 ? (
        <section className="overflow-hidden rounded-2xl bg-surface-container-lowest shadow-ambient">
          <div className="flex flex-col items-center gap-3 px-4 py-12 text-center sm:px-6">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-surface-container-high text-on-surface-variant">
              <Building2 className="h-5 w-5" />
            </span>
            <div>
              <p className="text-sm font-semibold text-on-surface">Nenhum negócio encontrado</p>
              <p className="mt-1 text-xs text-on-surface-variant">
                Crie um negócio para ver o histórico de cobranças.
              </p>
            </div>
          </div>
        </section>
      ) : entries.length > 1 && !businessIdParam ? (
        <div className="flex flex-wrap gap-2">
          {entries.map((entry) => (
            <Link
              key={entry.businessId}
              href={`/settings/plano/historico?businessId=${entry.businessId}`}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-outline-variant/40 bg-surface-container-high/40 px-3 py-1.5 text-xs font-semibold text-on-surface-variant transition hover:border-primary/30 hover:text-primary"
            >
              {entry.businessName}
            </Link>
          ))}
        </div>
      ) : null}

      <div className="space-y-4">
        {filteredEntries.map((entry) => {
          const hasBillingAccount = Boolean(entry.overview.asaasCustomerId)
          const showHistory = hasBillingAccount || entry.overview.payments.length > 0

          return (
            <section
              key={entry.businessId}
              className="overflow-hidden rounded-2xl bg-surface-container-lowest shadow-ambient"
            >
              <div className="flex items-center gap-3 border-b border-outline-variant/30 px-4 py-4 sm:px-6">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary-fixed/20 text-primary">
                  <Receipt className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <h3 className="truncate text-base font-bold text-on-surface">{entry.businessName}</h3>
                  {entry.businessLocation ? (
                    <p className="truncate text-xs text-outline">{entry.businessLocation}</p>
                  ) : null}
                </div>
                {entries.length > 1 && businessIdParam === entry.businessId ? (
                  <Link
                    href="/settings/plano/historico"
                    className="ml-auto shrink-0 cursor-pointer text-xs font-semibold text-primary hover:underline"
                  >
                    Ver todos
                  </Link>
                ) : null}
              </div>

              <div className="p-4 sm:p-6">
                {!showHistory ? (
                  <div className="rounded-xl border border-dashed border-outline-variant/40 px-4 py-8 text-center">
                    <p className="text-sm text-on-surface-variant">
                      Este negócio ainda não possui cobranças registradas.
                    </p>
                    <Link
                      href={`/planos?businessId=${entry.businessId}`}
                      className="mt-3 inline-flex cursor-pointer text-xs font-bold text-primary hover:underline"
                    >
                      Ver planos disponíveis
                    </Link>
                  </div>
                ) : (
                  <BillingPaymentHistoryTable
                    businessId={entry.businessId}
                    payments={entry.overview.payments}
                    paymentsError={entry.overview.paymentsError}
                  />
                )}
              </div>
            </section>
          )
        })}
      </div>
    </div>
  )
}
