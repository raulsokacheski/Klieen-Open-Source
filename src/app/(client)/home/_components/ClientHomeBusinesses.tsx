import Link from 'next/link'
import { Building2, ChevronRight, Plus, Sparkles } from 'lucide-react'
import { accessBusiness } from '@/lib/actions/business'
import { BUSINESS_DROPDOWN_FULL_LIST_LIMIT } from '@/components/business/business-switcher-utils'
import { clientIconTile, clientInsetPanel, clientSection } from './client-home-styles'

type Business = {
  id: string
  name: string
  specialty?: string | null
  city: string
  state: string
}

type Props = {
  businesses: Business[]
}

export function ClientHomeBusinesses({ businesses }: Props) {
  const hasMany = businesses.length > BUSINESS_DROPDOWN_FULL_LIST_LIMIT
  const visibleBusinesses = hasMany ? businesses.slice(0, BUSINESS_DROPDOWN_FULL_LIST_LIMIT) : businesses

  return (
    <section className={`${clientSection} p-4 sm:p-6`}>
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className={clientIconTile}>
            <Building2 className="h-4 w-4" />
          </span>
          <h2 className="text-base font-bold text-on-surface sm:text-lg">Meus negócios</h2>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {hasMany ? (
            <Link
              href="/home/businesses"
              className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-3 py-2 text-xs font-semibold text-primary transition-colors hover:bg-primary/10"
            >
              Ver todos ({businesses.length})
              <ChevronRight className="h-3.5 w-3.5" />
            </Link>
          ) : null}
          <Link
            href="/home/register-business"
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-primary/12 px-3 py-2 text-xs font-semibold text-primary ring-1 ring-primary/15 transition-colors hover:bg-primary/18 dark:bg-primary/18 dark:ring-primary/25"
          >
            <Plus className="h-3.5 w-3.5" />
            Adicionar
          </Link>
        </div>
      </header>

      {businesses.length === 0 ? (
        <EmptyBusinesses />
      ) : (
        <ul className="space-y-2.5 sm:space-y-3">
          {visibleBusinesses.map((b) => (
            <li key={b.id}>
              <form action={accessBusiness.bind(null, b.id)}>
                <button
                  type="submit"
                  className={`${clientInsetPanel} flex w-full cursor-pointer items-center justify-between gap-3 p-3.5 text-left transition-colors hover:border-primary/25 hover:bg-surface-container sm:p-4`}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/12 text-sm font-bold text-primary ring-1 ring-primary/15 dark:bg-primary/18">
                      {b.name.charAt(0).toUpperCase()}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-on-surface sm:text-base">{b.name}</p>
                      <p className="truncate text-xs text-on-surface-variant sm:text-sm">
                        {b.specialty ? b.specialty : `${b.city}, ${b.state}`}
                      </p>
                    </div>
                  </div>
                  <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-primary sm:text-sm">
                    Acessar
                    <ChevronRight className="h-4 w-4" />
                  </span>
                </button>
              </form>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function EmptyBusinesses() {
  return (
    <div className={`${clientInsetPanel} p-5 sm:p-6`}>
      <span className={clientIconTile}>
        <Sparkles className="h-5 w-5" />
      </span>
      <p className="mt-3 text-base font-bold text-on-surface">Cadastre sua clínica</p>
      <p className="mt-1 max-w-xl text-sm leading-relaxed text-on-surface-variant">
        Registre seu negócio para liberar o painel profissional com agenda, pacientes e relatórios.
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
