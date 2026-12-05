'use client'

import { useEffect, useMemo, useState, useTransition } from 'react'
import { createPortal } from 'react-dom'
import { usePathname, useRouter } from 'next/navigation'
import Link from 'next/link'
import {
  Building2,
  Check,
  Loader2,
  Plus,
  Search,
  UserCircle2,
  X,
} from 'lucide-react'
import { accessBusiness, switchBusiness } from '@/lib/actions/business'
import { AccountBusinessMetaBadges } from '@/components/AccountBusinessMetaBadges'
import type { BusinessOption } from '@/components/AccountSelector'
import { filterBusinessesByQuery } from '@/components/business/business-switcher-utils'

type Props = {
  businesses: BusinessOption[]
  currentBusinessId?: string
  /** `compact` = linhas densas (dropdown); `page` = cards maiores com busca. */
  variant?: 'compact' | 'page'
  onNavigate?: () => void
  showAddBusiness?: boolean
}

export function BusinessSwitcherPanel({
  businesses,
  currentBusinessId,
  variant = 'page',
  onNavigate,
  showAddBusiness = true,
}: Props) {
  const [query, setQuery] = useState('')
  const [switching, setSwitching] = useState<string | null>(null)
  const [isNavigating, setIsNavigating] = useState(false)
  const [isPending, startTransition] = useTransition()
  const router = useRouter()
  const pathname = usePathname()

  useEffect(() => {
    setIsNavigating(false)
    setSwitching(null)
  }, [pathname, currentBusinessId])

  const ownedBusinesses = useMemo(
    () => businesses.filter((b) => b.isOwned !== false),
    [businesses],
  )
  const linkedBusinesses = useMemo(
    () => businesses.filter((b) => b.isOwned === false),
    [businesses],
  )

  const filteredOwned = useMemo(
    () => filterBusinessesByQuery(ownedBusinesses, query),
    [ownedBusinesses, query],
  )
  const filteredLinked = useMemo(
    () => filterBusinessesByQuery(linkedBusinesses, query),
    [linkedBusinesses, query],
  )

  function handleOwnedBusinessClick(businessId: string) {
    const onBusinessDashboard = pathname.startsWith('/b/dashboard')
    if (businessId === currentBusinessId && onBusinessDashboard) {
      onNavigate?.()
      return
    }
    setSwitching(businessId)
    setIsNavigating(true)
    onNavigate?.()
    startTransition(async () => {
      await accessBusiness(businessId)
    })
  }

  function handleLinkedBusinessSwitch(businessId: string) {
    const onProDashboard = pathname.startsWith('/p/dashboard')
    if (businessId === currentBusinessId && onProDashboard) {
      onNavigate?.()
      return
    }
    setSwitching(businessId)
    setIsNavigating(true)
    onNavigate?.()
    startTransition(async () => {
      await switchBusiness(businessId)
      router.push('/p/dashboard/home')
    })
  }

  const isCompact = variant === 'compact'
  const hasResults = filteredOwned.length > 0 || filteredLinked.length > 0

  return (
    <>
      {(isPending || isNavigating) &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed inset-0 z-[9999] flex flex-col items-center justify-center gap-3 bg-surface/70 backdrop-blur-sm dark:bg-surface/70">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
            <p className="text-sm font-medium text-on-surface-variant">Trocando negócio…</p>
          </div>,
          document.body,
        )}

      {!isCompact ? (
        <div className="relative mb-4">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-on-surface-variant" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar por nome, cidade ou estado…"
            className="w-full rounded-2xl border border-outline-variant/55 bg-surface-container-low py-3 pl-10 pr-10 text-sm text-on-surface outline-none ring-primary/30 transition-shadow placeholder:text-on-surface-variant focus:border-primary/40 focus:ring-2"
            aria-label="Buscar negócios"
          />
          {query ? (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-xl text-on-surface-variant transition-colors hover:bg-surface-container hover:text-on-surface"
              aria-label="Limpar busca"
            >
              <X className="h-4 w-4" />
            </button>
          ) : null}
        </div>
      ) : null}

      {!hasResults ? (
        <p className="px-4 py-6 text-center text-sm text-on-surface-variant">
          Nenhum negócio encontrado para &quot;{query.trim()}&quot;.
        </p>
      ) : (
        <>
          {filteredOwned.length > 0 ? (
            <BusinessSection
              title="Meus negócios"
              businesses={filteredOwned}
              currentBusinessId={currentBusinessId}
              switching={switching}
              variant={variant}
              onSelect={handleOwnedBusinessClick}
              icon="owned"
              showManageLink={isCompact}
              onNavigate={onNavigate}
            />
          ) : null}

          {filteredLinked.length > 0 ? (
            <BusinessSection
              title="Negócios vinculados"
              businesses={filteredLinked}
              currentBusinessId={currentBusinessId}
              switching={switching}
              variant={variant}
              onSelect={handleLinkedBusinessSwitch}
              icon="linked"
              showManageLink={isCompact && filteredOwned.length === 0}
              onNavigate={onNavigate}
            />
          ) : null}
        </>
      )}

      {showAddBusiness ? (
        <Link
          href="/home/register-business"
          onClick={() => onNavigate?.()}
          className={[
            'flex w-full cursor-pointer items-center gap-3 transition-colors',
            isCompact
              ? 'rounded-2xl p-3 hover:bg-surface-container-low'
              : 'mt-4 rounded-2xl border border-dashed border-primary/30 p-4 hover:bg-primary/5',
          ].join(' ')}
        >
          <div
            className={[
              'flex shrink-0 items-center justify-center rounded-full',
              isCompact
                ? 'h-9 w-9 bg-surface-container-high'
                : 'h-10 w-10 bg-primary/10',
            ].join(' ')}
          >
            <Plus
              className={[
                'h-4 w-4',
                isCompact ? 'text-on-surface-variant' : 'text-primary',
              ].join(' ')}
            />
          </div>
          <div className="text-left">
            <p className="text-sm font-semibold text-on-surface">Adicionar negócio</p>
            {!isCompact ? (
              <p className="text-xs text-on-surface-variant">Cadastre um novo negócio na plataforma</p>
            ) : null}
          </div>
        </Link>
      ) : null}
    </>
  )
}

function BusinessSection({
  title,
  businesses,
  currentBusinessId,
  switching,
  variant,
  onSelect,
  icon,
  showManageLink = false,
  onNavigate,
}: {
  title: string
  businesses: BusinessOption[]
  currentBusinessId?: string
  switching: string | null
  variant: 'compact' | 'page'
  onSelect: (businessId: string) => void
  icon: 'owned' | 'linked'
  showManageLink?: boolean
  onNavigate?: () => void
}) {
  const isCompact = variant === 'compact'

  return (
    <div className={isCompact ? '' : 'mb-6'}>
      <div
        className={[
          'flex items-center justify-between gap-2',
          isCompact ? 'px-4 pb-1 pt-2' : 'mb-3',
        ].join(' ')}
      >
        <p
          className={[
            'font-bold uppercase tracking-wider text-outline',
            isCompact ? 'text-[11px]' : 'text-xs',
          ].join(' ')}
        >
          {title}
        </p>
        {showManageLink ? (
          <Link
            href="/home/businesses"
            onClick={() => onNavigate?.()}
            className="inline-flex shrink-0 cursor-pointer items-center gap-0.5 text-[11px] font-bold text-primary transition-colors hover:text-primary/80"
          >
            Gerenciar
          </Link>
        ) : null}
      </div>

      <div className={isCompact ? '' : 'space-y-2.5'}>
        {businesses.map((b) => (
          <BusinessRow
            key={b.id}
            business={b}
            isActive={b.id === currentBusinessId}
            isSwitching={switching === b.id}
            variant={variant}
            icon={icon}
            onSelect={() => onSelect(b.id)}
          />
        ))}
      </div>
    </div>
  )
}

function BusinessRow({
  business,
  isActive,
  isSwitching,
  variant,
  icon,
  onSelect,
}: {
  business: BusinessOption
  isActive: boolean
  isSwitching: boolean
  variant: 'compact' | 'page'
  icon: 'owned' | 'linked'
  onSelect: () => void
}) {
  const isCompact = variant === 'compact'

  return (
    <button
      type="button"
      onClick={onSelect}
      className={[
        'flex w-full cursor-pointer items-center gap-3 text-left transition-colors',
        isCompact
          ? 'rounded-2xl p-3'
          : 'rounded-2xl border border-outline-variant/50 bg-surface-container-low p-4 hover:border-primary/25 hover:bg-surface-container dark:border-outline-variant/40',
        isActive
          ? isCompact
            ? 'bg-surface-container-low'
            : 'border-primary/30 bg-primary/5 ring-1 ring-primary/15'
          : isCompact
            ? 'hover:bg-surface-container-low'
            : '',
      ].join(' ')}
    >
      <div
        className={[
          'flex shrink-0 items-center justify-center overflow-hidden rounded-full',
          isCompact ? 'h-9 w-9' : 'h-11 w-11',
          icon === 'owned' ? 'bg-secondary-container' : 'bg-tertiary-container',
        ].join(' ')}
      >
        {isSwitching ? (
          <Loader2
            className={[
              'animate-spin',
              isCompact ? 'h-4 w-4' : 'h-5 w-5',
              icon === 'owned' ? 'text-on-secondary-container' : 'text-on-tertiary-container',
            ].join(' ')}
          />
        ) : business.avatar_url ? (
          <img src={business.avatar_url} alt={business.name} className="h-full w-full object-cover" />
        ) : icon === 'owned' ? (
          <UserCircle2
            className={[
              isCompact ? 'h-5 w-5' : 'h-6 w-6',
              'text-on-secondary-container',
            ].join(' ')}
          />
        ) : (
          <Building2
            className={[
              isCompact ? 'h-4 w-4' : 'h-5 w-5',
              'text-on-tertiary-container',
            ].join(' ')}
          />
        )}
      </div>

      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-bold text-on-surface">{business.name}</p>
        <p className="truncate text-xs text-on-surface-variant">
          {business.city}, {business.state}
        </p>
        {business.isOwned !== false ? (
          <AccountBusinessMetaBadges
            planName={business.planName}
            planSlug={business.planSlug}
            accountStatus={business.accountStatus}
          />
        ) : null}
      </div>

      {isActive ? <Check className="h-4 w-4 shrink-0 text-primary" /> : null}
    </button>
  )
}
