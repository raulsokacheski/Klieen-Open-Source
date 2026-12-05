'use server'

import { revalidatePath } from 'next/cache'
import { createAdminClient } from '@/lib/db-client/admin'
import { createClient } from '@/lib/db-client/server'
import {
  attachLocationIdsToServices,
  buildServiceLocationIdsMap,
} from '@/lib/booking/service-location-scope'
import { getUserBusiness } from './business'
import { requireUpdatedRowId } from './require-updated-row'
import {
  parseServiceDurationMinutes,
  SERVICE_DURATION_ERROR,
} from '@/lib/booking/service-duration'
import {
  BUSINESS_ASSETS_BUCKET,
  removeMediaUrlsBestEffort,
  removeReplacedMediaBestEffort,
} from '@/lib/storage/media-cleanup'

export type ServiceFormState =
  | { error: string }
  | { success: true }
  | undefined

export type ServiceActionResult = { error: string } | { success: true }

const SERVICE_NOT_FOUND = 'Serviço não encontrado.'

type ServiceDb = Awaited<ReturnType<typeof createClient>>

/**
 * Dono usa o cliente da sessão (RLS). Secretariado com módulo de serviços usa o
 * cliente admin, porque a policy de business_services só libera escrita ao dono.
 * O business_id vem da sessão, nunca do formulário.
 */
async function resolveServiceWriter(): Promise<
  { error: string } | { businessId: string; supabase: ServiceDb }
> {
  const { assertOwnerOrSecretariadoModule } = await import('@/lib/secretariado/access')
  const access = await assertOwnerOrSecretariadoModule('b_services')
  if ('error' in access) return { error: access.error }

  if (access.ctx.isOwner) {
    const business = await getUserBusiness()
    if (!business?.id) return { error: 'Negócio não encontrado.' }
    return { businessId: business.id, supabase: await createClient() }
  }

  return { businessId: access.ctx.businessId, supabase: createAdminClient() }
}

function revalidateServicePaths() {
  revalidatePath('/p/dashboard/config/services')
  revalidatePath('/b/dashboard/services')
}

function parseLocationIds(formData: FormData): string[] {
  const raw = formData
    .getAll('location_ids')
    .map(v => String(v).trim())
    .filter(Boolean)
  return [...new Set(raw)]
}

async function validateLocationIdsForBusiness(
  supabase: Awaited<ReturnType<typeof createClient>>,
  businessId: string,
  locationIds: string[]
): Promise<{ ok: true; ids: string[] } | { error: string }> {
  if (locationIds.length === 0) return { ok: true, ids: [] }

  const { data, error } = await supabase
    .from('business_locations')
    .select('id')
    .eq('business_id', businessId)
    .in('id', locationIds)

  if (error) return { error: 'Não foi possível validar as unidades.' }
  if ((data?.length ?? 0) !== locationIds.length) return { error: 'Unidade inválida.' }
  return { ok: true, ids: locationIds }
}

async function syncServiceLocationLinks(
  supabase: Awaited<ReturnType<typeof createClient>>,
  serviceId: string,
  locationIds: string[]
): Promise<{ error?: string }> {
  const { error: deleteError } = await supabase
    .from('business_service_locations')
    .delete()
    .eq('service_id', serviceId)
  if (deleteError) return { error: 'Não foi possível atualizar as unidades do serviço.' }

  if (locationIds.length === 0) return {}

  const rows = locationIds.map(location_id => ({ service_id: serviceId, location_id }))
  const { error: insertError } = await supabase.from('business_service_locations').insert(rows)
  if (insertError) return { error: 'Não foi possível vincular o serviço às unidades.' }
  return {}
}

export async function loadServiceLocationIdsMap(
  supabase: Awaited<ReturnType<typeof createClient>>,
  services: { id: string; location_id?: string | null }[]
): Promise<Map<string, string[]>> {
  if (services.length === 0) return new Map()

  const serviceIds = services.map(s => s.id)
  const { data, error } = await supabase
    .from('business_service_locations')
    .select('service_id, location_id')
    .in('service_id', serviceIds)

  if (error) return buildServiceLocationIdsMap([], services)
  return buildServiceLocationIdsMap(data ?? [], services)
}

export async function attachServiceLocationIds<
  T extends { id: string; location_id?: string | null },
>(
  supabase: Awaited<ReturnType<typeof createClient>>,
  services: T[]
): Promise<(T & { location_ids: string[] })[]> {
  const map = await loadServiceLocationIdsMap(supabase, services)
  return attachLocationIdsToServices(services, map)
}

function parsePriceToCents(value: string): number | null {
  const normalized = value.replace(/\s/g, '')
  if (!normalized) return null

  const digitsOnly = normalized.replace(/\D/g, '')
  if (!digitsOnly) return null

  return Number(digitsOnly)
}

/** Create or update a service (used with useActionState) */
export async function saveService(
  _prevState: ServiceFormState,
  formData: FormData
): Promise<ServiceFormState> {
  const writer = await resolveServiceWriter()
  if ('error' in writer) return { error: writer.error }
  const { businessId, supabase } = writer

  const id          = (formData.get('id') as string | null)?.trim() ?? ''
  const name        = (formData.get('name') as string).trim()
  const durationRaw = (formData.get('duration_min') as string).trim()
  const priceRaw    = (formData.get('price') as string | null)?.trim() ?? ''
  const image_url   = (formData.get('image_url') as string | null)?.trim() || null
  const allLocations = formData.get('all_locations') === '1'
  const show_on_public_page = formData.get('show_on_public_page') !== '0'
  const is_campaign_only = show_on_public_page && formData.get('campaign_only') === '1'
  const locationIds = allLocations ? [] : parseLocationIds(formData)

  if (!name) return { error: 'Nome do serviço é obrigatório.' }

  const duration_min = parseServiceDurationMinutes(durationRaw)
  if (duration_min === null) return { error: SERVICE_DURATION_ERROR }

  let price_cents: number | null = null
  if (priceRaw !== '') {
    price_cents = parsePriceToCents(priceRaw)
    if (price_cents === null || price_cents < 0) return { error: 'Preço inválido.' }
  }

  const locationValidation = await validateLocationIdsForBusiness(
    supabase,
    businessId,
    locationIds
  )
  if ('error' in locationValidation) return { error: locationValidation.error }
  const validatedLocationIds = locationValidation.ids

  const { count: activeLocationCount } = await supabase
    .from('business_locations')
    .select('id', { count: 'exact', head: true })
    .eq('business_id', businessId)
    .eq('is_active', true)

  if ((activeLocationCount ?? 0) > 0 && !allLocations && validatedLocationIds.length === 0) {
    return { error: 'Selecione ao menos uma unidade ou marque "Todas as unidades".' }
  }

  const servicePayload = {
    name,
    duration_min,
    price_cents,
    image_url,
    location_id: null as string | null,
    is_campaign_only,
    show_on_public_page,
  }

  if (id) {
    const { data: current } = await supabase
      .from('business_services')
      .select('image_url')
      .eq('id', id)
      .eq('business_id', businessId)
      .single()

    const updated = await requireUpdatedRowId(
      supabase
        .from('business_services')
        .update(servicePayload)
        .eq('id', id)
        .eq('business_id', businessId),
      SERVICE_NOT_FOUND,
      () => 'Não foi possível salvar o serviço.',
    )
    if (updated.error) return { error: updated.error }

    const sync = await syncServiceLocationLinks(supabase, id, validatedLocationIds)
    if (sync.error) return { error: sync.error }

    if (current?.image_url && current.image_url !== image_url) {
      removeReplacedMediaBestEffort(BUSINESS_ASSETS_BUCKET, [
        { previous: current.image_url, next: image_url },
      ])
    }
  } else {
    const { data: inserted, error } = await supabase
      .from('business_services')
      .insert({ business_id: businessId, ...servicePayload })
      .select('id')
      .single()
    if (error || !inserted) return { error: 'Não foi possível criar o serviço.' }

    const sync = await syncServiceLocationLinks(supabase, inserted.id, validatedLocationIds)
    if (sync.error) return { error: sync.error }
  }

  revalidateServicePaths()
  return { success: true }
}

export async function deleteService(formData: FormData): Promise<ServiceActionResult> {
  const id = (formData.get('id') as string | null)?.trim()
  if (!id) return { error: 'ID inválido.' }

  const writer = await resolveServiceWriter()
  if ('error' in writer) return { error: writer.error }
  const { businessId, supabase } = writer

  const { data: svc } = await supabase
    .from('business_services')
    .select('image_url')
    .eq('id', id)
    .eq('business_id', businessId)
    .maybeSingle()
  if (!svc) return { error: SERVICE_NOT_FOUND }

  const deleted = await requireUpdatedRowId(
    supabase.from('business_services').delete().eq('id', id).eq('business_id', businessId),
    SERVICE_NOT_FOUND,
    () => 'Não foi possível excluir o serviço.',
  )
  if (deleted.error) return { error: deleted.error }

  removeMediaUrlsBestEffort(BUSINESS_ASSETS_BUCKET, [svc.image_url])

  revalidateServicePaths()
  return { success: true }
}

/** `is_active` no form = estado atual; grava o inverso. */
export async function toggleService(formData: FormData): Promise<ServiceActionResult> {
  const id = (formData.get('id') as string | null)?.trim()
  if (!id) return { error: 'ID inválido.' }
  const current = formData.get('is_active') === 'true'

  const writer = await resolveServiceWriter()
  if ('error' in writer) return { error: writer.error }
  const { businessId, supabase } = writer
  const updated = await requireUpdatedRowId(
    supabase
      .from('business_services')
      .update({ is_active: !current })
      .eq('id', id)
      .eq('business_id', businessId),
    SERVICE_NOT_FOUND,
    () => 'Não foi possível atualizar o serviço.',
  )
  if (updated.error) return { error: updated.error }

  revalidateServicePaths()
  return { success: true }
}

