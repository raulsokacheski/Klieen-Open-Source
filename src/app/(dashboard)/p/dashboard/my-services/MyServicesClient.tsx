'use client'

import { useState, useTransition, useCallback, useEffect, useRef, useMemo } from 'react'
import {
  getProfessionalServiceLinks,
  saveProfessionalServiceLinks,
  type ProfessionalServiceLink,
} from '@/lib/actions/professionals'
import type { Location } from '@/lib/actions/locations'
import { useProfessionalFilter } from '@/app/(dashboard)/ProfessionalFilterContext'
import { toast } from '@/lib/toast'
import {
  Loader2,
  CheckCircle2,
  Search,
} from 'lucide-react'
import { MyServicesLocationBlock } from './MyServicesLocationBlock'
import {
  countEnabledAcrossLocations,
  countEnabledServicesAtScope,
  disableServiceAtScope,
  enableServiceAtScope,
  filterServicesForLocation,
  isLinkEnabledAtScope,
  type ServiceItem,
} from './service-link-scope'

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

function linksSnapshot(links: ProfessionalServiceLink[]): string {
  return JSON.stringify(
    [...links]
      .map(l => ({ s: l.serviceId, loc: l.locationId ?? '' }))
      .sort((a, b) => a.s.localeCompare(b.s) || a.loc.localeCompare(b.loc))
  )
}

export type { ServiceItem } from './service-link-scope'

interface Props {
  allServices: ServiceItem[]
  /** @deprecated Prefer initialServiceLinks */
  initialServiceIds?: string[]
  initialServiceLinks?: ProfessionalServiceLink[]
  locations?: Location[]
  initialLocationId?: string | null
  variant?: 'default' | 'manage'
}

type ServiceFilter = 'all' | 'enabled' | 'available'

function idsToLinks(ids: string[]): ProfessionalServiceLink[] {
  return ids.map(serviceId => ({ serviceId, locationId: null }))
}

export function MyServicesClient({
  allServices,
  initialServiceIds = [],
  initialServiceLinks,
  locations = [],
  variant = 'default',
}: Props) {
  const isManageVariant = variant === 'manage'
  const activeLocations = useMemo(
    () => locations.filter(l => l.is_active),
    [locations]
  )
  const useMultiLocation = activeLocations.length > 1

  const bootLinks = initialServiceLinks ?? idsToLinks(initialServiceIds)

  const { selectedProfId, professionals } = useProfessionalFilter()
  const mountedRef = useRef(false)
  const serviceLinksRef = useRef<ProfessionalServiceLink[]>(bootLinks)
  const selectedProfIdRef = useRef<string | null>(selectedProfId)
  const autosaveEnabledRef = useRef(true)
  const lastPersistedLinksRef = useRef(linksSnapshot(bootLinks))
  const savedHideTimerRef = useRef<number | null>(null)

  const [serviceLinks, setServiceLinks] = useState<ProfessionalServiceLink[]>(bootLinks)
  const [serviceSearch, setServiceSearch] = useState('')
  const [serviceFilter, setServiceFilter] = useState<ServiceFilter>('all')
  const [saveUi, setSaveUi] = useState<'idle' | 'saving' | 'saved'>('idle')
  const [loading, startLoadTransition] = useTransition()
  const [, startSaveTransition] = useTransition()

  useEffect(() => {
    return () => {
      if (savedHideTimerRef.current) {
        clearTimeout(savedHideTimerRef.current)
        savedHideTimerRef.current = null
      }
    }
  }, [])

  useEffect(() => {
    serviceLinksRef.current = serviceLinks
  }, [serviceLinks])

  useEffect(() => {
    selectedProfIdRef.current = selectedProfId
  }, [selectedProfId])

  const loadServices = useCallback((profId: string) => {
    startLoadTransition(async () => {
      try {
        const links = await getProfessionalServiceLinks(profId)
        const snap = linksSnapshot(links)
        lastPersistedLinksRef.current = snap
        setServiceLinks(links)
      } finally {
        autosaveEnabledRef.current = true
      }
    })
  }, [])

  useEffect(() => {
    if (!mountedRef.current) {
      mountedRef.current = true
      return
    }
    toast.dismissAutosave('services')
    if (savedHideTimerRef.current) {
      clearTimeout(savedHideTimerRef.current)
      savedHideTimerRef.current = null
    }
    setSaveUi('idle')
    autosaveEnabledRef.current = false
    setServiceLinks([])
    if (!selectedProfId) {
      autosaveEnabledRef.current = true
      lastPersistedLinksRef.current = linksSnapshot([])
      return
    }
    loadServices(selectedProfId)
  }, [selectedProfId, loadServices])

  useEffect(() => {
    if (!selectedProfId || loading || !autosaveEnabledRef.current) return

    const snap = linksSnapshot(serviceLinks)
    if (snap === lastPersistedLinksRef.current) return

    const tid = window.setTimeout(() => {
      if (!autosaveEnabledRef.current) return
      const profId = selectedProfIdRef.current
      if (!profId) return
      const latest = serviceLinksRef.current
      const latestSnap = linksSnapshot(latest)
      if (latestSnap === lastPersistedLinksRef.current) return

      setSaveUi('saving')
      startSaveTransition(async () => {
        const res = await saveProfessionalServiceLinks(profId, latest)
        if (res.error) {
          setSaveUi('idle')
          if (isManageVariant) toast.error(res.error)
          else toast.autosaveError(res.error, 'services')
          return
        }
        lastPersistedLinksRef.current = latestSnap
        setSaveUi('saved')
        if (savedHideTimerRef.current) clearTimeout(savedHideTimerRef.current)
        savedHideTimerRef.current = window.setTimeout(() => {
          savedHideTimerRef.current = null
          setSaveUi('idle')
        }, 2200)
        if (isManageVariant) {
          toast.success('Serviços atualizados!')
        } else {
          toast.autosaved(undefined, 'services')
        }
      })
    }, 480)

    return () => window.clearTimeout(tid)
  }, [serviceLinks, selectedProfId, loading, startSaveTransition, isManageVariant])

  const toggle = (serviceId: string, scopeLocationId: string | null) => {
    if (useMultiLocation && !scopeLocationId) return
    setSaveUi('idle')
    const otherLocationIds = activeLocations.map(l => l.id)
    setServiceLinks(prev => {
      if (isLinkEnabledAtScope(prev, serviceId, scopeLocationId)) {
        return disableServiceAtScope(prev, serviceId, scopeLocationId, otherLocationIds)
      }
      return enableServiceAtScope(prev, serviceId, scopeLocationId)
    })
  }

  const selectAll = (scopeLocationId: string | null) => {
    if (useMultiLocation && !scopeLocationId) return
    setSaveUi('idle')
    const locationScopedServices = filterServicesForLocation(allServices, scopeLocationId)
    const activeIds = locationScopedServices.filter(s => s.is_active).map(s => s.id)
    setServiceLinks(prev => {
      let next = prev
      for (const serviceId of activeIds) {
        next = enableServiceAtScope(next, serviceId, scopeLocationId)
      }
      return next
    })
  }

  const clearAll = (scopeLocationId: string | null) => {
    if (useMultiLocation && !scopeLocationId) return
    setSaveUi('idle')
    const otherLocationIds = activeLocations.map(l => l.id)
    const locationScopedServices = filterServicesForLocation(allServices, scopeLocationId)
    const activeIds = locationScopedServices.filter(s => s.is_active).map(s => s.id)
    setServiceLinks(prev => {
      let next = prev
      for (const serviceId of activeIds) {
        if (isLinkEnabledAtScope(next, serviceId, scopeLocationId)) {
          next = disableServiceAtScope(next, serviceId, scopeLocationId, otherLocationIds)
        }
      }
      return next
    })
  }

  const selectedProf = professionals.find(p => p.id === selectedProfId)
  const singleScopeLocationId = useMultiLocation ? null : null
  const singleLocationScopedServices = useMemo(
    () => filterServicesForLocation(allServices, singleScopeLocationId),
    [allServices, singleScopeLocationId]
  )
  const enabledCount = useMultiLocation
    ? countEnabledAcrossLocations(
        serviceLinks,
        allServices,
        activeLocations.map(l => l.id)
      )
    : countEnabledServicesAtScope(
        serviceLinks,
        singleScopeLocationId,
        singleLocationScopedServices.filter(s => s.is_active).map(s => s.id)
      )
  const totalActive = useMultiLocation
    ? allServices.filter(s => s.is_active).length
    : singleLocationScopedServices.filter(s => s.is_active).length
  const totalServices = useMultiLocation
    ? allServices.length
    : singleLocationScopedServices.length

  const locationNameById = useMemo(() => {
    const map = new Map<string, string>()
    for (const loc of locations) map.set(loc.id, loc.name)
    return map
  }, [locations])

  if (!selectedProf) {
    return (
      <div className="flex items-center justify-center bg-surface-container-lowest rounded-3xl shadow-ambient p-16">
        <div className="text-center">
          <div className="w-16 h-16 rounded-2xl bg-primary-fixed/20 flex items-center justify-center mx-auto mb-4" />
          <h3 className="text-lg font-bold text-on-surface mb-1 tracking-tight">
            Nenhum profissional selecionado
          </h3>
          <p className="text-sm text-on-surface-variant max-w-xs leading-relaxed">
            Selecione um profissional no menu lateral para gerenciar seus serviços.
          </p>
        </div>
      </div>
    )
  }

  const serviceFilterOptions: { id: ServiceFilter; label: string }[] = [
    { id: 'all', label: 'Todos' },
    { id: 'enabled', label: 'Habilitados' },
    { id: 'available', label: 'Disponíveis' },
  ]

  const locationBlocks = useMultiLocation
    ? activeLocations.map(loc => ({
        key: loc.id,
        label: loc.name,
        scopeLocationId: loc.id,
      }))
    : [
        {
          key: 'single',
          label: activeLocations[0]?.name ?? 'Serviços',
          scopeLocationId: null as string | null,
        },
      ]

  const sharedBlockProps = {
    allServices,
    serviceLinks,
    serviceSearch,
    serviceFilter,
    loading,
    isManageVariant,
    locationNameById,
    onToggle: toggle,
    onSelectAll: selectAll,
    onClearAll: clearAll,
  }

  return (
    <div
      className={[
        'flex w-full min-w-0 flex-col gap-5',
        isManageVariant ? '' : 'lg:flex-row lg:items-start lg:gap-5',
      ].join(' ')}
    >
      {!isManageVariant ? (
        <aside className="flex w-full shrink-0 flex-col gap-4 lg:w-72 xl:w-80">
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

            <div className="grid grid-cols-2 gap-3">
              <div className="bg-primary/8 rounded-2xl p-3.5 text-center border border-primary/15">
                <p className="text-2xl font-black text-primary tabular-nums">{enabledCount}</p>
                <p className="text-[10px] font-bold text-primary/70 uppercase tracking-widest mt-0.5">
                  {useMultiLocation ? 'Vínculos' : 'Habilitados'}
                </p>
              </div>
              <div className="bg-surface-container-low rounded-2xl p-3.5 text-center">
                <p className="text-2xl font-black text-on-surface tabular-nums">{totalActive}</p>
                <p className="text-[10px] font-bold text-on-surface-variant uppercase tracking-widest mt-0.5">
                  {useMultiLocation ? 'No catálogo' : 'Disponíveis'}
                </p>
              </div>
            </div>
          </section>

          <section className="bg-surface-container-lowest rounded-3xl shadow-ambient px-6 py-5">
            <p className="text-xs text-on-surface-variant leading-relaxed mb-2">
              {enabledCount === 0
                ? 'Nenhum serviço habilitado para este profissional.'
                : useMultiLocation
                  ? `${enabledCount} vínculo${enabledCount !== 1 ? 's' : ''} em ${activeLocations.length} unidade${activeLocations.length !== 1 ? 's' : ''}.`
                  : `${enabledCount} de ${totalActive} serviço${totalActive !== 1 ? 's' : ''} habilitado${enabledCount !== 1 ? 's' : ''}.`}
            </p>
            <p className="text-[11px] text-on-surface-variant/90 leading-snug mb-3">
              Alterações são gravadas automaticamente após um breve intervalo.
            </p>
            {(saveUi === 'saving' || saveUi === 'saved') && (
              <div
                className={[
                  'flex items-center gap-2 rounded-xl px-3 py-2.5 text-xs font-semibold transition-colors',
                  saveUi === 'saving'
                    ? 'bg-surface-container-high/80 text-on-surface-variant'
                    : 'bg-primary/10 text-primary',
                ].join(' ')}
                aria-live="polite"
              >
                {saveUi === 'saving' ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-primary shrink-0" aria-hidden />
                    <span>Salvando…</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden />
                    <span>Salvo</span>
                  </>
                )}
              </div>
            )}
          </section>

          {!useMultiLocation && totalActive > 0 ? (
            <section className="bg-surface-container-lowest rounded-3xl shadow-ambient px-6 py-4">
              <p className="text-[10px] font-extrabold text-outline uppercase tracking-widest mb-3">
                Ações rápidas
              </p>
              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => selectAll(null)}
                  disabled={loading || enabledCount === totalActive}
                  className="text-sm font-semibold text-primary hover:bg-primary/8 disabled:opacity-40 disabled:cursor-not-allowed px-3 py-2 rounded-xl transition-colors text-left cursor-pointer"
                >
                  Habilitar todos
                </button>
                <button
                  type="button"
                  onClick={() => clearAll(null)}
                  disabled={loading || enabledCount === 0}
                  className="text-sm font-semibold text-on-surface-variant hover:bg-surface-container disabled:opacity-40 disabled:cursor-not-allowed px-3 py-2 rounded-xl transition-colors text-left cursor-pointer"
                >
                  Remover todos
                </button>
              </div>
            </section>
          ) : null}
        </aside>
      ) : null}

      <div className="min-w-0 flex-1">
        <div className="relative space-y-5">
          {loading && (
            <div className="absolute inset-0 z-10 flex items-center justify-center rounded-2xl bg-surface/70 backdrop-blur-sm">
              <div className="flex items-center gap-2 rounded-xl border border-outline-variant/30 bg-surface-container-lowest px-4 py-2.5">
                <Loader2 className="w-4 h-4 animate-spin text-primary" />
                <span className="text-sm font-medium text-on-surface-variant">Carregando...</span>
              </div>
            </div>
          )}

          {!isManageVariant ? (
            <div className="mb-1 flex min-w-0 flex-col gap-3">
              <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-on-surface tracking-tight">
                    {useMultiLocation ? 'Serviços por clínica' : 'Serviços disponíveis'}
                  </h3>
                  <p className="mt-0.5 text-xs text-on-surface-variant">
                    {useMultiLocation
                      ? `${activeLocations.length} unidade${activeLocations.length !== 1 ? 's' : ''} · configure os serviços de cada clínica abaixo`
                      : totalServices === 0
                        ? 'Nenhum serviço cadastrado'
                        : `${totalActive} ativo${totalActive !== 1 ? 's' : ''} de ${totalServices} serviço${totalServices !== 1 ? 's' : ''} · salvamento automático`}
                  </p>
                </div>
                {enabledCount > 0 && (
                  <span className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-full bg-primary/10 px-3 py-1 text-xs font-bold text-primary">
                    <CheckCircle2 className="w-3 h-3" />
                    {enabledCount} habilitado{enabledCount !== 1 ? 's' : ''}
                  </span>
                )}
              </div>

              {totalServices > 0 ? (
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                  <label className="relative min-w-0 flex-1">
                    <Search
                      className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-outline"
                      aria-hidden
                    />
                    <input
                      type="search"
                      value={serviceSearch}
                      onChange={e => setServiceSearch(e.target.value)}
                      placeholder="Buscar serviço…"
                      className="w-full rounded-xl border border-outline-variant/35 bg-surface-container-high py-2.5 pl-9 pr-3 text-sm text-on-surface placeholder:text-outline focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25"
                    />
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {serviceFilterOptions.map(option => (
                      <button
                        key={option.id}
                        type="button"
                        onClick={() => setServiceFilter(option.id)}
                        className={[
                          'cursor-pointer rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors',
                          serviceFilter === option.id
                            ? 'border-primary bg-primary/10 text-primary'
                            : 'border-outline-variant/35 bg-surface-container text-on-surface-variant hover:border-primary/30',
                        ].join(' ')}
                      >
                        {option.label}
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          ) : (
            <div className="rounded-xl border border-outline-variant/30 bg-surface-container-lowest p-3 sm:p-4">
              <div className="mb-3 flex min-w-0 flex-col gap-2.5 border-b border-outline-variant/20 pb-3">
                {totalServices > 0 ? (
                  <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center">
                    <label className="relative min-w-0 flex-1">
                      <Search
                        className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-outline"
                        aria-hidden
                      />
                      <input
                        type="search"
                        value={serviceSearch}
                        onChange={e => setServiceSearch(e.target.value)}
                        placeholder="Buscar serviço…"
                        className="w-full rounded-lg border border-outline-variant/35 bg-surface-container-high py-2 pl-8 pr-3 text-sm text-on-surface placeholder:text-outline focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25"
                      />
                    </label>
                  </div>
                ) : null}
                <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
                  <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                    {totalServices > 0 ? (
                      serviceFilterOptions.map(option => (
                        <button
                          key={option.id}
                          type="button"
                          onClick={() => setServiceFilter(option.id)}
                          className={[
                            'cursor-pointer rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors',
                            serviceFilter === option.id
                              ? 'border-primary bg-primary/10 text-primary'
                              : 'border-outline-variant/35 bg-surface-container text-on-surface-variant hover:border-primary/30',
                          ].join(' ')}
                        >
                          {option.label}
                        </button>
                      ))
                    ) : (
                      <p className="text-xs font-semibold text-on-surface">Serviços por clínica</p>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-on-surface-variant">
                    <span className="font-semibold text-on-surface">
                      {enabledCount} habilitado{enabledCount !== 1 ? 's' : ''}
                    </span>
                    {(saveUi === 'saving' || saveUi === 'saved') && (
                      <span
                        className={[
                          'inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-semibold',
                          saveUi === 'saving'
                            ? 'bg-surface-container-high text-on-surface-variant'
                            : 'bg-primary/10 text-primary',
                        ].join(' ')}
                        aria-live="polite"
                      >
                        {saveUi === 'saving' ? (
                          <>
                            <Loader2 className="h-3 w-3 animate-spin" />
                            Salvando
                          </>
                        ) : (
                          <>
                            <CheckCircle2 className="h-3 w-3" />
                            Salvo
                          </>
                        )}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {locationBlocks.map((block, index) => (
            <MyServicesLocationBlock
              key={block.key}
              locationLabel={block.label}
              scopeLocationId={block.scopeLocationId}
              showCatalogEmpty={index === 0}
              {...sharedBlockProps}
            />
          ))}
        </div>
      </div>
    </div>
  )
}
