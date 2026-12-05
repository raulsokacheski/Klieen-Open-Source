'use server'

import { revalidatePath } from 'next/cache'
import { createAdminClient } from '@/lib/db-client/admin'
import { integrationScopedDb, resolveIntegrationBusinessId } from '@/lib/secretariado/access'
import { professionalOneLineLabel, normalizePracticeAreas } from '@/lib/professional-display'
import {
  isTransactionalWhatsAppEvent,
  parseProfessionalTransactionalSettings,
  parseTransactionalWhatsAppSettings,
  professionalTransactionalEventColumn,
  transactionalEventColumn,
  type ProfessionalTransactionalSettingsRow,
  type TransactionalWhatsAppBusinessRow,
  type TransactionalWhatsAppSettings,
} from '@/lib/notifications/transactional-notification-utils'
import { hasAnyWhatsAppNotificationFeature, transactionalEventPlanFeature } from '@/lib/plans/dashboard-plan-utils'
import { getBusinessPlanCapabilities } from '@/lib/plans/resolve-user-plan'

export type ProfessionalWhatsAppNotificationRow = {
  id: string
  name: string
  specialty: string | null
  is_active: boolean
  professional_type: string | null
  booking_notifications_enabled: boolean
  transactional: TransactionalWhatsAppSettings
  advance_reminders_enabled: boolean
  agenda_preview_enabled: boolean
  return_reminders_enabled: boolean
}

const NOTIFICATION_PATHS = [
  '/b/dashboard/integration/whatsapp/notificacoes',
  '/b/dashboard/integration',
  '/b/dashboard/professionals',
] as const

function revalidateNotificationPaths(): void {
  for (const path of NOTIFICATION_PATHS) {
    revalidatePath(path)
  }
}

async function requireAnyTransactionalPlanFeature(businessId: string): Promise<{ error?: string } | { success: true }> {
  const planCaps = await getBusinessPlanCapabilities(businessId)
  if (!hasAnyWhatsAppNotificationFeature(planCaps.features)) {
    return { error: 'Recurso não disponível no plano atual.' }
  }
  return { success: true }
}

export async function getProfessionalWhatsAppNotificationRows(): Promise<
  ProfessionalWhatsAppNotificationRow[] | { error: string }
> {
  const resolved = await resolveIntegrationBusinessId('b_integration_notifications')
  if ('error' in resolved) return { error: resolved.error }

  const supabase = await integrationScopedDb()
  const { data, error } = await supabase
    .from('business_professionals')
    .select(
      'id, name, profession, practice_areas, specialty, is_active, professional_type, booking_notifications_enabled, transactional_notify_submitted_enabled, transactional_notify_accepted_enabled, transactional_notify_cancelled_enabled, transactional_notify_rescheduled_enabled, transactional_patient_failure_alert_enabled, advance_reminders_enabled, agenda_preview_enabled, return_reminders_enabled',
    )
    .eq('business_id', resolved.businessId)
    .order('sort_order', { ascending: true })
    .order('name', { ascending: true })

  if (error) return { error: 'Não foi possível carregar os profissionais.' }

  return (data ?? []).map((row) => {
    const practice_areas = normalizePracticeAreas(row.practice_areas)
    const profession = row.profession ?? null
    return {
      id: row.id,
      name: row.name,
      specialty: professionalOneLineLabel(profession, practice_areas, row.specialty ?? null),
      is_active: row.is_active !== false,
      professional_type: row.professional_type ?? null,
      booking_notifications_enabled: row.booking_notifications_enabled !== false,
      transactional: parseProfessionalTransactionalSettings(row as ProfessionalTransactionalSettingsRow),
      advance_reminders_enabled: row.advance_reminders_enabled !== false,
      agenda_preview_enabled: row.agenda_preview_enabled !== false,
      return_reminders_enabled: row.return_reminders_enabled !== false,
    }
  })
}

async function updateProfessionalNotificationFlag(
  professionalId: string,
  patch: Record<string, boolean>,
  options?: { transactional?: boolean },
): Promise<{ error?: string } | { success: true }> {
  const resolved = await resolveIntegrationBusinessId('b_integration_notifications')
  if ('error' in resolved) return { error: resolved.error }
  const businessId = resolved.businessId

  if (patch.advance_reminders_enabled !== undefined) {
    const { requireBusinessOwnerPlanFeature } = await import('@/lib/plans/plan-gates')
    const gate = await requireBusinessOwnerPlanFeature(businessId, 'advance_reminders', 'update')
    if ('error' in gate) return { error: gate.error }
  }
  if (patch.agenda_preview_enabled !== undefined) {
    const { requireBusinessOwnerPlanFeature } = await import('@/lib/plans/plan-gates')
    const gate = await requireBusinessOwnerPlanFeature(businessId, 'whatsapp_agenda_preview', 'update')
    if ('error' in gate) return { error: gate.error }
  }
  if (patch.return_reminders_enabled !== undefined) {
    const { requireBusinessOwnerPlanFeature } = await import('@/lib/plans/plan-gates')
    const gate = await requireBusinessOwnerPlanFeature(businessId, 'return_reminders', 'update')
    if ('error' in gate) return { error: gate.error }
  }
  if (options?.transactional) {
    const gate = await requireAnyTransactionalPlanFeature(businessId)
    if ('error' in gate) return { error: gate.error }
  }

  const supabase = await integrationScopedDb()
  const { error } = await supabase
    .from('business_professionals')
    .update(patch)
    .eq('id', professionalId)
    .eq('business_id', businessId)

  if (error) return { error: 'Não foi possível salvar.' }

  revalidateNotificationPaths()
  return { success: true }
}

export async function setProfessionalAdvanceRemindersEnabled(
  professionalId: string,
  enabled: boolean,
): Promise<{ error?: string } | { success: true }> {
  if (!professionalId?.trim()) return { error: 'Profissional inválido.' }
  return updateProfessionalNotificationFlag(professionalId, { advance_reminders_enabled: enabled })
}

export async function setProfessionalAgendaPreviewEnabled(
  professionalId: string,
  enabled: boolean,
): Promise<{ error?: string } | { success: true }> {
  if (!professionalId?.trim()) return { error: 'Profissional inválido.' }
  return updateProfessionalNotificationFlag(professionalId, { agenda_preview_enabled: enabled })
}

export async function setProfessionalReturnRemindersEnabled(
  professionalId: string,
  enabled: boolean,
): Promise<{ error?: string } | { success: true }> {
  if (!professionalId?.trim()) return { error: 'Profissional inválido.' }
  return updateProfessionalNotificationFlag(professionalId, { return_reminders_enabled: enabled })
}

export async function setProfessionalTransactionalEventEnabled(
  professionalId: string,
  event: string,
  enabled: boolean,
): Promise<{ error?: string } | { success: true }> {
  if (!professionalId?.trim()) return { error: 'Profissional inválido.' }
  if (!isTransactionalWhatsAppEvent(event)) return { error: 'Tipo de notificação inválido.' }

  const planFeature = transactionalEventPlanFeature(event)
  if (planFeature) {
    const resolved = await resolveIntegrationBusinessId('b_integration_notifications')
    if ('error' in resolved) return { error: resolved.error }
    const { requireBusinessOwnerPlanFeature } = await import('@/lib/plans/plan-gates')
    const gate = await requireBusinessOwnerPlanFeature(resolved.businessId, planFeature, 'update')
    if ('error' in gate) return { error: gate.error }
  }

  const column = professionalTransactionalEventColumn(event)
  return updateProfessionalNotificationFlag(professionalId, { [column]: enabled }, { transactional: true })
}

export async function setProfessionalTransactionalPatientFailureAlertEnabled(
  professionalId: string,
  enabled: boolean,
): Promise<{ error?: string } | { success: true }> {
  if (!professionalId?.trim()) return { error: 'Profissional inválido.' }
  return updateProfessionalNotificationFlag(
    professionalId,
    { transactional_patient_failure_alert_enabled: enabled },
    { transactional: true },
  )
}

export async function getTransactionalWhatsAppSettings(): Promise<
  TransactionalWhatsAppSettings | null
> {
  const resolved = await resolveIntegrationBusinessId('b_integration_notifications')
  if ('error' in resolved) return null

  const admin = createAdminClient()
  const { data } = await admin
    .from('businesses')
    .select(
      'whatsapp_notify_submitted_enabled, whatsapp_notify_accepted_enabled, whatsapp_notify_cancelled_enabled, whatsapp_notify_rescheduled_enabled, whatsapp_notify_patient_failure_enabled',
    )
    .eq('id', resolved.businessId)
    .maybeSingle()

  if (!data) return null
  return parseTransactionalWhatsAppSettings(data as TransactionalWhatsAppBusinessRow)
}

export async function setTransactionalWhatsAppEventEnabled(
  event: string,
  enabled: boolean,
): Promise<{ error?: string } | { success: true }> {
  if (!isTransactionalWhatsAppEvent(event)) {
    return { error: 'Tipo de notificação inválido.' }
  }

  const resolved = await resolveIntegrationBusinessId('b_integration_notifications')
  if ('error' in resolved) return { error: resolved.error }
  const businessId = resolved.businessId

  const planFeature = transactionalEventPlanFeature(event)
  if (planFeature) {
    const { requireBusinessOwnerPlanFeature } = await import('@/lib/plans/plan-gates')
    const gate = await requireBusinessOwnerPlanFeature(businessId, planFeature, 'update')
    if ('error' in gate) return { error: gate.error }
  }

  const column = transactionalEventColumn(event)
  const supabase = await integrationScopedDb()
  const { error } = await supabase
    .from('businesses')
    .update({ [column]: enabled })
    .eq('id', businessId)

  if (error) return { error: 'Não foi possível salvar.' }

  revalidateNotificationPaths()
  return { success: true }
}

export async function setTransactionalPatientFailureAlertEnabled(
  enabled: boolean,
): Promise<{ error?: string } | { success: true }> {
  const resolved = await resolveIntegrationBusinessId('b_integration_notifications')
  if ('error' in resolved) return { error: resolved.error }
  const businessId = resolved.businessId

  const gate = await requireAnyTransactionalPlanFeature(businessId)
  if ('error' in gate) return { error: gate.error }

  const supabase = await integrationScopedDb()
  const { error } = await supabase
    .from('businesses')
    .update({ whatsapp_notify_patient_failure_enabled: enabled })
    .eq('id', businessId)

  if (error) return { error: 'Não foi possível salvar.' }

  revalidateNotificationPaths()
  return { success: true }
}
