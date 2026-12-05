'use server'

import { revalidatePath } from 'next/cache'
import { integrationScopedDb, resolveIntegrationBusinessId } from '@/lib/secretariado/access'
import {
  isReturnReminderIntervalMonths,
  parseReturnReminderIntervals,
  resolveEffectiveReturnReminderSettings,
  type ReturnReminderIntervalMonths,
  type ReturnReminderSettings,
} from '@/lib/notifications/return-reminder-utils'

const SETTINGS_PATHS = [
  '/b/dashboard/integration',
  '/b/dashboard/integration/whatsapp/notificacoes',
  '/b/dashboard/reports/retornos',
] as const

function revalidateReturnReminderPaths(): void {
  for (const path of SETTINGS_PATHS) {
    revalidatePath(path)
  }
}

type ReturnReminderBusinessRow = Parameters<typeof resolveEffectiveReturnReminderSettings>[0] & {
  id: string
}

const RETURN_REMINDER_BUSINESS_SELECT =
  'id, return_reminders_enabled, return_reminder_whatsapp_enabled, return_reminder_default_interval_months, return_reminder_intervals'

/** Dono do negócio ou profissional vinculado (check-out na agenda /p). */
async function loadReturnReminderBusinessRow(): Promise<ReturnReminderBusinessRow | null> {
  const { getPDashboardScope } = await import('@/lib/dashboard/p-dashboard-scope')
  const scope = await getPDashboardScope()
  if (!scope) return null

  const supabase = await integrationScopedDb()
  const { data } = await supabase
    .from('businesses')
    .select(RETURN_REMINDER_BUSINESS_SELECT)
    .eq('id', scope.businessId)
    .maybeSingle()

  return (data as ReturnReminderBusinessRow | null) ?? null
}

export async function getReturnReminderSettings(): Promise<ReturnReminderSettings | null> {
  const business = await loadReturnReminderBusinessRow()
  if (!business) return null

  return resolveEffectiveReturnReminderSettings(business)
}

export async function getReturnReminderSettingsForProfessional(
  professionalId: string | null | undefined,
): Promise<ReturnReminderSettings | null> {
  const business = await loadReturnReminderBusinessRow()
  if (!business) return null

  const { getLinkedProfessionalContext } = await import('@/lib/actions/professionals')
  const linked = await getLinkedProfessionalContext()
  const effectiveProfessionalId =
    professionalId?.trim() || (linked && !linked.is_temp ? linked.professionalId : null)

  if (!effectiveProfessionalId) {
    return resolveEffectiveReturnReminderSettings(business)
  }

  const supabase = await integrationScopedDb()
  const { data: prof } = await supabase
    .from('business_professionals')
    .select(
      'return_reminders_enabled, return_reminder_whatsapp_enabled, return_reminder_default_interval_months, return_reminder_intervals',
    )
    .eq('id', effectiveProfessionalId)
    .eq('business_id', business.id)
    .maybeSingle()

  return resolveEffectiveReturnReminderSettings(business, prof)
}

async function requireReturnRemindersPlan(): Promise<{ error: string } | { businessId: string }> {
  const resolved = await resolveIntegrationBusinessId('b_integration_notifications')
  if ('error' in resolved) return { error: resolved.error }

  const { requireBusinessOwnerPlanFeature } = await import('@/lib/plans/plan-gates')
  const gate = await requireBusinessOwnerPlanFeature(resolved.businessId, 'return_reminders', 'update')
  if ('error' in gate) return { error: gate.error }

  return { businessId: resolved.businessId }
}

export async function setReturnRemindersEnabled(
  enabled: boolean,
): Promise<{ error?: string } | { success: true }> {
  const gate = await requireReturnRemindersPlan()
  if ('error' in gate) return { error: gate.error }

  const supabase = await integrationScopedDb()
  const { error } = await supabase
    .from('businesses')
    .update({ return_reminders_enabled: enabled })
    .eq('id', gate.businessId)

  if (error) return { error: 'Não foi possível salvar.' }
  revalidateReturnReminderPaths()
  return { success: true }
}

export async function setReturnReminderWhatsappEnabled(
  enabled: boolean,
): Promise<{ error?: string } | { success: true }> {
  const gate = await requireReturnRemindersPlan()
  if ('error' in gate) return { error: gate.error }

  const supabase = await integrationScopedDb()
  const { error } = await supabase
    .from('businesses')
    .update({ return_reminder_whatsapp_enabled: enabled })
    .eq('id', gate.businessId)

  if (error) return { error: 'Não foi possível salvar.' }
  revalidateReturnReminderPaths()
  return { success: true }
}

export async function setReturnReminderDefaultInterval(
  months: number,
): Promise<{ error?: string } | { success: true }> {
  const gate = await requireReturnRemindersPlan()
  if ('error' in gate) return { error: gate.error }

  if (!isReturnReminderIntervalMonths(months)) {
    return { error: 'Intervalo inválido.' }
  }

  const supabase = await integrationScopedDb()
  const { error } = await supabase
    .from('businesses')
    .update({ return_reminder_default_interval_months: months })
    .eq('id', gate.businessId)

  if (error) return { error: 'Não foi possível salvar.' }
  revalidateReturnReminderPaths()
  return { success: true }
}

export async function setReturnReminderIntervals(
  intervals: number[],
): Promise<{ error?: string } | { success: true }> {
  const gate = await requireReturnRemindersPlan()
  if ('error' in gate) return { error: gate.error }

  const parsed = parseReturnReminderIntervals(intervals)
  if (parsed.length === 0) return { error: 'Selecione ao menos um intervalo.' }

  const supabase = await integrationScopedDb()
  const { error } = await supabase
    .from('businesses')
    .update({ return_reminder_intervals: parsed })
    .eq('id', gate.businessId)

  if (error) return { error: 'Não foi possível salvar.' }
  revalidateReturnReminderPaths()
  return { success: true }
}

export type CheckoutReturnReminderOptions = {
  enabled: boolean
  defaultIntervalMonths: ReturnReminderIntervalMonths | null
  intervals: ReturnReminderIntervalMonths[]
  whatsappEnabled: boolean
}

const DISABLED_CHECKOUT_RETURN_OPTIONS: CheckoutReturnReminderOptions = {
  enabled: false,
  defaultIntervalMonths: null,
  intervals: [],
  whatsappEnabled: false,
}

function checkoutOptionsFromSettings(settings: ReturnReminderSettings): CheckoutReturnReminderOptions {
  if (!settings.return_reminders_enabled) return DISABLED_CHECKOUT_RETURN_OPTIONS
  return {
    enabled: true,
    defaultIntervalMonths: settings.return_reminder_default_interval_months,
    intervals: settings.return_reminder_intervals,
    whatsappEnabled: settings.return_reminder_whatsapp_enabled,
  }
}

const PROFESSIONAL_RETURN_SELECT =
  'id, return_reminders_enabled, return_reminder_whatsapp_enabled, return_reminder_default_interval_months, return_reminder_intervals'

/** Pré-carrega opções de retorno para vários profissionais em uma única ida ao servidor. */
export async function getCheckoutReturnReminderOptionsBatch(
  professionalIds: string[],
): Promise<Record<string, CheckoutReturnReminderOptions>> {
  const business = await loadReturnReminderBusinessRow()
  const uniqueIds = [...new Set(professionalIds.map((id) => id.trim()).filter(Boolean))]

  if (!business) {
    return Object.fromEntries(uniqueIds.map((id) => [id, DISABLED_CHECKOUT_RETURN_OPTIONS]))
  }

  const { businessOwnerHasFeature } = await import('@/lib/plans/plan-gates')
  const hasFeature = await businessOwnerHasFeature(String(business.id), 'return_reminders')
  if (!hasFeature) {
    return Object.fromEntries(uniqueIds.map((id) => [id, DISABLED_CHECKOUT_RETURN_OPTIONS]))
  }

  const supabase = await integrationScopedDb()
  const { data: profRows } =
    uniqueIds.length > 0
      ? await supabase
          .from('business_professionals')
          .select(PROFESSIONAL_RETURN_SELECT)
          .eq('business_id', business.id)
          .in('id', uniqueIds)
      : { data: [] }

  const profById = new Map((profRows ?? []).map((row) => [String(row.id), row]))
  const result: Record<string, CheckoutReturnReminderOptions> = {}

  for (const id of uniqueIds) {
    const settings = resolveEffectiveReturnReminderSettings(business, profById.get(id))
    result[id] = checkoutOptionsFromSettings(settings)
  }

  const { getLinkedProfessionalContext } = await import('@/lib/actions/professionals')
  const linked = await getLinkedProfessionalContext()
  const defaultProfId =
    linked && !linked.is_temp ? linked.professionalId : null
  const defaultSettings = resolveEffectiveReturnReminderSettings(
    business,
    defaultProfId ? profById.get(defaultProfId) : null,
  )
  result.__default__ = checkoutOptionsFromSettings(defaultSettings)

  return result
}

export async function getCheckoutReturnReminderOptions(
  professionalId: string | null | undefined,
): Promise<CheckoutReturnReminderOptions> {
  const trimmed = professionalId?.trim()
  const batch = await getCheckoutReturnReminderOptionsBatch(trimmed ? [trimmed] : [])
  if (trimmed) {
    return batch[trimmed] ?? batch.__default__ ?? DISABLED_CHECKOUT_RETURN_OPTIONS
  }
  return batch.__default__ ?? DISABLED_CHECKOUT_RETURN_OPTIONS
}
