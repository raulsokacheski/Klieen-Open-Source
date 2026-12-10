import type { PublicSchedulePrefill } from '@/lib/booking/public-schedule-url'

export type ScheduleSlugMaps = {
  idToSlug: Record<string, string>
  slugToId: Record<string, string>
}

export type ScheduleSlugRegistry = {
  professionals: ScheduleSlugMaps
  locations: ScheduleSlugMaps
  services: ScheduleSlugMaps
}

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

/** Token legível para query params (nome → kebab-case). */
export function slugifyScheduleToken(name: string): string {
  const slug = name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .substring(0, 48)

  return slug || 'item'
}

function buildEntitySlugMaps(items: { id: string; name: string }[]): ScheduleSlugMaps {
  const idToSlug: Record<string, string> = {}
  const slugToId: Record<string, string> = {}
  const baseCounts = new Map<string, number>()

  for (const item of items) {
    const base = slugifyScheduleToken(item.name)
    const used = baseCounts.get(base) ?? 0
    baseCounts.set(base, used + 1)
    const slug = used === 0 ? base : `${base}-${used + 1}`

    idToSlug[item.id] = slug
    slugToId[slug] = item.id
  }

  return { idToSlug, slugToId }
}

export function buildScheduleSlugRegistry(input: {
  professionals?: { id: string; name: string }[]
  locations?: { id: string; name: string }[]
  services?: { id: string; name: string }[]
}): ScheduleSlugRegistry {
  return {
    professionals: buildEntitySlugMaps(input.professionals ?? []),
    locations: buildEntitySlugMaps(input.locations ?? []),
    services: buildEntitySlugMaps(input.services ?? []),
  }
}

export function isScheduleUuidToken(token: string): boolean {
  return UUID_RE.test(token.trim())
}

export function resolveScheduleToken(
  token: string | null | undefined,
  slugToId: Record<string, string>,
): string | undefined {
  if (!token?.trim()) return undefined
  const normalized = token.trim()
  if (isScheduleUuidToken(normalized)) return normalized
  return slugToId[normalized] ?? slugToId[normalized.toLowerCase()]
}

export function encodeSchedulePrefillToken(
  id: string | null | undefined,
  idToSlug: Record<string, string>,
): string | undefined {
  if (!id?.trim()) return undefined
  return idToSlug[id] ?? id
}

/** Converte slugs legíveis (ou UUIDs) da URL em IDs internos. */
export function resolvePublicSchedulePrefillTokens(
  raw: PublicSchedulePrefill,
  registry: ScheduleSlugRegistry,
): PublicSchedulePrefill {
  return {
    professionalId: raw.professionalId
      ? resolveScheduleToken(raw.professionalId, registry.professionals.slugToId) ?? null
      : null,
    locationId: raw.locationId
      ? resolveScheduleToken(raw.locationId, registry.locations.slugToId) ?? null
      : null,
    serviceId: raw.serviceId
      ? resolveScheduleToken(raw.serviceId, registry.services.slugToId) ?? null
      : null,
    preferredDate: raw.preferredDate ?? null,
    lockPreferredDate: raw.lockPreferredDate ?? null,
    showServicePrice: raw.showServicePrice ?? null,
  }
}
