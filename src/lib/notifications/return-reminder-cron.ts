import 'server-only'

import { createAdminClient } from '@/lib/db-client/admin'
import {
  loadRecallRowForCron,
} from '@/lib/actions/consultation-recalls'
import { sendReturnReminderDueNative } from '@/lib/notifications/booking-channel'
import { isReturnReminderWhatsappEnabledForRecall } from '@/lib/notifications/return-reminder-whatsapp-enabled'
import {
  periodLabelMonths,
  RETURN_REMINDER_DUE_WEBHOOK_EVENT,
} from '@/lib/notifications/return-reminder-utils'
import { buildPublicScheduleUrl } from '@/lib/booking/public-schedule-url'

export type ReturnReminderCronResult = {
  sent: number
  marked_due: number
  skipped: number
  errors: number
}

async function buildReturnReminderPayload(params: {
  recallId: string
  businessId: string
  professionalId: string | null
  patientName: string
  patientPhone: string
  professionalName: string | null
  intervalMonths: number
  dueDate: string
}): Promise<Record<string, unknown>> {
  const admin = createAdminClient()
  const { data: business } = await admin
    .from('businesses')
    .select('name, slug')
    .eq('id', params.businessId)
    .maybeSingle()

  const businessName = String(business?.name ?? 'Estabelecimento')
  const slug = String(business?.slug ?? '')
  const publicBookingUrl = slug ? buildPublicScheduleUrl(slug) : ''

  return {
    webhook_event: RETURN_REMINDER_DUE_WEBHOOK_EVENT,
    business_id: params.businessId,
    business_name: businessName,
    professional_id: params.professionalId,
    professional_name: params.professionalName,
    patient_name: params.patientName,
    patient_phone: params.patientPhone,
    interval_months: params.intervalMonths,
    period_label: periodLabelMonths(params.intervalMonths),
    due_date: params.dueDate,
    public_booking_url: publicBookingUrl,
    booking_request_id: params.recallId,
  }
}

async function markRecallDue(recallId: string): Promise<void> {
  const admin = createAdminClient()
  await admin
    .from('consultation_recalls')
    .update({ status: 'due' })
    .eq('id', recallId)
    .eq('status', 'scheduled')
}

async function markRecallNotified(recallId: string): Promise<void> {
  const admin = createAdminClient()
  await admin
    .from('consultation_recalls')
    .update({ status: 'notified', whatsapp_sent_at: new Date().toISOString() })
    .eq('id', recallId)
}

export async function runSendReturnRemindersCron(): Promise<ReturnReminderCronResult> {
  const admin = createAdminClient()
  const { data: dueRows, error } = await admin.rpc('get_consultation_recalls_due', {
    p_window_days: 0,
  })

  if (error) {
    console.error('[return-reminders]', error.message)
    return { sent: 0, marked_due: 0, skipped: 0, errors: 1 }
  }

  let sent = 0
  let markedDue = 0
  let skipped = 0
  let errors = 0

  for (const due of dueRows ?? []) {
    const recallId = String((due as { recall_id: string }).recall_id)
    const businessId = String((due as { business_id: string }).business_id)
    const professionalId = (due as { professional_id?: string | null }).professional_id ?? null

    const recall = await loadRecallRowForCron(recallId)
    if (!recall || recall.status !== 'scheduled') {
      skipped += 1
      continue
    }

    const whatsappEnabled = await isReturnReminderWhatsappEnabledForRecall(businessId, professionalId)

    if (!whatsappEnabled) {
      await markRecallDue(recallId)
      markedDue += 1
      continue
    }

    const payload = await buildReturnReminderPayload({
      recallId,
      businessId,
      professionalId,
      patientName: recall.patient_name,
      patientPhone: recall.patient_phone,
      professionalName: recall.professional_name,
      intervalMonths: recall.interval_months,
      dueDate: recall.due_date,
    })

    const result = await sendReturnReminderDueNative({
      businessId,
      recallId,
      templateVarsPayload: payload,
    })

    if (result.error) {
      errors += 1
      await markRecallDue(recallId)
      markedDue += 1
    } else if (result.skipped) {
      skipped += 1
      await markRecallDue(recallId)
      markedDue += 1
    } else {
      await markRecallNotified(recallId)
      sent += 1
    }
  }

  return { sent, marked_due: markedDue, skipped, errors }
}
