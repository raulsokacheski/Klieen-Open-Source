/** Campos mínimos para marcar a unidade como configurada na revisão inicial. */
export type LocationSetupRow = {
  name?: string | null
  phone?: string | null
  address_street?: string | null
  address_number?: string | null
  address_city?: string | null
  address_state?: string | null
  latitude?: number | null
  longitude?: number | null
  google_maps_url?: string | null
  setup_completed_at?: string | null
}

export function hasMinimumLocationSetupData(row: LocationSetupRow): boolean {
  const name = String(row.name ?? '').trim()
  const phone = String(row.phone ?? '').replace(/\D/g, '')
  const street = String(row.address_street ?? '').trim()
  const number = String(row.address_number ?? '').trim()
  const city = String(row.address_city ?? '').trim()
  const state = String(row.address_state ?? '').trim()
  const maps = String(row.google_maps_url ?? '').trim()
  const hasCoords =
    row.latitude != null &&
    row.longitude != null &&
    Number.isFinite(row.latitude) &&
    Number.isFinite(row.longitude)

  return Boolean(
    name && phone && street && number && city && state && (maps || hasCoords),
  )
}

/** Concluída quando há timestamp de revisão ou dados mínimos já preenchidos (ex.: cadastro). */
export function isLocationSetupComplete(row: LocationSetupRow | null | undefined): boolean {
  if (!row) return false
  if (row.setup_completed_at) return true
  return hasMinimumLocationSetupData(row)
}
