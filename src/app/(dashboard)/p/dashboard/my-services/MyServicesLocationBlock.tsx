'use client'

import Link from 'next/link'
import {
  BriefcaseBusiness,
  Building2,
  ListChecks,
  ListX,
  Sparkles,
  Tag,
} from 'lucide-react'
import type { ProfessionalServiceLink } from '@/lib/actions/professionals'
import { formatServiceLocationBadge, getServiceLocationIds } from '@/lib/booking/service-location-scope'
import { useLinkedDelegationNav } from '@/app/(dashboard)/LinkedDelegationNavContext'
import type { ServiceItem } from './service-link-scope'
import {
  countEnabledServicesAtScope,
  filterServicesForLocation,
  isLinkEnabledAtScope,
} from './service-link-scope'

type ServiceFilter = 'all' | 'enabled' | 'available'

function formatDuration(min: number) {
  if (min < 60) return `${min} min`
  const h = Math.floor(min / 60)
  const m = min % 60
  return m > 0 ? `${h}h ${m}min` : `${h}h`
}

function formatPrice(cents: number) {
  if (cents === 0) return 'Gratuito'
  return (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

function CampaignServiceBadge({ compact = false }: { compact?: boolean }) {
  return (
    <span
      className={[
        'inline-flex shrink-0 items-center rounded-md bg-violet-500/12 font-bold uppercase tracking-wide text-violet-800 dark:text-violet-300',
        compact ? 'px-1.5 py-0.5 text-[10px]' : 'px-2 py-0.5 text-[10px]',
      ].join(' ')}
      title="Serviço exclusivo para links de campanha — não precisa estar habilitado aqui"
    >
      Campanha
    </span>
  )
}

interface Props {
  locationLabel: string
  scopeLocationId: string | null
  allServices: ServiceItem[]
  serviceLinks: ProfessionalServiceLink[]
  serviceSearch: string
  serviceFilter: ServiceFilter
  loading: boolean
  isManageVariant: boolean
  locationNameById: Map<string, string>
  onToggle: (serviceId: string, scopeLocationId: string | null) => void
  onSelectAll: (scopeLocationId: string | null) => void
  onClearAll: (scopeLocationId: string | null) => void
  showCatalogEmpty?: boolean
}

export function MyServicesLocationBlock({
  locationLabel,
  scopeLocationId,
  allServices,
  serviceLinks,
  serviceSearch,
  serviceFilter,
  loading,
  isManageVariant,
  locationNameById,
  onToggle,
  onSelectAll,
  onClearAll,
  showCatalogEmpty = true,
}: Props) {
  const { isLinkedProfessional } = useLinkedDelegationNav()

  const locationScopedServices = filterServicesForLocation(allServices, scopeLocationId)
  const activeServices = locationScopedServices.filter(s => s.is_active)
  const inactiveServices = locationScopedServices.filter(s => !s.is_active)
  const enabledCount = countEnabledServicesAtScope(
    serviceLinks,
    scopeLocationId,
    activeServices.map(s => s.id)
  )
  const totalActive = activeServices.length

  const filteredActiveServices = activeServices.filter(service => {
    const q = serviceSearch.trim().toLowerCase()
    if (q && !service.name.toLowerCase().includes(q)) return false
    const checked = isLinkEnabledAtScope(serviceLinks, service.id, scopeLocationId)
    if (serviceFilter === 'enabled') return checked
    if (serviceFilter === 'available') return !checked
    return true
  })

  const hasSearchOrFilter =
    serviceSearch.trim().length > 0 || serviceFilter !== 'all'

  if (allServices.length === 0 && showCatalogEmpty) {
    return (
      <section className="overflow-hidden rounded-3xl border border-outline-variant/25 bg-surface-container-lowest shadow-ambient">
        <div className="flex items-center gap-2 border-b border-outline-variant/20 bg-surface-container-low/80 px-5 py-4">
          <Building2 className="h-5 w-5 shrink-0 text-primary" aria-hidden />
          <h2 className="text-base font-bold tracking-tight text-on-surface">{locationLabel}</h2>
        </div>
        <div className="py-16 text-center">
          <p className="mb-1 text-sm font-semibold text-on-surface">Nenhum serviço cadastrado</p>
          <p className="text-xs text-on-surface-variant">
            {isLinkedProfessional ? (
              'Peça ao dono do negócio para cadastrar serviços no painel de configurações.'
            ) : (
              <>
                Cadastre serviços em{' '}
                <Link href="/b/dashboard/services" className="text-primary hover:underline">
                  Painel de Configurações → Serviços
                </Link>
                .
              </>
            )}
          </p>
        </div>
      </section>
    )
  }

  if (activeServices.length === 0 && inactiveServices.length === 0) {
    return (
      <section className="overflow-hidden rounded-3xl border border-outline-variant/25 bg-surface-container-lowest shadow-ambient">
        <div className="flex items-center gap-2 border-b border-outline-variant/20 bg-surface-container-low/80 px-5 py-4">
          <Building2 className="h-5 w-5 shrink-0 text-primary" aria-hidden />
          <h2 className="text-base font-bold tracking-tight text-on-surface">{locationLabel}</h2>
        </div>
        <p className="px-5 py-10 text-center text-sm text-on-surface-variant">
          Nenhum serviço cadastrado para esta unidade.
        </p>
      </section>
    )
  }

  return (
    <section
      className={[
        'overflow-hidden border border-outline-variant/25 bg-surface-container-lowest',
        isManageVariant ? 'rounded-xl' : 'rounded-3xl shadow-ambient',
      ].join(' ')}
    >
      <div className="flex flex-col gap-3 border-b border-outline-variant/20 bg-surface-container-low/80 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div className="flex min-w-0 items-center gap-2">
          <Building2 className="h-5 w-5 shrink-0 text-primary" aria-hidden />
          <div className="min-w-0">
            <h2 className="truncate text-base font-bold tracking-tight text-on-surface">
              {locationLabel}
            </h2>
            <p className="mt-0.5 text-xs text-on-surface-variant">
              {enabledCount} de {totalActive} serviço{totalActive !== 1 ? 's' : ''} habilitado
              {enabledCount !== 1 ? 's' : ''}
            </p>
          </div>
        </div>
        {totalActive > 0 ? (
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => onSelectAll(scopeLocationId)}
              disabled={loading || enabledCount === totalActive}
              title="Habilitar todos os serviços desta unidade"
              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-outline-variant/35 bg-surface-container px-2.5 py-2 text-[11px] font-semibold text-primary hover:border-primary/40 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ListChecks className="h-3.5 w-3.5 shrink-0" aria-hidden />
              Todos
            </button>
            <button
              type="button"
              onClick={() => onClearAll(scopeLocationId)}
              disabled={loading || enabledCount === 0}
              title="Remover todos os serviços desta unidade"
              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-outline-variant/35 bg-surface-container px-2.5 py-2 text-[11px] font-semibold text-on-surface-variant hover:bg-surface-container-high disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ListX className="h-3.5 w-3.5 shrink-0" aria-hidden />
              Nenhum
            </button>
          </div>
        ) : null}
      </div>

      {activeServices.length > 0 ? (
        <div className={isManageVariant ? 'overflow-hidden' : 'p-3 sm:p-4'}>
          <div className={isManageVariant ? '' : 'space-y-2'}>
            {filteredActiveServices.length === 0 ? (
              <p
                className={[
                  'px-4 py-8 text-center text-sm text-on-surface-variant',
                  isManageVariant ? '' : 'rounded-xl border border-dashed border-outline-variant/40',
                ].join(' ')}
              >
                {hasSearchOrFilter
                  ? 'Nenhum serviço encontrado com os filtros atuais nesta unidade.'
                  : 'Nenhum serviço ativo nesta unidade.'}
              </p>
            ) : null}
            {filteredActiveServices.map((service, index) => {
              const checked = isLinkEnabledAtScope(serviceLinks, service.id, scopeLocationId)
              const serviceLocBadge = formatServiceLocationBadge(
                getServiceLocationIds(service),
                locationNameById
              )
              return (
                <button
                  key={service.id}
                  type="button"
                  onClick={() => onToggle(service.id, scopeLocationId)}
                  disabled={loading}
                  className={[
                    'group flex w-full min-w-0 cursor-pointer items-center text-left transition-colors',
                    isManageVariant
                      ? [
                          'gap-2.5 px-3 py-2.5',
                          index > 0 ? 'border-t border-outline-variant/15' : '',
                          checked ? 'bg-primary/6' : 'hover:bg-surface-container-low',
                        ].join(' ')
                      : [
                          'gap-3 rounded-xl border px-3 py-3.5 sm:gap-4 sm:px-4 sm:py-3',
                          checked
                            ? 'border-primary/20 bg-primary/8'
                            : 'border-transparent bg-surface-container-low hover:bg-surface-container-high',
                        ].join(' '),
                  ].join(' ')}
                >
                  <div
                    className={[
                      'flex shrink-0 items-center justify-center rounded-lg transition-all',
                      isManageVariant ? 'h-8 w-8' : 'h-11 w-11 rounded-xl',
                      checked
                        ? 'bg-primary text-on-primary shadow-ambient'
                        : 'bg-surface-container-highest text-on-surface-variant group-hover:bg-surface-container-highest',
                    ].join(' ')}
                  >
                    <BriefcaseBusiness className={isManageVariant ? 'h-4 w-4' : 'h-5 w-5'} />
                  </div>

                  <div className="min-w-0 flex-1">
                    <p
                      className={[
                        isManageVariant
                          ? 'text-sm font-semibold leading-snug text-on-surface'
                          : 'truncate text-sm font-bold tracking-tight',
                        checked ? 'text-primary' : 'text-on-surface',
                      ].join(' ')}
                    >
                      {service.name}
                    </p>
                    <div
                      className={[
                        'flex flex-wrap items-center gap-x-2 gap-y-0.5',
                        isManageVariant ? 'mt-0.5' : 'mt-1 gap-3',
                      ].join(' ')}
                    >
                      {serviceLocBadge ? (
                        <span
                          className="inline-flex items-center rounded-md bg-secondary-container/70 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-on-secondary-container"
                          title={serviceLocBadge.title}
                        >
                          {serviceLocBadge.label}
                        </span>
                      ) : null}
                      {service.is_campaign_only ? (
                        <CampaignServiceBadge compact={isManageVariant} />
                      ) : null}
                      <span className="flex items-center gap-1 text-xs text-on-surface-variant">
                        <BriefcaseBusiness className="h-3 w-3 shrink-0" />
                        {formatDuration(service.duration_min)}
                      </span>
                      {service.price_cents !== null && (
                        <span className="flex items-center gap-1 text-xs text-on-surface-variant">
                          <Tag className="h-3 w-3 shrink-0" />
                          {formatPrice(service.price_cents)}
                        </span>
                      )}
                    </div>
                  </div>

                  <div
                    className={[
                      'relative inline-flex h-5 w-9 shrink-0 rounded-full transition-colors',
                      checked ? 'bg-primary' : 'bg-surface-container-highest',
                    ].join(' ')}
                  >
                    <span
                      className={[
                        'mt-0.5 inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform',
                        checked ? 'translate-x-4' : 'translate-x-0.5',
                      ].join(' ')}
                    />
                  </div>
                </button>
              )
            })}
          </div>
        </div>
      ) : null}

      {inactiveServices.length > 0 ? (
        <div className="border-t border-outline-variant/20 px-4 py-4 sm:px-5">
          <p className="mb-3 flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-widest text-outline">
            <Sparkles className="h-3 w-3" />
            Serviços inativos ({inactiveServices.length})
          </p>
          <div className="space-y-1.5 opacity-50">
            {inactiveServices.map(service => (
              <div
                key={service.id}
                className="flex items-center gap-4 rounded-2xl border border-transparent bg-surface-container-low px-4 py-3.5 sm:px-5"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-surface-container-highest text-outline">
                  <BriefcaseBusiness className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-on-surface-variant">
                    {service.name}
                  </p>
                  <div className="mt-0.5 flex items-center gap-3">
                    <span className="flex items-center gap-1 text-xs text-outline">
                      <BriefcaseBusiness className="h-3 w-3" />
                      {formatDuration(service.duration_min)}
                    </span>
                    {service.is_campaign_only ? <CampaignServiceBadge /> : null}
                    <span className="rounded-full bg-surface-container-highest px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-outline">
                      Inativo
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </section>
  )
}
