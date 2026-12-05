'use server'

import { revalidatePath } from 'next/cache'
import { createAdminClient } from '@/lib/db-client/admin'
import { resolveIntegrationBusinessId } from '@/lib/secretariado/access'
import { getBusinessPlanCapabilities } from '@/lib/plans/resolve-user-plan'
import { BUSINESS_DEFAULT_BOOKING_TEMPLATE_SEED_ROWS } from '@/lib/notifications/booking-template-defaults'

export type BookingTemplateAudience = 'patient' | 'professional' | 'professional_on_patient_failure'

export type BusinessBookingTemplateRow = {
  key: string
  event: string
  audience: BookingTemplateAudience
  body_template: string
  /** Texto padrão (Global do Cliente) — usado como base e para "restaurar padrão". */
  baseline_template: string
  enabled_override: boolean
  is_customized: boolean
  is_editable_by_plan: boolean
}

type GlobalTemplateRow = {
  event: string
  audience: BookingTemplateAudience
  body_template: string
}

type BusinessTemplateDbRow = {
  business_id: string
  event: string
  audience: BookingTemplateAudience
  body_template: string
  enabled_override: boolean
}

export type BusinessTemplateCapabilities = {
  canEditAll: boolean
}

const ALLOWED_AUDIENCES = new Set<BookingTemplateAudience>([
  'patient',
  'professional',
  'professional_on_patient_failure',
])

function parseTemplateKey(key: string): { event: string; audience: BookingTemplateAudience } | null {
  const [event, audienceRaw] = key.split('::')
  if (!event || !audienceRaw) return null
  if (!ALLOWED_AUDIENCES.has(audienceRaw as BookingTemplateAudience)) return null
  return { event, audience: audienceRaw as BookingTemplateAudience }
}

function makeTemplateKey(event: string, audience: BookingTemplateAudience): string {
  return `${event}::${audience}`
}

/**
 * Garante que todos os eventos do "Global do Cliente" existam (upsert idempotente).
 * Este é o baseline exibido/aplicado quando o negócio usa o WhatsApp próprio sem personalizar.
 */
async function ensureDefaultGlobalBookingTemplates(): Promise<void> {
  const admin = createAdminClient()
  await admin.from('business_default_booking_notification_templates').upsert(
    BUSINESS_DEFAULT_BOOKING_TEMPLATE_SEED_ROWS,
    { onConflict: 'event,audience', ignoreDuplicates: true },
  )
}

function mergeGlobalTemplatesWithDefaults(fromDb: GlobalTemplateRow[]): GlobalTemplateRow[] {
  const map = new Map<string, GlobalTemplateRow>()
  for (const row of BUSINESS_DEFAULT_BOOKING_TEMPLATE_SEED_ROWS) {
    map.set(makeTemplateKey(row.event, row.audience), row as GlobalTemplateRow)
  }
  for (const row of fromDb) {
    map.set(makeTemplateKey(row.event, row.audience), row)
  }
  return [...map.values()]
}

export async function getBusinessTemplateCapabilities(): Promise<BusinessTemplateCapabilities> {
  const resolved = await resolveIntegrationBusinessId('b_integration_textos')
  if ('error' in resolved) return { canEditAll: false }
  const caps = await getBusinessPlanCapabilities(resolved.businessId)
  return { canEditAll: caps.features.whatsapp_templates_edit }
}

function canEditTemplateByPlan(
  _event: string,
  _audience: BookingTemplateAudience,
  caps: BusinessTemplateCapabilities,
): boolean {
  return caps.canEditAll
}

export async function getBusinessBookingNotificationTemplates():
  Promise<{ rows: BusinessBookingTemplateRow[]; capabilities: BusinessTemplateCapabilities } | { error: string }> {
  const resolved = await resolveIntegrationBusinessId('b_integration_textos')
  if ('error' in resolved) return { error: resolved.error }
  const businessId = resolved.businessId

  const supabase = createAdminClient()
  await ensureDefaultGlobalBookingTemplates()
  const [globalRes, businessRes, caps] = await Promise.all([
    supabase
      .from('business_default_booking_notification_templates')
      .select('event, audience, body_template')
      .order('event'),
    supabase
      .from('business_booking_notification_templates')
      .select('business_id, event, audience, body_template, enabled_override')
      .eq('business_id', businessId),
    getBusinessTemplateCapabilities(),
  ])

  if (globalRes.error) return { error: 'Não foi possível carregar os templates.' }
  const relationMissing = (businessRes.error as { code?: string } | null)?.code === '42P01'
  if (businessRes.error && !relationMissing) {
    return { error: 'Não foi possível carregar os templates customizados.' }
  }

  const globalRowsFromDb = (globalRes.data ?? []) as GlobalTemplateRow[]
  const globalRows = mergeGlobalTemplatesWithDefaults(globalRowsFromDb)
  const businessRows = relationMissing ? [] : ((businessRes.data ?? []) as BusinessTemplateDbRow[])
  const businessMap = new Map<string, BusinessTemplateDbRow>()
  for (const row of businessRows) {
    businessMap.set(makeTemplateKey(row.event, row.audience), row)
  }

  const rows: BusinessBookingTemplateRow[] = globalRows
    .filter((row) => ALLOWED_AUDIENCES.has(row.audience))
    .map((globalRow) => {
      const key = makeTemplateKey(globalRow.event, globalRow.audience)
      const custom = businessMap.get(key)
      return {
        key,
        event: globalRow.event,
        audience: globalRow.audience,
        body_template: custom?.body_template ?? globalRow.body_template,
        baseline_template: globalRow.body_template,
        enabled_override: custom?.enabled_override ?? false,
        is_customized: Boolean(custom),
        is_editable_by_plan: canEditTemplateByPlan(globalRow.event, globalRow.audience, caps),
      }
    })

  return { rows, capabilities: caps }
}

export async function saveBusinessBookingNotificationTemplateByKeyAction(input: {
  key: string
  bodyTemplate: string
}): Promise<{ error?: string; success?: true }> {
  const resolved = await resolveIntegrationBusinessId('b_integration_textos')
  if ('error' in resolved) return { error: resolved.error }
  const businessId = resolved.businessId

  const parsed = parseTemplateKey(String(input.key ?? '').trim())
  if (!parsed) return { error: 'Template inválido.' }

  const bodyTemplate = String(input.bodyTemplate ?? '')
  if (bodyTemplate.trim().length === 0) {
    return { error: 'O template deve ter texto.' }
  }
  if (bodyTemplate.length > 6000) {
    return { error: 'O texto excede o tamanho máximo permitido.' }
  }

  const caps = await getBusinessTemplateCapabilities()
  if (!canEditTemplateByPlan(parsed.event, parsed.audience, caps)) {
    return { error: 'Seu plano atual não permite editar este template.' }
  }

  const supabase = createAdminClient()
  const { data: existing } = await supabase
    .from('business_booking_notification_templates')
    .select('enabled_override')
    .eq('business_id', businessId)
    .eq('event', parsed.event)
    .eq('audience', parsed.audience)
    .maybeSingle()

  const { error } = await supabase
    .from('business_booking_notification_templates')
    .upsert({
      business_id: businessId,
      event: parsed.event,
      audience: parsed.audience,
      body_template: bodyTemplate,
      enabled_override: existing?.enabled_override ?? false,
    }, {
      onConflict: 'business_id,event,audience',
    })

  if (error) {
    if ((error as { code?: string }).code === '42P01') {
      return { error: 'Configuração indisponível no momento. Atualize as migrações do banco e tente novamente.' }
    }
    return { error: 'Erro ao salvar. Tente novamente.' }
  }

  revalidatePath('/b/dashboard/integration/whatsapp/textos')
  revalidatePath('/b/dashboard/integration')
  return { success: true }
}

export async function setBusinessTemplateOverrideAction(input: {
  event: string
  enabled: boolean
}): Promise<{ error?: string; success?: true }> {
  const resolved = await resolveIntegrationBusinessId('b_integration_textos')
  if ('error' in resolved) return { error: resolved.error }
  const businessId = resolved.businessId

  const event = String(input.event ?? '').trim()
  if (!event) return { error: 'Evento inválido.' }
  const enabled = Boolean(input.enabled)

  const supabase = createAdminClient()
  const [{ data: globalRows, error: globalError }, { data: existingRows, error: existingError }] = await Promise.all([
    supabase
      .from('business_default_booking_notification_templates')
      .select('event, audience, body_template')
      .eq('event', event),
    supabase
      .from('business_booking_notification_templates')
      .select('event, audience, body_template')
      .eq('business_id', businessId)
      .eq('event', event),
  ])

  const globalRowsResolved: GlobalTemplateRow[] =
    globalError || !globalRows || globalRows.length === 0
      ? (BUSINESS_DEFAULT_BOOKING_TEMPLATE_SEED_ROWS.filter((row) => row.event === event) as GlobalTemplateRow[])
      : (globalRows as GlobalTemplateRow[])
  if (globalRowsResolved.length === 0) return { error: 'Evento não encontrado para override.' }
  if (existingError) return { error: 'Erro ao atualizar override.' }

  const existingMap = new Map<string, string>()
  for (const row of (existingRows ?? []) as Array<{ audience: BookingTemplateAudience; body_template: string }>) {
    existingMap.set(row.audience, row.body_template)
  }

  const rowsToUpsert = globalRowsResolved
    .filter((row) => ALLOWED_AUDIENCES.has(row.audience))
    .map((row) => ({
      business_id: businessId,
      event: row.event,
      audience: row.audience,
      body_template: existingMap.get(row.audience) ?? row.body_template,
      enabled_override: enabled,
    }))

  const { error } = await supabase
    .from('business_booking_notification_templates')
    .upsert(rowsToUpsert, { onConflict: 'business_id,event,audience' })
  if (error) {
    if ((error as { code?: string }).code === '42P01') {
      return { error: 'Configuração indisponível no momento. Atualize as migrações do banco e tente novamente.' }
    }
    return { error: 'Erro ao atualizar override. Tente novamente.' }
  }

  revalidatePath('/b/dashboard/integration/whatsapp/textos')
  revalidatePath('/b/dashboard/integration')
  return { success: true }
}
