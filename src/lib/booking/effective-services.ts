/**
 * Filtra catálogo de serviços para agendamento público / painel,
 * respeitando vínculos em `professional_services` (com location_id opcional)
 * e serviços ativos no negócio.
 */

import {
  isServiceAvailableAtLocation,
  type ServiceLocationScope,
} from '@/lib/booking/service-location-scope'

export type ProfessionalServiceLinkRow = {
  professional_id: string
  service_id: string
  location_id: string | null
}

export type CatalogServiceWithLocation = ServiceLocationScope & {
  id: string
}

export { isServiceAvailableAtLocation }

/** Profissional P oferece serviço S na unidade L (link global ou específico). */
export function isProfessionalLinkedToServiceAtLocation(
  professionalId: string,
  serviceId: string,
  locationId: string | null,
  links: ProfessionalServiceLinkRow[]
): boolean {
  const profLinks = links.filter(
    l => l.professional_id === professionalId && l.service_id === serviceId
  )
  if (profLinks.length === 0) return false
  if (!locationId) {
    return profLinks.some(l => l.location_id === null)
  }
  return profLinks.some(l => l.location_id === null || l.location_id === locationId)
}

/** Catálogo base: serviços vinculados a algum profissional, filtrados por unidade do catálogo. */
export function computeBaseServicesForBookingWithLinks<T extends CatalogServiceWithLocation>(
  services: T[],
  links: ProfessionalServiceLinkRow[],
  locationId: string | null
): T[] {
  const allAssignedIds = new Set(links.map(l => l.service_id))
  if (allAssignedIds.size === 0) return []
  return services.filter(
    s => allAssignedIds.has(s.id) && isServiceAvailableAtLocation(s, locationId)
  )
}

/** Serviços efetivos para profissional P na unidade L. */
export function computeEffectiveServicesAtLocation<T extends CatalogServiceWithLocation>(
  selectedProfessional: { id: string } | null,
  locationId: string | null,
  baseServices: T[],
  links: ProfessionalServiceLinkRow[]
): T[] {
  if (!selectedProfessional) return baseServices
  return baseServices.filter(s =>
    isProfessionalLinkedToServiceAtLocation(
      selectedProfessional.id,
      s.id,
      locationId,
      links
    )
  )
}

/** Converte mapa legado ou links explícitos para array unificado. */
export function normalizeProfessionalServiceLinks(
  links: ProfessionalServiceLinkRow[] | undefined,
  legacyMap: Record<string, string[]> = {}
): ProfessionalServiceLinkRow[] {
  if (links && links.length > 0) return links
  const out: ProfessionalServiceLinkRow[] = []
  for (const [professional_id, serviceIds] of Object.entries(legacyMap)) {
    for (const service_id of serviceIds) {
      out.push({ professional_id, service_id, location_id: null })
    }
  }
  return out
}

/** @deprecated Use computeBaseServicesForBookingWithLinks */
export function computeBaseServicesForBooking<T extends { id: string }>(
  services: T[],
  professionalServices: Record<string, string[]>
): T[] {
  const allAssignedIds = new Set(Object.values(professionalServices).flat())
  if (allAssignedIds.size === 0) return []
  return services.filter(s => allAssignedIds.has(s.id))
}

/** @deprecated Use computeEffectiveServicesAtLocation */
export function computeEffectiveServicesForProfessional<T extends { id: string }>(
  selectedProfessional: { id: string } | null,
  baseServices: T[],
  professionalServices: Record<string, string[]>
): T[] {
  if (!selectedProfessional) return baseServices
  const profIds = professionalServices[selectedProfessional.id] ?? []
  return baseServices.filter(s => profIds.includes(s.id))
}
