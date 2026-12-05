/** Escopo de unidades para serviços do catálogo (junction + legado location_id). */

export type ServiceLocationScope = {
  location_id?: string | null
  location_ids?: string[] | null
}

/** IDs de unidade onde o serviço está disponível. Vazio = todas. */
export function getServiceLocationIds(service: ServiceLocationScope): string[] {
  const fromJunction = service.location_ids?.filter(Boolean) ?? []
  if (fromJunction.length > 0) return [...new Set(fromJunction)]
  if (service.location_id) return [service.location_id]
  return []
}

/** Serviço disponível na unidade L (ou em qualquer unidade se L for null / escopo global). */
export function isServiceAvailableAtLocation(
  service: ServiceLocationScope,
  locationId: string | null
): boolean {
  if (!locationId) return true
  const ids = getServiceLocationIds(service)
  return ids.length === 0 || ids.includes(locationId)
}

export type ServiceLocationRow = {
  service_id: string
  location_id: string
}

/** Agrupa linhas da junction por service_id. */
export function buildServiceLocationIdsMap(
  rows: ServiceLocationRow[],
  legacyServices: { id: string; location_id?: string | null }[] = []
): Map<string, string[]> {
  const map = new Map<string, string[]>()
  for (const row of rows) {
    const list = map.get(row.service_id) ?? []
    if (!list.includes(row.location_id)) list.push(row.location_id)
    map.set(row.service_id, list)
  }
  for (const svc of legacyServices) {
    if (!map.has(svc.id) && svc.location_id) {
      map.set(svc.id, [svc.location_id])
    }
  }
  return map
}

export function attachLocationIdsToServices<T extends { id: string; location_id?: string | null }>(
  services: T[],
  map: Map<string, string[]>
): (T & { location_ids: string[] })[] {
  return services.map(s => ({
    ...s,
    location_ids: map.get(s.id) ?? (s.location_id ? [s.location_id] : []),
  }))
}

/** Rótulo compacto para badges — nomes das unidades ficam só no title (tooltip). */
export function formatServiceLocationBadge(
  locationIds: string[],
  locationNameById: Map<string, string>
): { label: string; title: string } | null {
  if (locationIds.length === 0) return null

  const names = locationIds
    .map(id => locationNameById.get(id))
    .filter((n): n is string => Boolean(n))

  const title =
    names.length > 0
      ? `Disponível em: ${names.join(', ')}`
      : `Vinculado a ${locationIds.length} unidade${locationIds.length !== 1 ? 's' : ''}`

  if (locationIds.length === 1) {
    return {
      label: 'Por unidade',
      title: names[0] ? `Unidade: ${names[0]}` : title,
    }
  }

  return {
    label: `${locationIds.length} unidades`,
    title,
  }
}
