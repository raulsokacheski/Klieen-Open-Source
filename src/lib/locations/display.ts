import type { Location } from '@/lib/actions/locations'

type LocationAddressFields = Pick<
  Location,
  | 'address_street'
  | 'address_number'
  | 'address_district'
  | 'address_city'
  | 'address_state'
>

export function locationCityStateLabel(city: string | null, state: string | null): string {
  const c = city?.trim()
  const s = state?.trim()
  if (c && s) return `${c} - ${s}`
  return c || s || ''
}

export function locationAddressLine(loc: LocationAddressFields): string {
  const street = loc.address_street?.trim()
  const number = loc.address_number?.trim()
  const line = street && number ? `${street}, ${number}` : street ?? number ?? ''
  const district = loc.address_district?.trim()
  const citySt =
    loc.address_city?.trim() && loc.address_state?.trim()
      ? `${loc.address_city.trim()}/${loc.address_state.trim()}`
      : loc.address_city?.trim() || loc.address_state?.trim() || ''
  return [line || null, district || null, citySt || null].filter(Boolean).join(' · ')
}

/** Subtítulo para distinguir unidades com o mesmo nome — cidade/estado ou endereço resumido. */
export function locationSecondaryLabel(loc: LocationAddressFields): string {
  const cityState = locationCityStateLabel(loc.address_city, loc.address_state)
  if (cityState) return cityState

  const street = loc.address_street?.trim()
  const number = loc.address_number?.trim()
  const line = street && number ? `${street}, ${number}` : street ?? number ?? ''
  if (line) return line

  return loc.address_district?.trim() ?? ''
}
