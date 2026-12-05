'use client'

import Link from 'next/link'
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from 'react'
import { getProfessionalServiceLinks, type ProfessionalServiceLink } from '@/lib/actions/professionals'
import type { Location } from '@/lib/actions/locations'
import { useProfessionalFilter } from '@/app/(dashboard)/ProfessionalFilterContext'
import { formatServiceLocationBadge, getServiceLocationIds } from '@/lib/booking/service-location-scope'
import type { ServiceItem } from './service-link-scope'
import { isLinkEnabledAtScope } from './service-link-scope'
import {
  BriefcaseBusiness,
  Building2,
  CheckCircle2,
  ExternalLink,
  Loader2,
  Tag,
} from 'lucide-react'

const AVATAR_COLORS = [
  'from-blue-500 to-indigo-600',
  'from-violet-500 to-purple-600',
  'from-emerald-500 to-teal-600',
  'from-orange-500 to-amber-600',
  'from-rose-500 to-pink-600',
  'from-cyan-500 to-sky-600',
]

function avatarColor(id: string) {
  let n = 0
  for (let i = 0; i < id.length; i++) n += id.charCodeAt(i)
  return AVATAR_COLORS[n % AVATAR_COLORS.length]
}

function getInitials(name: string) {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map(n => n[0])
    .join('')
    .toUpperCase()
}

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

interface Props {
  allServices: ServiceItem[]
  initialServiceLinks?: ProfessionalServiceLink[]
  /** @deprecated */
  initialServiceIds?: string[]
  locations?: Location[]
  canManageInBusinessPanel: boolean
}

export function MyServicesReadOnlyClient({
  allServices,
  initialServiceLinks,
  initialServiceIds = [],
  locations = [],
  canManageInBusinessPanel,
}: Props) {
  const bootLinks =
    initialServiceLinks ??
    initialServiceIds.map(serviceId => ({ serviceId, locationId: null as string | null }))

  const { selectedProfId, professionals } = useProfessionalFilter()
  const mountedRef = useRef(false)
  const [serviceLinks, setServiceLinks] = useState<ProfessionalServiceLink[]>(bootLinks)
  const [loading, startTransition] = useTransition()

  const activeLocations = useMemo(
    () => locations.filter(l => l.is_active),
    [locations]
  )
  const useMultiLocation = activeLocations.length > 1

  const locationNameById = useMemo(() => {
    const map = new Map<string, string>()
    for (const loc of locations) map.set(loc.id, loc.name)
    return map
  }, [locations])

  const loadLinks = useCallback((profId: string) => {
    startTransition(async () => {
      setServiceLinks([])
      const links = await getProfessionalServiceLinks(profId)
      setServiceLinks(links)
    })
  }, [])

  useEffect(() => {
    if (!mountedRef.current) {
      mountedRef.current = true
      return
    }
    if (!selectedProfId) {
      queueMicrotask(() => setServiceLinks([]))
      return
    }
    loadLinks(selectedProfId)
  }, [selectedProfId, loadLinks])

  const selectedProf = professionals.find(p => p.id === selectedProfId)

  const locationBlocks = useMemo(() => {
    const activeServices = allServices.filter(s => s.is_active)

    if (!useMultiLocation) {
      const entries = activeServices
        .filter(service => isLinkEnabledAtScope(serviceLinks, service.id, null))
        .map(service => ({ service }))
      return [
        {
          key: 'single',
          label: activeLocations[0]?.name ?? 'Serviços habilitados',
          entries,
        },
      ]
    }

    return activeLocations.map(loc => ({
      key: loc.id,
      label: loc.name,
      entries: activeServices
        .filter(service => isLinkEnabledAtScope(serviceLinks, service.id, loc.id))
        .map(service => ({ service })),
    }))
  }, [activeLocations, allServices, serviceLinks, useMultiLocation])

  const enabledCount = locationBlocks.reduce((sum, block) => sum + block.entries.length, 0)

  if (!selectedProf) {
    return (
      <div className="flex items-center justify-center bg-surface-container-lowest rounded-3xl shadow-ambient p-16">
        <div className="text-center max-w-sm">
          <h3 className="text-lg font-bold text-on-surface mb-1 tracking-tight">
            Nenhum profissional selecionado
          </h3>
          <p className="text-sm text-on-surface-variant leading-relaxed">
            Selecione um profissional no menu para ver os serviços habilitados.
          </p>
        </div>
      </div>
    )
  }

  const manageHref =
    selectedProfId != null ? `/b/dashboard/professionals/${selectedProfId}/manage` : '/b/dashboard/professionals'

  return (
    <div className="flex gap-5 items-start flex-col lg:flex-row">
      <aside className="w-full lg:w-72 xl:w-80 shrink-0 flex flex-col gap-4">
        <section className="bg-surface-container-lowest rounded-3xl shadow-ambient px-6 py-5">
          <div className="flex items-center gap-3 mb-5">
            <div
              className={[
                'w-14 h-14 rounded-2xl shrink-0 flex items-center justify-center text-white font-bold text-lg overflow-hidden',
                `bg-gradient-to-br ${avatarColor(selectedProf.id)}`,
              ].join(' ')}
            >
              {selectedProf.avatar_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={selectedProf.avatar_url}
                  alt={selectedProf.name}
                  className="w-full h-full object-cover"
                />
              ) : (
                getInitials(selectedProf.name)
              )}
            </div>
            <div className="min-w-0">
              <p className="text-base font-bold text-on-surface truncate tracking-tight">
                {selectedProf.name}
              </p>
              <p className="text-xs text-on-surface-variant mt-0.5">
                {selectedProf.profession ?? 'Profissional'}
              </p>
            </div>
          </div>
          <div className="bg-primary/8 rounded-2xl p-3.5 text-center border border-primary/15">
            <p className="text-2xl font-black text-primary tabular-nums">{enabledCount}</p>
            <p className="text-[10px] font-bold text-primary/70 uppercase tracking-widest mt-0.5">
              {useMultiLocation ? 'Vínculos' : 'Serviços habilitados'}
            </p>
          </div>
        </section>

        <section className="bg-surface-container-lowest rounded-3xl shadow-ambient px-6 py-5">
          <p className="text-xs text-on-surface-variant leading-relaxed mb-4">
            {canManageInBusinessPanel ? (
              <>Lista somente leitura. Para alterar, use o painel de configurações.</>
            ) : (
              <>Para alterar os serviços habilitados, fale com o responsável pelo negócio.</>
            )}
          </p>
          {canManageInBusinessPanel && selectedProfId && (
            <Link
              href={manageHref}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-primary/25 bg-primary/8 px-4 py-2.5 text-sm font-semibold text-primary hover:bg-primary/12 transition-colors cursor-pointer"
            >
              Alterar no painel de configurações
              <ExternalLink className="w-4 h-4 shrink-0" aria-hidden />
            </Link>
          )}
        </section>
      </aside>

      <div className="flex-1 min-w-0 w-full">
        <div className="relative space-y-5">
          {loading && (
            <div className="absolute inset-0 z-10 flex items-center justify-center rounded-3xl bg-surface/70 backdrop-blur-sm">
              <Loader2 className="w-8 h-8 animate-spin text-primary" aria-hidden />
            </div>
          )}

          <div>
            <h3 className="text-base font-bold text-on-surface tracking-tight">
              {useMultiLocation ? 'Serviços por clínica' : 'Serviços habilitados para este profissional'}
            </h3>
            <p className="text-xs text-on-surface-variant mt-0.5">
              {enabledCount === 0
                ? 'Nenhum serviço habilitado'
                : useMultiLocation
                  ? `${enabledCount} vínculo${enabledCount !== 1 ? 's' : ''} em ${activeLocations.length} unidade${activeLocations.length !== 1 ? 's' : ''}`
                  : `${enabledCount} serviço${enabledCount !== 1 ? 's' : ''} na agenda pública`}
            </p>
          </div>

          {allServices.length > 0 && enabledCount === 0 && !loading && (
            <div className="py-12 text-center rounded-3xl border border-outline-variant/25 bg-surface-container-lowest shadow-ambient">
              <BriefcaseBusiness className="w-10 h-10 mx-auto text-on-surface-variant mb-3" aria-hidden />
              <p className="text-sm font-semibold text-on-surface mb-1">
                Nenhum serviço habilitado ainda
              </p>
            </div>
          )}

          {locationBlocks.map(block => (
            <section
              key={block.key}
              className="rounded-3xl border border-outline-variant/25 bg-surface-container-lowest shadow-ambient overflow-hidden"
            >
              <div className="flex items-center gap-2 px-5 py-4 border-b border-outline-variant/20 bg-surface-container-low/80">
                <Building2 className="w-5 h-5 text-primary shrink-0" aria-hidden />
                <div className="min-w-0 flex-1">
                  <h2 className="text-base font-bold text-on-surface tracking-tight truncate">
                    {block.label}
                  </h2>
                  <p className="text-xs text-on-surface-variant mt-0.5">
                    {block.entries.length === 0
                      ? 'Nenhum serviço habilitado nesta unidade'
                      : `${block.entries.length} serviço${block.entries.length !== 1 ? 's' : ''} habilitado${block.entries.length !== 1 ? 's' : ''}`}
                  </p>
                </div>
              </div>

              {block.entries.length === 0 ? (
                <p className="px-5 py-8 text-center text-sm text-on-surface-variant">
                  Este profissional ainda não oferece serviços nesta clínica.
                </p>
              ) : (
                <ul className="divide-y divide-outline-variant/15">
                  {block.entries.map(({ service }) => {
                    const serviceLocBadge = formatServiceLocationBadge(
                      getServiceLocationIds(service),
                      locationNameById
                    )
                    return (
                      <li
                        key={service.id}
                        className="flex items-center gap-4 px-5 py-4"
                      >
                        <div className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0 bg-primary text-on-primary shadow-ambient">
                          <BriefcaseBusiness className="w-5 h-5" aria-hidden />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-bold text-primary truncate tracking-tight">
                            {service.name}
                          </p>
                          <div className="flex items-center gap-2 mt-1 flex-wrap">
                            {serviceLocBadge ? (
                              <span
                                className="inline-flex items-center rounded-md bg-surface-container-high px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-on-surface-variant"
                                title={serviceLocBadge.title}
                              >
                                Catálogo: {serviceLocBadge.label}
                              </span>
                            ) : null}
                            <span className="flex items-center gap-1 text-xs text-on-surface-variant">
                              {formatDuration(service.duration_min)}
                            </span>
                            {service.price_cents !== null && (
                              <span className="flex items-center gap-1 text-xs text-on-surface-variant">
                                <Tag className="w-3 h-3 shrink-0" aria-hidden />
                                {formatPrice(service.price_cents)}
                              </span>
                            )}
                          </div>
                        </div>
                        <CheckCircle2 className="w-5 h-5 text-primary shrink-0" aria-hidden />
                      </li>
                    )
                  })}
                </ul>
              )}
            </section>
          ))}
        </div>
      </div>
    </div>
  )
}
