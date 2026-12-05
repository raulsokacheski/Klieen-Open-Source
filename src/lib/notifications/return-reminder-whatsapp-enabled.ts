import 'server-only'

import { createAdminClient } from '@/lib/db-client/admin'
import { resolveEffectiveReturnReminderSettings } from '@/lib/notifications/return-reminder-utils'

/** Cron / servidor: WhatsApp de retorno ativo para o negócio/profissional. */
export async function isReturnReminderWhatsappEnabledForRecall(
  businessId: string,
  professionalId: string | null,
): Promise<boolean> {
  const admin = createAdminClient()
  const { data: business } = await admin
    .from('businesses')
    .select(
      'return_reminders_enabled, return_reminder_whatsapp_enabled, return_reminder_default_interval_months, return_reminder_intervals',
    )
    .eq('id', businessId)
    .maybeSingle()

  if (!business || business.return_reminders_enabled === false) return false

  if (!professionalId) {
    return business.return_reminder_whatsapp_enabled !== false
  }

  const { data: prof } = await admin
    .from('business_professionals')
    .select(
      'return_reminders_enabled, return_reminder_whatsapp_enabled, return_reminder_default_interval_months, return_reminder_intervals',
    )
    .eq('id', professionalId)
    .maybeSingle()

  const effective = resolveEffectiveReturnReminderSettings(business, prof)
  return effective.return_reminders_enabled && effective.return_reminder_whatsapp_enabled
}
