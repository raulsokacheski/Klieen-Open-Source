import type { ProfessionalServiceLink } from '@/lib/actions/professionals'
import { isServiceAvailableAtLocation } from '@/lib/booking/service-location-scope'

export interface ServiceItem {
  id: string
  name: string
  duration_min: number
  price_cents: number | null
  is_active: boolean
  location_id?: string | null
  location_ids?: string[]
  is_campaign_only?: boolean
}

export function isLinkEnabledAtScope(
  links: ProfessionalServiceLink[],
  serviceId: string,
  scopeLocationId: string | null
): boolean {
  const profLinks = links.filter(l => l.serviceId === serviceId)
  if (profLinks.length === 0) return false
  if (scopeLocationId === null) {
    return profLinks.some(l => l.locationId === null)
  }
  return profLinks.some(
    l => l.locationId === null || l.locationId === scopeLocationId
  )
}

/** Desabilita serviço no escopo atual; vínculo global vira links nas demais unidades. */
export function disableServiceAtScope(
  links: ProfessionalServiceLink[],
  serviceId: string,
  scopeLocationId: string | null,
  otherLocationIds: string[]
): ProfessionalServiceLink[] {
  if (scopeLocationId === null) {
    return links.filter(l => l.serviceId !== serviceId)
  }
  const hasScoped = links.some(
    l => l.serviceId === serviceId && l.locationId === scopeLocationId
  )
  const hasGlobal = links.some(
    l => l.serviceId === serviceId && l.locationId === null
  )
  if (hasScoped) {
    return links.filter(
      l => !(l.serviceId === serviceId && l.locationId === scopeLocationId)
    )
  }
  if (hasGlobal) {
    const without = links.filter(l => l.serviceId !== serviceId)
    const migrated = otherLocationIds
      .filter(id => id !== scopeLocationId)
      .map(locationId => ({ serviceId, locationId }))
    return [...without, ...migrated]
  }
  return links
}

export function enableServiceAtScope(
  links: ProfessionalServiceLink[],
  serviceId: string,
  scopeLocationId: string | null
): ProfessionalServiceLink[] {
  if (isLinkEnabledAtScope(links, serviceId, scopeLocationId)) return links
  if (scopeLocationId === null) {
    const without = links.filter(l => l.serviceId !== serviceId)
    return [...without, { serviceId, locationId: null }]
  }
  return [...links, { serviceId, locationId: scopeLocationId }]
}

export function countEnabledServicesAtScope(
  links: ProfessionalServiceLink[],
  scopeLocationId: string | null,
  candidateServiceIds: string[]
): number {
  return candidateServiceIds.filter(id =>
    isLinkEnabledAtScope(links, id, scopeLocationId)
  ).length
}

export function filterServicesForLocation(
  services: ServiceItem[],
  locationId: string | null
): ServiceItem[] {
  if (!locationId) return services
  return services.filter(s => isServiceAvailableAtLocation(s, locationId))
}

export function countEnabledAcrossLocations(
  links: ProfessionalServiceLink[],
  services: ServiceItem[],
  locationIds: string[]
): number {
  return locationIds.reduce((sum, locationId) => {
    const scoped = filterServicesForLocation(services, locationId)
    const activeIds = scoped.filter(s => s.is_active).map(s => s.id)
    return sum + countEnabledServicesAtScope(links, locationId, activeIds)
  }, 0)
}
