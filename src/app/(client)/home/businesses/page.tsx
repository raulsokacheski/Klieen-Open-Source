import Link from 'next/link'
import { ArrowLeft, Building2 } from 'lucide-react'
import { getAccountBusinessContext } from '@/lib/actions/account-context'
import { BusinessSwitcherPanel } from '@/components/business/BusinessSwitcherPanel'
import { clientSection } from '../_components/client-home-styles'

export default async function ClientBusinessesPage() {
  const accountCtx = await getAccountBusinessContext()
  const { allBusinesses, currentBusinessId } = accountCtx
  const total = allBusinesses.length

  return (
    <div className="space-y-5 pb-4 sm:space-y-6 sm:pb-6">
      <div className="flex flex-wrap items-start gap-3">
        <Link
          href="/home"
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-2 py-1.5 text-sm font-semibold text-on-surface-variant transition-colors hover:bg-surface-container hover:text-on-surface"
        >
          <ArrowLeft className="h-4 w-4" />
          Início
        </Link>
      </div>

      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 items-start gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary ring-1 ring-primary/15 dark:bg-primary/15">
            <Building2 className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <h1 className="text-xl font-bold text-on-surface sm:text-2xl">Meus negócios</h1>
            <p className="mt-1 text-sm text-on-surface-variant">
              {total === 0
                ? 'Cadastre ou acesse os negócios vinculados à sua conta.'
                : total === 1
                  ? '1 negócio na sua conta.'
                  : `${total} negócios na sua conta.`}
            </p>
          </div>
        </div>
      </header>

      <section className={`${clientSection} p-4 sm:p-6`}>
        {total === 0 ? (
          <EmptyState />
        ) : (
          <BusinessSwitcherPanel
            businesses={allBusinesses}
            currentBusinessId={currentBusinessId ?? undefined}
            variant="page"
          />
        )}
      </section>
    </div>
  )
}

function EmptyState() {
  return (
    <div className="py-6 text-center">
      <p className="text-sm text-on-surface-variant">
        Você ainda não tem negócios cadastrados nem vínculos profissionais.
      </p>
      <Link
        href="/home/register-business"
        className="mt-4 inline-flex cursor-pointer items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-on-primary transition-opacity hover:opacity-92"
      >
        <Building2 className="h-4 w-4" />
        Cadastrar meu negócio
      </Link>
    </div>
  )
}
