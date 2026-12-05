'use server'

import { requireAdmin, logAdminAction } from '@/lib/admin-auth'
import { createAdminClient } from '@/lib/db-client/admin'
import { fetchOfficialWhatsAppCredentials } from '@/lib/messaging/credentials'
import { sendWhatsAppText } from '@/lib/messaging/send-text'
import { normalizeBrazilPhoneDigits } from '@/lib/phone/normalize-brazil-phone'
import {
  buildTemplateVarSample,
  formatTemplateVarTestMessage,
  type TemplateVarLocationInput,
} from '@/lib/notifications/template-var-sample'

export type TemplateVarTestLocation = {
  id: string
  label: string
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

function safeSendError(error: string): string {
  const text = error.trim()
  if (!text || text.length > 180) return 'Não foi possível enviar o teste.'
  if (/key|token|password|stack|sql/i.test(text)) return 'Não foi possível enviar o teste.'
  return text
}

async function loadLocation(locationId: string): Promise<TemplateVarLocationInput | null> {
  if (!UUID_RE.test(locationId)) return null
  const admin = createAdminClient()
  const { data, error } = await admin
    .from('business_locations')
    .select(
      'id, name, address_street, address_number, address_district, address_zip, address_city, address_state, latitude, longitude, google_maps_url, business_id, businesses(name, slug)',
    )
    .eq('id', locationId)
    .eq('is_active', true)
    .maybeSingle()

  if (error || !data) return null
  const business = data.businesses as { name?: string | null; slug?: string | null } | { name?: string | null; slug?: string | null }[] | null
  const biz = Array.isArray(business) ? business[0] : business
  return {
    businessId: String(data.business_id),
    businessName: String(biz?.name ?? 'Estabelecimento'),
    businessSlug: biz?.slug != null ? String(biz.slug) : null,
    locationId: String(data.id),
    locationName: (data.name as string | null) ?? null,
    street: (data.address_street as string | null) ?? null,
    number: (data.address_number as string | null) ?? null,
    district: (data.address_district as string | null) ?? null,
    zip: (data.address_zip as string | null) ?? null,
    city: (data.address_city as string | null) ?? null,
    state: (data.address_state as string | null) ?? null,
    latitude: data.latitude != null ? Number(data.latitude) : null,
    longitude: data.longitude != null ? Number(data.longitude) : null,
    googleMapsUrl: String(data.google_maps_url ?? '').trim() || null,
  }
}

export async function listTemplateVarTestLocations(): Promise<
  { locations: TemplateVarTestLocation[] } | { error: string }
> {
  try {
    await requireAdmin('full_access')
  } catch {
    return { error: 'Você não tem permissão para este teste.' }
  }

  const admin = createAdminClient()
  const { data, error } = await admin
    .from('business_locations')
    .select('id, name, businesses(name)')
    .eq('is_active', true)
    .limit(300)

  if (error) return { error: 'Não foi possível listar as unidades.' }

  const locations = (data ?? []).map((row) => {
    const business = row.businesses as { name?: string | null } | { name?: string | null }[] | null
    const biz = Array.isArray(business) ? business[0] : business
    const businessName = String(biz?.name ?? 'Negócio')
    const locationName = String(row.name ?? 'Unidade')
    return { id: String(row.id), label: `${businessName} — ${locationName}` }
  })
  locations.sort((a, b) => a.label.localeCompare(b.label, 'pt-BR'))
  return { locations }
}

export async function previewTemplateVarTest(input: {
  locationId: string
  phone: string
}): Promise<{ message: string } | { error: string }> {
  try {
    await requireAdmin('full_access')
  } catch {
    return { error: 'Você não tem permissão para este teste.' }
  }

  const location = await loadLocation(input.locationId)
  if (!location) return { error: 'Unidade não encontrada.' }

  const phone = normalizeBrazilPhoneDigits(input.phone)
  const vars = buildTemplateVarSample(location, phone)
  const label = `${location.businessName} — ${location.locationName ?? 'Unidade'}`
  return { message: formatTemplateVarTestMessage(vars, label) }
}

export async function sendTemplateVarTest(input: {
  locationId: string
  phone: string
}): Promise<{ success: true } | { error: string }> {
  let adminUserId = ''
  try {
    const auth = await requireAdmin('full_access')
    adminUserId = auth.userId
  } catch {
    return { error: 'Você não tem permissão para este teste.' }
  }

  const phone = normalizeBrazilPhoneDigits(input.phone)
  if (!phone) return { error: 'Informe um telefone com DDD.' }

  const location = await loadLocation(input.locationId)
  if (!location) return { error: 'Unidade não encontrada.' }

  const credentials = await fetchOfficialWhatsAppCredentials()
  if (!credentials) {
    return { error: 'A instância oficial KLIEEN não está configurada para envio.' }
  }

  const label = `${location.businessName} — ${location.locationName ?? 'Unidade'}`
  const message = formatTemplateVarTestMessage(buildTemplateVarSample(location, phone), label)
  const sent = await sendWhatsAppText(credentials, phone, message)
  if ('error' in sent) return { error: safeSendError(sent.error) }

  await logAdminAction({
    adminUserId,
    action: 'send_template_var_test',
    resourceType: 'business_location',
    resourceId: location.locationId,
    details: { phone_digits: phone },
  })

  return { success: true }
}
