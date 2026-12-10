import {
  isProfessionalLinkedToServiceAtLocation,
  isServiceAvailableAtLocation,
  type CatalogServiceWithLocation,
  type ProfessionalServiceLinkRow,
} from '@/lib/booking/effective-services'
import type { PublicSchedulePrefill } from '@/lib/booking/public-schedule-url'

export type ValidatedSchedulePrefill = {
  professionalId?: string
  locationId?: string
  serviceId?: string
  preferredDate?: string
  lockPreferredDate?: boolean
  /** `false` quando o link traz `preco=0`. Ausente = mostrar se houver preço. */
  showServicePrice?: boolean
}

function isCompatible(args: {
  professionalId?: string
  locationId?: string
  serviceId?: string
  locationProfessionals: Record<string, string[]>
  links: ProfessionalServiceLinkRow[]
  servicesById: Map<string, CatalogServiceWithLocation>
  campaignServiceIds: Set<string>
}): boolean {
  const {
    professionalId,
    locationId,
    serviceId,
    locationProfessionals,
    links,
    servicesById,
    campaignServiceIds,
  } = args

  if (professionalId && locationId) {
    const atLoc = locationProfessionals[locationId] ?? []
    if (!atLoc.includes(professionalId)) return false
  }

  if (serviceId && locationId) {
    const svc = servicesById.get(serviceId)
    if (svc && !isServiceAvailableAtLocation(svc, locationId)) return false
  }

  if (professionalId && serviceId) {
    if (campaignServiceIds.has(serviceId)) return true
    if (
      locationId &&
      (locationProfessionals[locationId] ?? []).includes(professionalId)
    ) {
      const svc = servicesById.get(serviceId)
      if (svc && isServiceAvailableAtLocation(svc, locationId)) {
        // Link de campanha com prof + unidade + serviço — respeita a escolha do painel
        // (ex.: serviço promocional por unidade sem vínculo em professional_services).
        return true
      }
    }
    if (
      !isProfessionalLinkedToServiceAtLocation(
        professionalId,
        serviceId,
        locationId ?? null,
        links,
      )
    ) {
      return false
    }
  }

  return true
}

/**
 * Valida IDs de pré-seleção e resolve conflitos preservando o que importa no link de campanha:
 * profissional (maior prioridade) → unidade → serviço (menor — descartado primeiro).
 */
export function validatePublicSchedulePrefill(input: {
  raw: PublicSchedulePrefill
  professionalIds: Set<string>
  locationIds: Set<string>
  serviceIds: Set<string>
  campaignServiceIds?: Set<string>
  locationProfessionals: Record<string, string[]>
  links: ProfessionalServiceLinkRow[]
  services: CatalogServiceWithLocation[]
}): ValidatedSchedulePrefill {
  const campaignServiceIds = input.campaignServiceIds ?? new Set<string>()
  let professionalId = input.raw.professionalId?.trim()
  let locationId = input.raw.locationId?.trim()
  let serviceId = input.raw.serviceId?.trim()

  if (professionalId && !input.professionalIds.has(professionalId)) professionalId = undefined
  if (locationId && !input.locationIds.has(locationId)) locationId = undefined
  if (serviceId && !input.serviceIds.has(serviceId)) serviceId = undefined

  const servicesById = new Map(input.services.map((s) => [s.id, s]))

  for (let i = 0; i < 4; i++) {
    if (
      isCompatible({
        professionalId,
        locationId,
        serviceId,
        locationProfessionals: input.locationProfessionals,
        links: input.links,
        servicesById,
        campaignServiceIds,
      })
    ) {
      break
    }
    if (serviceId) {
      serviceId = undefined
      continue
    }
    if (locationId) {
      locationId = undefined
      continue
    }
    if (professionalId) {
      professionalId = undefined
    }
  }

  const out: ValidatedSchedulePrefill = {}
  if (professionalId) out.professionalId = professionalId
  if (locationId) out.locationId = locationId
  if (serviceId) out.serviceId = serviceId
  if (input.raw.preferredDate) {
    out.preferredDate = input.raw.preferredDate
    if (input.raw.lockPreferredDate) out.lockPreferredDate = true
  }
  if (input.raw.showServicePrice === false) out.showServicePrice = false
  return out
}
