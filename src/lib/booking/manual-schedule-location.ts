type LocationRef = { id: string; is_main?: boolean }

type ProfessionalRef = { id: string }

/**
 * Unidade inicial do agendamento manual.
 * Prefere a principal se o profissional atende lá; senão a primeira unidade do mapa.
 * Não deve ser reaplicada após o usuário trocar a unidade no select.
 */
export function resolveManualBookingLocationId(params: {
  locations: LocationRef[]
  locationProfessionals: Record<string, string[]>
  professionalId?: string | null
}): string {
  const fallback =
    params.locations.find((location) => location.is_main)?.id ?? params.locations[0]?.id ?? ''
  const professionalId = params.professionalId?.trim() ?? ''
  if (!professionalId || Object.keys(params.locationProfessionals).length === 0) {
    return fallback
  }
  if (fallback && params.locationProfessionals[fallback]?.includes(professionalId)) {
    return fallback
  }
  return (
    Object.entries(params.locationProfessionals).find(([, ids]) => ids.includes(professionalId))?.[0] ??
    fallback
  )
}

/**
 * Profissionais do select na unidade escolhida.
 * Mantém o profissional já selecionado / preferido mesmo sem agenda recorrente na unidade
 * (atendimento avulso / outra unidade no dia).
 */
export function professionalsForManualBookingLocation<T extends ProfessionalRef>(params: {
  professionals: T[]
  locationProfessionals: Record<string, string[]>
  selectedLocationId: string
  keepProfessionalIds?: Array<string | null | undefined>
}): T[] {
  const { professionals, locationProfessionals, selectedLocationId, keepProfessionalIds } = params
  if (!selectedLocationId || Object.keys(locationProfessionals).length === 0) return professionals

  const ids = locationProfessionals[selectedLocationId]
  if (!ids || ids.length === 0) return professionals

  const keep = new Set(
    (keepProfessionalIds ?? [])
      .map((id) => id?.trim() ?? '')
      .filter((id): id is string => id.length > 0),
  )
  const filtered = professionals.filter((professional) => ids.includes(professional.id) || keep.has(professional.id))
  if (filtered.length === 0 && keep.size > 0) return professionals
  return filtered
}
