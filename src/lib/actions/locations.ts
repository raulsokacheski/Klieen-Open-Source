'use server'

import { revalidatePath } from 'next/cache'
import { createAdminClient } from '@/lib/db-client/admin'
import { createClient } from '@/lib/db-client/server'
import { parseGoogleMapsInput } from '@/lib/google-maps/parse-url'
import { getUserBusiness } from './business'
import { requireUpdatedRowId } from './require-updated-row'
import { geocodeAddress } from '@/lib/geocode'
import { normalizeBrazilPhoneDigits } from '@/lib/phone/normalize-brazil-phone'
import { normalizePublicBookingRedirectUrl } from '@/lib/booking/public-booking-redirect'
import { isLocationSetupComplete, hasMinimumLocationSetupData, type LocationSetupRow } from '@/lib/initial-setup/location-setup'
import {
  BUSINESS_ASSETS_BUCKET,
  removeMediaUrlsBestEffort,
  removeReplacedMediaBestEffort,
} from '@/lib/storage/media-cleanup'

type Supabase = Awaited<ReturnType<typeof createClient>>

type LocationBusiness = { id: string; user_id: string; slug?: string | null }

const LOCATION_NOT_FOUND = 'Unidade não encontrada.'

/**
 * Dono usa o cliente da sessão (RLS). Secretariado com módulo de unidades usa o
 * cliente admin, porque a policy de business_locations só libera o dono.
 * O business_id vem da sessão, nunca do formulário.
 */
async function resolveLocationWriter(): Promise<
  { error: string } | { business: LocationBusiness; supabase: Supabase }
> {
  const { assertOwnerOrSecretariadoModule } = await import('@/lib/secretariado/access')
  const access = await assertOwnerOrSecretariadoModule('b_locations')
  if ('error' in access) return { error: access.error }

  if (access.ctx.isOwner) {
    const business = await getUserBusiness()
    if (!business?.id || !business.user_id) return { error: 'Negócio não encontrado.' }
    return {
      business: { id: business.id, user_id: business.user_id, slug: business.slug ?? null },
      supabase: await createClient(),
    }
  }

  const supabase = createAdminClient()
  const { data } = await supabase
    .from('businesses')
    .select('id, user_id, slug')
    .eq('id', access.ctx.businessId)
    .maybeSingle()

  const row = data as { id: string; user_id: string; slug: string | null } | null
  if (!row?.id || !row.user_id) return { error: 'Negócio não encontrado.' }
  return { business: row, supabase }
}

/** Limites continental BR (margem para ilhas). */
function parseBrazilCoords(latIn: unknown, lngIn: unknown): { ok: true; lat: number; lng: number } | { ok: false } {
  if (typeof latIn !== 'string' || typeof lngIn !== 'string') return { ok: false }
  const lat = Number.parseFloat(latIn.trim())
  const lng = Number.parseFloat(lngIn.trim())
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return { ok: false }
  if (lat < -34 || lat > 6 || lng < -74 || lng > -28) return { ok: false }
  return { ok: true, lat, lng }
}

function digits(v: string | null | undefined) {
  return (v ?? '').replace(/\D/g, '')
}

/** Mantém apenas dígitos normalizados BR (55…); vazio vira null. */
function normalizeWhatsapp(v: string | null | undefined): string | null {
  const d = normalizeBrazilPhoneDigits(String(v ?? ''))
  return d || null
}

/** Aceita "@handle", "handle" ou URL; persiste só o handle (sem @). */
function normalizeInstagram(v: string | null | undefined): string | null {
  const raw = (v ?? '').trim()
  if (!raw) return null
  const m = raw.match(/^https?:\/\/(?:www\.)?instagram\.com\/([^/?#]+)/i)
  const handle = (m ? m[1] : raw).replace(/^@+/, '').trim()
  if (!handle || !/^[A-Za-z0-9._]{1,30}$/.test(handle)) return null
  return handle
}

/** Garante https://; remove apenas espaços. Retorna null para inválidos. */
function normalizeUrl(v: string | null | undefined): string | null {
  const raw = (v ?? '').trim()
  if (!raw) return null
  const withScheme = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`
  try {
    const u = new URL(withScheme)
    if (!u.hostname.includes('.')) return null
    return u.toString().replace(/\/$/, '')
  } catch {
    return null
  }
}

function isShortMapsHost(host: string): boolean {
  const h = host.toLowerCase()
  return h === 'maps.app.goo.gl' || h === 'goo.gl' || h === 'maps.goo.gl'
}

/** Accepts iframe HTML, embed URL, maps.app.goo.gl, goo.gl, google.com/maps. Returns null for anything else. */
function normalizeGoogleMapsUrl(v: string | null | undefined): string | null {
  const raw = (v ?? '').trim()
  if (!raw) return null

  const parsed = parseGoogleMapsInput(raw)
  if (parsed.kind === 'iframe' && parsed.embedSrc) return parsed.embedSrc
  if (parsed.kind === 'short-url' && parsed.shareUrl) return parsed.shareUrl
  if (
    (parsed.kind === 'long-url' || parsed.kind === 'long-url-no-coords') &&
    parsed.shareUrl
  ) {
    return parsed.shareUrl
  }
  if (parsed.kind === 'empty') return null

  try {
    const u = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`)
    const host = u.hostname.toLowerCase()
    const isGoogleMaps =
      host === 'maps.app.goo.gl' ||
      host === 'goo.gl' ||
      host.endsWith('google.com') ||
      host.endsWith('google.com.br')
    if (!isGoogleMaps) return null
    return u.toString()
  } catch {
    return null
  }
}

/**
 * Expands maps.app.goo.gl / goo.gl short links to a long Google Maps URL (redirect: manual).
 */
export async function resolveShortMapsUrl(
  input: string,
): Promise<{ longUrl: string } | { error: string }> {
  const writer = await resolveLocationWriter()
  if ('error' in writer) return { error: writer.error }

  const trimmed = input.trim()
  if (!trimmed) return { error: 'Cole um link do Google Maps.' }

  let start: string
  try {
    start = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`).toString()
  } catch {
    return { error: 'Link inválido.' }
  }

  try {
    const firstHost = new URL(start).hostname.toLowerCase()
    if (!isShortMapsHost(firstHost)) {
      const parsed = parseGoogleMapsInput(start)
      if (
        parsed.kind === 'long-url' ||
        parsed.kind === 'long-url-no-coords' ||
        parsed.kind === 'iframe'
      ) {
        return { longUrl: start }
      }
      return { error: 'Cole um link curto do Google Maps (maps.app.goo.gl) ou o link completo.' }
    }
  } catch {
    return { error: 'Link inválido.' }
  }

  let current = start
  const maxHops = 8

  for (let hop = 0; hop < maxHops; hop++) {
    const ctl = new AbortController()
    const timer = setTimeout(() => ctl.abort(), 5000)
    try {
      const res = await fetch(current, {
        method: 'GET',
        redirect: 'manual',
        signal: ctl.signal,
        cache: 'no-store',
        headers: {
          'User-Agent': 'klieen-agenda/1.0 (agenda.darkcomsoft.com.br)',
          Accept: 'text/html,application/xhtml+xml',
        },
      })

      if (res.status >= 300 && res.status < 400) {
        const loc = res.headers.get('location')
        if (!loc) return { error: 'Não foi possível expandir este link.' }
        current = new URL(loc, current).toString()
        try {
          const host = new URL(current).hostname.toLowerCase()
          if (!isShortMapsHost(host)) {
            const parsed = parseGoogleMapsInput(current)
            if (
              parsed.kind === 'long-url' ||
              parsed.kind === 'long-url-no-coords' ||
              parsed.kind === 'iframe'
            ) {
              return { longUrl: current }
            }
            if (
              host.endsWith('google.com') ||
              host.endsWith('google.com.br') ||
              host === 'maps.google.com' ||
              host === 'maps.google.com.br'
            ) {
              return { longUrl: current }
            }
          }
        } catch {
          return { error: 'Link expandido inválido.' }
        }
        continue
      }

      if (res.status === 200) {
        return {
          error:
            'Este link não redirecionou para o Google Maps. Abra no navegador, copie o link da barra de endereços e cole aqui.',
        }
      }

      return { error: 'Não foi possível expandir este link. Tente outro.' }
    } catch {
      return { error: 'Tempo esgotado ao expandir o link. Tente novamente.' }
    } finally {
      clearTimeout(timer)
    }
  }

  return { error: 'Muitos redirecionamentos neste link. Use o link longo do Google Maps.' }
}

/** Lê e normaliza apenas os campos LP-extras de um FormData. */
function extractLpFields(formData: FormData) {
  return {
    instagram: normalizeInstagram(formData.get('instagram') as string | null),
    facebook: normalizeUrl(formData.get('facebook') as string | null),
    website: normalizeUrl(formData.get('website') as string | null),
    whatsapp: normalizeWhatsapp(formData.get('whatsapp') as string | null),
    cover_url: ((formData.get('cover_url') as string | null)?.trim() || null),
    google_maps_url: normalizeGoogleMapsUrl(formData.get('google_maps_url') as string | null),
  }
}

function bookingNotificationsEnabledFromForm(formData: FormData): boolean {
  const raw = formData.get('booking_notifications_enabled')
  if (raw == null || raw === '') return true
  return raw === '1' || raw === 'true'
}

function extractPublicBookingRedirectFields(formData: FormData):
  | { error: string }
  | {
      public_booking_redirect_enabled: boolean
      /** undefined = manter valor existente no update quando campo vazio */
      public_booking_redirect_url: string | null | undefined
    } {
  const enabled = formData.get('public_booking_redirect_enabled') === 'true'
  const rawUrl = (formData.get('public_booking_redirect_url') as string | null)?.trim() ?? ''
  const normalizedUrl = rawUrl ? normalizePublicBookingRedirectUrl(rawUrl) : null

  if (enabled && !normalizedUrl) {
    return { error: 'Informe um link de agendamento válido (https://…).' }
  }

  if (rawUrl && !normalizedUrl) {
    return { error: 'Informe um link de agendamento válido (https://…).' }
  }

  return {
    public_booking_redirect_enabled: enabled,
    public_booking_redirect_url: rawUrl ? normalizedUrl : undefined,
  }
}

type AddressParts = {
  street: string | null
  number: string | null
  complement: string | null
  district: string | null
  zip: string | null
  city: string | null
  state: string | null
}

async function resolveCoordinates(formData: FormData, addressParts: AddressParts): Promise<
  | { error: string }
  | {
      latitude: number | null
      longitude: number | null
      coordinates_manual: boolean
    }
> {
  const resetCoords = formData.get('reset_coords') === 'true'
  const coordsManualFlag = formData.get('coords_manual') === 'true'
  const manualLatRaw = formData.get('manual_lat') as string | null
  const manualLngRaw = formData.get('manual_lng') as string | null

  const geocodeInput = async () =>
    geocodeAddress({
      street: addressParts.street,
      number: addressParts.number,
      complement: addressParts.complement,
      district: addressParts.district,
      city: addressParts.city,
      state: addressParts.state,
      zip: addressParts.zip,
    })

  if (resetCoords) {
    const g = await geocodeInput()
    return {
      latitude: g?.latitude ?? null,
      longitude: g?.longitude ?? null,
      coordinates_manual: false,
    }
  }

  if (coordsManualFlag) {
    const parsed = parseBrazilCoords(manualLatRaw, manualLngRaw)
    if (!parsed.ok) return { error: 'Posição no mapa inválida. Ajuste o pin dentro do Brasil ou use recálculo pelo endereço.' }
    return {
      latitude: parsed.lat,
      longitude: parsed.lng,
      coordinates_manual: true,
    }
  }

  const g = await geocodeInput()
  return {
    latitude: g?.latitude ?? null,
    longitude: g?.longitude ?? null,
    coordinates_manual: false,
  }
}

/** Mirror main unit data into `businesses` (selector, Explorar, public slug context). */
async function syncBusinessFromMainLocation(
  supabase: Supabase,
  businessId: string,
  userId: string,
  loc: {
    phone: string | null
    address_street: string | null
    address_number: string | null
    address_complement: string | null
    address_district: string | null
    address_zip: string | null
    address_city: string | null
    address_state: string | null
    latitude: number | null
    longitude: number | null
  }
) {
  const zip = digits(loc.address_zip)
  const st = loc.address_state?.trim().toUpperCase().slice(0, 2) || null
  await supabase
    .from('businesses')
    .update({
      phone: loc.phone ?? null,
      street: loc.address_street,
      number: loc.address_number,
      complement: loc.address_complement,
      neighborhood: loc.address_district,
      city: loc.address_city?.trim() || null,
      state: st,
      zip_code: zip || null,
      latitude: loc.latitude,
      longitude: loc.longitude,
    })
    .eq('id', businessId)
    .eq('user_id', userId)
}

type MainLocationSyncRow = Parameters<typeof syncBusinessFromMainLocation>[3]

const MAIN_LOCATION_SYNC_COLUMNS =
  'phone, address_street, address_number, address_complement, address_district, address_zip, address_city, address_state, latitude, longitude'

/** Unidade do negócio informado; null quando o id não pertence a ele. */
async function findBusinessLocation<T>(
  supabase: Supabase,
  businessId: string,
  id: string,
  columns: string,
): Promise<T | null> {
  const { data } = await supabase
    .from('business_locations')
    .select(columns)
    .eq('id', id)
    .eq('business_id', businessId)
    .maybeSingle()
  return (data as unknown as T | null) ?? null
}

function revalidateLocationPaths(slug?: string | null) {
  revalidatePath('/p/dashboard/config/locations')
  revalidatePath('/p/dashboard/config/schedule')
  revalidatePath('/b/dashboard/locations')
  revalidatePath('/b/dashboard/configuracao-inicial')
  revalidatePath('/b/dashboard', 'layout')
  revalidatePath('/home/explore')
  revalidatePath('/home', 'layout')
  if (slug) {
    revalidatePath(`/${slug}`)
    revalidatePath(`/${slug}/schedule`)
  }
}

function locationSetupPatch(row: LocationSetupRow & { setup_completed_at?: string | null }): {
  setup_completed_at?: string
} {
  if (row.setup_completed_at) return {}
  if (!hasMinimumLocationSetupData(row)) return {}
  return { setup_completed_at: new Date().toISOString() }
}

export type Location = {
  id: string
  name: string
  phone: string | null
  address_street: string | null
  address_number: string | null
  address_complement: string | null
  address_district: string | null
  address_zip: string | null
  address_city: string | null
  address_state: string | null
  latitude: number | null
  longitude: number | null
  coordinates_manual: boolean
  is_main: boolean
  is_active: boolean
  instagram: string | null
  facebook: string | null
  website: string | null
  whatsapp: string | null
  cover_url: string | null
  google_maps_url: string | null
  public_booking_redirect_enabled: boolean
  public_booking_redirect_url: string | null
  booking_notifications_enabled: boolean
  setup_completed_at?: string | null
}

export type LocationFormState =
  | { error: string }
  | {
      success: true
      resolved?: {
        latitude: number | null
        longitude: number | null
        coordinates_manual: boolean
      }
    }
  | undefined

export async function getLocations(overrideBusinessId?: string): Promise<Location[]> {
  // businessId só da sessão — parâmetro legado ignorado.
  void overrideBusinessId
  const { resolveBookingListAuth } = await import('@/lib/dashboard/caller-scope')
  const auth = await resolveBookingListAuth()
  let businessId = auth?.businessId ?? null
  if (!businessId) {
    const business = await getUserBusiness()
    businessId = business?.id ?? null
  }
  if (!businessId) return []

  const supabase = await createClient()
  const { data } = await supabase
    .from('business_locations')
    .select(
      'id, name, phone, address_street, address_number, address_complement, address_district, address_zip, address_city, address_state, latitude, longitude, coordinates_manual, is_main, is_active, instagram, facebook, website, whatsapp, cover_url, google_maps_url, public_booking_redirect_enabled, public_booking_redirect_url, booking_notifications_enabled, setup_completed_at'
    )
    .eq('business_id', businessId)
    .order('is_main', { ascending: false })
    .order('created_at')

  return (data ?? []) as Location[]
}

/** Resumo leve para o menu lateral (sem endereço nem mídia). */
export type LocationNavSummary = {
  id: string
  name: string
  is_main: boolean
  is_active: boolean
}

export async function getLocationsNavSummary(): Promise<LocationNavSummary[]> {
  const { resolveNavBusinessId } = await import('@/lib/secretariado/b-dashboard-context')
  const businessId = await resolveNavBusinessId()
  if (!businessId) return []

  const supabase = await createClient()
  const { data } = await supabase
    .from('business_locations')
    .select('id, name, is_main, is_active')
    .eq('business_id', businessId)
    .order('is_main', { ascending: false })
    .order('name')

  return (data ?? []) as LocationNavSummary[]
}

export async function addLocation(_prev: LocationFormState, formData: FormData): Promise<LocationFormState> {
  const name = (formData.get('name') as string | null)?.trim() ?? ''
  if (!name) return { error: 'Nome é obrigatório.' }

  const writer = await resolveLocationWriter()
  if ('error' in writer) return { error: writer.error }
  const { business, supabase } = writer

  const { canAddLocation } = await import('@/lib/plans/plan-gates')
  const locGate = await canAddLocation(business.id)
  if ('error' in locGate) return { error: locGate.error }

  const is_main = formData.get('is_main') === 'true'
  const addressStreet = (formData.get('street') as string | null)?.trim() || null
  const addressNumber = (formData.get('number') as string | null)?.trim() || null
  const addressComplement = (formData.get('address_complement') as string | null)?.trim() || null
  const addressDistrict = (formData.get('district') as string | null)?.trim() || null
  const addressZip = (formData.get('zip') as string | null)?.trim() || null
  const addressCity = (formData.get('city') as string | null)?.trim() || null
  const addressState = (formData.get('state') as string | null)?.trim() || null

  const coordsResult = await resolveCoordinates(formData, {
    street: addressStreet,
    number: addressNumber,
    complement: addressComplement,
    district: addressDistrict,
    zip: addressZip,
    city: addressCity,
    state: addressState,
  })
  if ('error' in coordsResult) return { error: coordsResult.error }

  const coords = coordsResult

  if (is_main) {
    await supabase
      .from('business_locations')
      .update({ is_main: false })
      .eq('business_id', business.id)
      .eq('is_main', true)
  }

  const phoneTrim = (formData.get('phone') as string | null)?.trim() ?? ''
  let phoneForDb: string | null = null
  if (phoneTrim) {
    const pn = normalizeBrazilPhoneDigits(phoneTrim)
    if (!pn) return { error: 'Telefone da unidade inválido.' }
    phoneForDb = pn
  }
  const lpFields = extractLpFields(formData)
  const lpFieldsSynced = {
    ...lpFields,
    whatsapp: phoneForDb,
  }
  const redirectFields = extractPublicBookingRedirectFields(formData)
  if ('error' in redirectFields) return redirectFields

  const setupPatch = locationSetupPatch({
    name,
    phone: phoneForDb,
    address_street: addressStreet,
    address_number: addressNumber,
    address_city: addressCity,
    address_state: addressState,
    latitude: coords.latitude,
    longitude: coords.longitude,
    google_maps_url: lpFieldsSynced.google_maps_url,
    setup_completed_at: null,
  })

  const { error } = await supabase.from('business_locations').insert({
    business_id: business.id,
    name,
    phone: phoneForDb,
    address_street: addressStreet,
    address_number: addressNumber,
    address_complement: addressComplement,
    address_district: addressDistrict,
    address_zip: addressZip,
    address_city: addressCity,
    address_state: addressState,
    latitude: coords.latitude,
    longitude: coords.longitude,
    coordinates_manual: coords.coordinates_manual,
    is_main,
    is_active: true,
    booking_notifications_enabled: bookingNotificationsEnabledFromForm(formData),
    ...lpFieldsSynced,
    ...redirectFields,
    public_booking_redirect_url: redirectFields.public_booking_redirect_url ?? null,
    ...setupPatch,
  })

  if (error) return { error: 'Não foi possível adicionar a unidade.' }

  if (is_main) {
    await syncBusinessFromMainLocation(supabase, business.id, business.user_id, {
      phone: phoneForDb,
      address_street: addressStreet,
      address_number: addressNumber,
      address_complement: addressComplement,
      address_district: addressDistrict,
      address_zip: addressZip,
      address_city: addressCity,
      address_state: addressState,
      latitude: coords.latitude,
      longitude: coords.longitude,
    })
  }

  revalidateLocationPaths(business.slug)
  return {
    success: true,
    resolved: {
      latitude: coords.latitude,
      longitude: coords.longitude,
      coordinates_manual: coords.coordinates_manual,
    },
  }
}

export async function updateLocation(_prev: LocationFormState, formData: FormData): Promise<LocationFormState> {
  const id = formData.get('id') as string | null
  if (!id) return { error: 'ID inválido.' }

  const name = (formData.get('name') as string | null)?.trim() ?? ''
  if (!name) return { error: 'Nome é obrigatório.' }

  const writer = await resolveLocationWriter()
  if ('error' in writer) return { error: writer.error }
  const { business, supabase } = writer

  const is_main = formData.get('is_main') === 'true'
  const addressStreet = (formData.get('street') as string | null)?.trim() || null
  const addressNumber = (formData.get('number') as string | null)?.trim() || null
  const addressComplement = (formData.get('address_complement') as string | null)?.trim() || null
  const addressDistrict = (formData.get('district') as string | null)?.trim() || null
  const addressZip = (formData.get('zip') as string | null)?.trim() || null
  const addressCity = (formData.get('city') as string | null)?.trim() || null
  const addressState = (formData.get('state') as string | null)?.trim() || null

  const coordsResult = await resolveCoordinates(formData, {
    street: addressStreet,
    number: addressNumber,
    complement: addressComplement,
    district: addressDistrict,
    zip: addressZip,
    city: addressCity,
    state: addressState,
  })
  if ('error' in coordsResult) return { error: coordsResult.error }

  const coords = coordsResult

  const phoneTrim = (formData.get('phone') as string | null)?.trim() ?? ''
  let phoneForDb: string | null = null
  if (phoneTrim) {
    const pn = normalizeBrazilPhoneDigits(phoneTrim)
    if (!pn) return { error: 'Telefone da unidade inválido.' }
    phoneForDb = pn
  }
  const lpFields = extractLpFields(formData)
  const lpFieldsSynced = {
    ...lpFields,
    whatsapp: phoneForDb,
  }
  const redirectFields = extractPublicBookingRedirectFields(formData)
  if ('error' in redirectFields) return redirectFields

  const existingRow = await findBusinessLocation<{
    setup_completed_at: string | null
    cover_url: string | null
    public_booking_redirect_url: string | null
  }>(supabase, business.id, id, 'setup_completed_at, cover_url, public_booking_redirect_url')
  if (!existingRow) return { error: LOCATION_NOT_FOUND }

  if (is_main) {
    await supabase
      .from('business_locations')
      .update({ is_main: false })
      .eq('business_id', business.id)
      .eq('is_main', true)
      .neq('id', id)
  }

  const persistedRedirectUrl =
    redirectFields.public_booking_redirect_url !== undefined
      ? redirectFields.public_booking_redirect_url
      : existingRow.public_booking_redirect_url ?? null

  const setupPatch = locationSetupPatch({
    name,
    phone: phoneForDb,
    address_street: addressStreet,
    address_number: addressNumber,
    address_city: addressCity,
    address_state: addressState,
    latitude: coords.latitude,
    longitude: coords.longitude,
    google_maps_url: lpFieldsSynced.google_maps_url,
    setup_completed_at: existingRow.setup_completed_at,
  })

  const locationPatch = {
    name,
    phone: phoneForDb,
    address_street: addressStreet,
    address_number: addressNumber,
    address_complement: addressComplement,
    address_district: addressDistrict,
    address_zip: addressZip,
    address_city: addressCity,
    address_state: addressState,
    latitude: coords.latitude,
    longitude: coords.longitude,
    coordinates_manual: coords.coordinates_manual,
    is_main,
    booking_notifications_enabled: bookingNotificationsEnabledFromForm(formData),
    ...lpFieldsSynced,
    public_booking_redirect_enabled: redirectFields.public_booking_redirect_enabled,
    public_booking_redirect_url: persistedRedirectUrl,
    ...setupPatch,
  }

  const updated = await requireUpdatedRowId(
    supabase
      .from('business_locations')
      .update(locationPatch)
      .eq('id', id)
      .eq('business_id', business.id),
    LOCATION_NOT_FOUND,
    () => 'Não foi possível atualizar a unidade.',
  )
  if (updated.error) return { error: updated.error }

  removeReplacedMediaBestEffort(BUSINESS_ASSETS_BUCKET, [
    {
      previous: existingRow.cover_url,
      next: lpFieldsSynced.cover_url,
    },
  ])

  const { data: mainRow } = await supabase
    .from('business_locations')
    .select(
      'name, phone, address_street, address_number, address_complement, address_district, address_zip, address_city, address_state, latitude, longitude'
    )
    .eq('business_id', business.id)
    .eq('is_main', true)
    .maybeSingle()
  if (mainRow) {
    await syncBusinessFromMainLocation(supabase, business.id, business.user_id, {
      phone: mainRow.phone,
      address_street: mainRow.address_street,
      address_number: mainRow.address_number,
      address_complement: mainRow.address_complement,
      address_district: mainRow.address_district,
      address_zip: mainRow.address_zip,
      address_city: mainRow.address_city,
      address_state: mainRow.address_state,
      latitude: mainRow.latitude,
      longitude: mainRow.longitude,
    })
  }

  revalidateLocationPaths(business.slug)
  return {
    success: true,
    resolved: {
      latitude: coords.latitude,
      longitude: coords.longitude,
      coordinates_manual: coords.coordinates_manual,
    },
  }
}

export type LocationActionResult = { error: string } | { success: true }

async function resolveLocationAction(
  formData: FormData,
): Promise<{ error: string } | { id: string; business: LocationBusiness; supabase: Supabase }> {
  const id = (formData.get('id') as string | null)?.trim()
  if (!id) return { error: 'ID inválido.' }

  const writer = await resolveLocationWriter()
  if ('error' in writer) return writer

  return { id, ...writer }
}

/** Após excluir a principal, promove a unidade mais antiga e espelha no negócio. */
async function promoteOldestLocationToMain(supabase: Supabase, business: LocationBusiness) {
  const { data } = await supabase
    .from('business_locations')
    .select(`id, ${MAIN_LOCATION_SYNC_COLUMNS}`)
    .eq('business_id', business.id)
    .order('created_at')
    .limit(1)
    .maybeSingle()
  const next = data as unknown as ({ id: string } & MainLocationSyncRow) | null
  if (!next) return

  await supabase
    .from('business_locations')
    .update({ is_main: true })
    .eq('id', next.id)
    .eq('business_id', business.id)
  await syncBusinessFromMainLocation(supabase, business.id, business.user_id, next)
}

export async function deleteLocation(formData: FormData): Promise<LocationActionResult> {
  const ctx = await resolveLocationAction(formData)
  if ('error' in ctx) return ctx
  const { id, business, supabase } = ctx

  const loc = await findBusinessLocation<{ is_main: boolean; cover_url: string | null }>(
    supabase,
    business.id,
    id,
    'is_main, cover_url',
  )
  if (!loc) return { error: LOCATION_NOT_FOUND }

  const { count } = await supabase
    .from('business_locations')
    .select('id', { count: 'exact', head: true })
    .eq('business_id', business.id)
  if (count !== null && count <= 1) {
    return { error: 'Não é possível excluir a única unidade do negócio.' }
  }

  const deleted = await requireUpdatedRowId(
    supabase.from('business_locations').delete().eq('id', id).eq('business_id', business.id),
    LOCATION_NOT_FOUND,
    () => 'Não foi possível excluir a unidade.',
  )
  if (deleted.error) return { error: deleted.error }

  removeMediaUrlsBestEffort(BUSINESS_ASSETS_BUCKET, [loc.cover_url])
  if (loc.is_main) await promoteOldestLocationToMain(supabase, business)

  revalidateLocationPaths(business.slug)
  return { success: true }
}

export async function setMainLocation(formData: FormData): Promise<LocationActionResult> {
  const ctx = await resolveLocationAction(formData)
  if ('error' in ctx) return ctx
  const { id, business, supabase } = ctx

  const mainLoc = await findBusinessLocation<MainLocationSyncRow>(
    supabase,
    business.id,
    id,
    MAIN_LOCATION_SYNC_COLUMNS,
  )
  if (!mainLoc) return { error: LOCATION_NOT_FOUND }

  await supabase
    .from('business_locations')
    .update({ is_main: false })
    .eq('business_id', business.id)
    .eq('is_main', true)
    .neq('id', id)
  const updated = await requireUpdatedRowId(
    supabase.from('business_locations').update({ is_main: true }).eq('id', id).eq('business_id', business.id),
    LOCATION_NOT_FOUND,
    () => 'Não foi possível definir a unidade principal.',
  )
  if (updated.error) return { error: updated.error }

  await syncBusinessFromMainLocation(supabase, business.id, business.user_id, mainLoc)

  revalidateLocationPaths(business.slug)
  return { success: true }
}

export async function toggleLocationActive(formData: FormData): Promise<LocationActionResult> {
  const ctx = await resolveLocationAction(formData)
  if ('error' in ctx) return ctx
  const { id, business, supabase } = ctx
  const is_active = formData.get('is_active') === 'true'

  const updated = await requireUpdatedRowId(
    supabase.from('business_locations').update({ is_active }).eq('id', id).eq('business_id', business.id),
    LOCATION_NOT_FOUND,
    () => 'Não foi possível atualizar a unidade.',
  )
  if (updated.error) return { error: updated.error }

  revalidateLocationPaths(business.slug)
  return { success: true }
}
