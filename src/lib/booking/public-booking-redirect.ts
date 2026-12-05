export type PublicBookingRedirectLocationFields = {
  public_booking_redirect_enabled?: boolean | null
  public_booking_redirect_url?: string | null
}

export type PublicBookingRedirectLocation = PublicBookingRedirectLocationFields & {
  id: string
  name: string
  is_main?: boolean
}

function isDevLocalhostHost(hostname: string): boolean {
  const h = hostname.toLowerCase()
  return h === 'localhost' || h === '127.0.0.1' || h.endsWith('.localhost')
}

/** Normaliza URL de redirecionamento publico. Exige https (http://localhost permitido em dev). */
export function normalizePublicBookingRedirectUrl(
  raw: string | null | undefined,
  options?: { allowLocalHttp?: boolean },
): string | null {
  const trimmed = (raw ?? '').trim()
  if (!trimmed) return null

  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`

  try {
    const u = new URL(withScheme)
    if (!u.hostname.includes('.')) {
      if (!isDevLocalhostHost(u.hostname)) return null
    }

    const allowLocalHttp = options?.allowLocalHttp ?? process.env.NODE_ENV !== 'production'
    if (u.protocol === 'http:' && !allowLocalHttp) return null
    if (u.protocol === 'http:' && allowLocalHttp && !isDevLocalhostHost(u.hostname)) return null
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null

    return u.toString().replace(/\/$/, '')
  } catch {
    return null
  }
}

export function resolvePublicBookingRedirectUrl(
  loc: PublicBookingRedirectLocationFields,
): string | null {
  if (!loc.public_booking_redirect_enabled) return null
  return normalizePublicBookingRedirectUrl(loc.public_booking_redirect_url)
}

export function isPublicBookingRedirectLocation(
  loc: PublicBookingRedirectLocationFields,
): boolean {
  return resolvePublicBookingRedirectUrl(loc) != null
}

/** Unidades com pelo menos um profissional com horário na unidade. Mapa vazio = nenhuma. */
export function locationsWithSchedulingAvailability<T extends { id: string }>(
  locations: T[],
  locationProfessionals: Record<string, string[]>,
): T[] {
  if (locations.length === 0) return []
  return locations.filter((loc) => (locationProfessionals[loc.id]?.length ?? 0) > 0)
}

export function splitLocationsForPublicBooking<T extends PublicBookingRedirectLocation>(
  locations: T[],
  locationProfessionals: Record<string, string[]>,
): { internal: T[]; redirect: T[] } {
  const redirectIds = new Set<string>()
  const redirect: T[] = []

  for (const loc of locations) {
    if (!isPublicBookingRedirectLocation(loc)) continue
    redirectIds.add(loc.id)
    redirect.push(loc)
  }

  const internal = locationsWithSchedulingAvailability(
    locations.filter((loc) => !redirectIds.has(loc.id)),
    locationProfessionals,
  )

  return { internal, redirect }
}

/** Auto-skip do passo Unidade: so quando ha exatamente 1 unidade interna e nenhuma redirect. */
export function shouldAutoSkipLocationStep<T extends PublicBookingRedirectLocation>(
  locations: T[],
  locationProfessionals: Record<string, string[]>,
): boolean {
  const { internal, redirect } = splitLocationsForPublicBooking(locations, locationProfessionals)
  return internal.length === 1 && redirect.length === 0
}

export function hasPickablePublicBookingLocation<T extends PublicBookingRedirectLocation>(
  locations: T[],
  locationProfessionals: Record<string, string[]>,
): boolean {
  const { internal, redirect } = splitLocationsForPublicBooking(locations, locationProfessionals)
  return internal.length > 0 || redirect.length > 0
}

/**
 * Formulário público só abre com profissional com horário (recorrente ou temporário)
 * ou com unidade só-redirect. Conta nova sem agenda não entra no fluxo.
 */
export function canShowPublicBookingForm<T extends PublicBookingRedirectLocation>(input: {
  bookableProfessionalCount: number
  locations: T[]
  locationProfessionals: Record<string, string[]>
}): boolean {
  if (input.bookableProfessionalCount > 0) return true
  const { redirect } = splitLocationsForPublicBooking(input.locations, input.locationProfessionals)
  return redirect.length > 0
}
