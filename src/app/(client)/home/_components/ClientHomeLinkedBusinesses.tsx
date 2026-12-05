'use client'

import { useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Building2, ChevronRight, Loader2 } from 'lucide-react'
import { switchBusiness } from '@/lib/actions/business'
import type { BusinessOption } from '@/components/AccountSelector'
import { clientIconTile, clientInsetPanel, clientSection } from './client-home-styles'

type Props = {
  businesses: BusinessOption[]
}

export function ClientHomeLinkedBusinesses({ businesses }: Props) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()

  if (businesses.length === 0) return null

  function openLinked(businessId: string) {
    startTransition(async () => {
      await switchBusiness(businessId)
      router.push('/p/dashboard/home')
    })
  }

  return (
    <section className={`${clientSection} p-4 sm:p-6`}>
      <header className="mb-4 flex items-center gap-2">
        <span className={clientIconTile}>
          <Building2 className="h-4 w-4" />
        </span>
        <h2 className="text-base font-bold text-on-surface sm:text-lg">Negócios vinculados</h2>
      </header>

      <ul className="space-y-2.5 sm:space-y-3">
        {businesses.map((b) => (
          <li key={b.id}>
            <button
              type="button"
              disabled={isPending}
              onClick={() => openLinked(b.id)}
              className={`${clientInsetPanel} flex w-full cursor-pointer items-center justify-between gap-3 p-3.5 text-left transition-colors hover:border-tertiary/25 hover:bg-surface-container disabled:opacity-60 sm:p-4`}
            >
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-tertiary/12 text-sm font-bold text-tertiary ring-1 ring-tertiary/15">
                  {isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    b.name.charAt(0).toUpperCase()
                  )}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-on-surface sm:text-base">{b.name}</p>
                  <p className="truncate text-xs text-on-surface-variant sm:text-sm">
                    {b.city}, {b.state}
                  </p>
                </div>
              </div>
              <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-tertiary sm:text-sm">
                Painel profissional
                <ChevronRight className="h-4 w-4" />
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
