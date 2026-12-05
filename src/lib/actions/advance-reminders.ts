'use server'

import { revalidatePath } from 'next/cache'
import { getUserBusiness } from '@/lib/actions/business'
import { integrationScopedDb, resolveIntegrationBusinessId } from '@/lib/secretariado/access'
import { createAdminClient } from '@/lib/db-client/admin'
import {
  isAdvanceReminderNearMinutes,
  normalizeAdvanceReminderNearMinutes,
  type AdvanceReminderSettings,
} from '@/lib/notifications/advance-reminder-utils'

export async function getAdvanceReminderSettings(): Promise<AdvanceReminderSettings | null> {
  const resolved = await resolveIntegrationBusinessId('b_integration_notifications')
  if ('error' in resolved) return null

  const businessId = resolved.businessId
  const owned = await getUserBusiness()
  let row: {
    advance_reminders_enabled?: boolean | null
    advance_reminder_near_minutes?: number | null
    agenda_preview_enabled?: boolean | null
  } | null = null

  if (owned && owned.id === businessId) {
    row = owned
  } else {
    const admin = createAdminClient()
    const { data } = await admin
      .from('businesses')
      .select('advance_reminders_enabled, advance_reminder_near_minutes, agenda_preview_enabled')
      .eq('id', businessId)
      .maybeSingle()
    row = data
  }

  if (!row) return null

  const near = normalizeAdvanceReminderNearMinutes(row.advance_reminder_near_minutes)

  return {
    advance_reminders_enabled: row.advance_reminders_enabled !== false,
    advance_reminder_near_minutes: near,
    agenda_preview_enabled: row.agenda_preview_enabled !== false,
  }
}

async function integrationMutationBusinessId(): Promise<{ error: string } | { businessId: string }> {
  return resolveIntegrationBusinessId('b_integration_notifications')
}

export async function setAdvanceRemindersEnabled(
  enabled: boolean,
): Promise<{ error?: string } | { success: true }> {
  const resolved = await integrationMutationBusinessId()
  if ('error' in resolved) return { error: resolved.error }
  const businessId = resolved.businessId

  const { requireBusinessOwnerPlanFeature } = await import('@/lib/plans/plan-gates')
  const gate = await requireBusinessOwnerPlanFeature(businessId, 'advance_reminders', 'update')
  if ('error' in gate) return { error: gate.error }

  const supabase = await integrationScopedDb()
  const { error } = await supabase
    .from('businesses')
    .update({ advance_reminders_enabled: enabled })
    .eq('id', businessId)

  if (error) return { error: 'Não foi possível salvar.' }

  revalidatePath('/b/dashboard/integration')
  revalidatePath('/b/dashboard/integration/whatsapp/notificacoes')
  return { success: true }
}

export async function setAdvanceReminderNearMinutes(
  minutes: number,
): Promise<{ error?: string } | { success: true }> {
  const resolved = await integrationMutationBusinessId()
  if ('error' in resolved) return { error: resolved.error }
  const businessId = resolved.businessId

  if (!isAdvanceReminderNearMinutes(minutes)) {
    return { error: 'Antecedência inválida.' }
  }

  const { requireBusinessOwnerPlanFeature } = await import('@/lib/plans/plan-gates')
  const gate = await requireBusinessOwnerPlanFeature(businessId, 'advance_reminders', 'update')
  if ('error' in gate) return { error: gate.error }

  const supabase = await integrationScopedDb()
  const { error } = await supabase
    .from('businesses')
    .update({ advance_reminder_near_minutes: minutes })
    .eq('id', businessId)

  if (error) return { error: 'Não foi possível salvar.' }

  revalidatePath('/b/dashboard/integration')
  revalidatePath('/b/dashboard/integration/whatsapp/notificacoes')
  return { success: true }
}

export async function setAgendaPreviewEnabled(
  enabled: boolean,
): Promise<{ error?: string } | { success: true }> {
  const resolved = await integrationMutationBusinessId()
  if ('error' in resolved) return { error: resolved.error }
  const businessId = resolved.businessId

  const { requireBusinessOwnerPlanFeature } = await import('@/lib/plans/plan-gates')
  const gate = await requireBusinessOwnerPlanFeature(businessId, 'whatsapp_agenda_preview', 'update')
  if ('error' in gate) return { error: gate.error }

  const supabase = await integrationScopedDb()
  const { error } = await supabase
    .from('businesses')
    .update({ agenda_preview_enabled: enabled })
    .eq('id', businessId)

  if (error) return { error: 'Não foi possível salvar.' }

  revalidatePath('/b/dashboard/integration')
  revalidatePath('/b/dashboard/integration/whatsapp/notificacoes')
  return { success: true }
}
