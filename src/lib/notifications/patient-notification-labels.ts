const PATIENT_NOTIFICATION_EVENT_LABELS: Record<string, string> = {
  booking_submitted: 'Pedido de agendamento enviado',
  booking_accepted: 'Agendamento confirmado',
  booking_cancelled: 'Agendamento cancelado',
  booking_rescheduled: 'Agendamento reagendado',
  booking_reminder_24h: 'Lembrete automático — 24h antes',
  booking_reminder_near: 'Lembrete automático — antes da consulta',
  booking_reminder: 'Lembrete de consulta',
  return_reminder_due: 'Retorno pós-consulta',
}

export function patientNotificationEventLabel(webhookEvent: string): string {
  return PATIENT_NOTIFICATION_EVENT_LABELS[webhookEvent] ?? 'Aviso WhatsApp'
}

export function patientNotificationStatusDetail(
  status: string,
  errorMessage: string | null,
): string | null {
  if (status === 'success') return null
  if (status === 'skipped') return errorMessage?.trim() || 'Envio não realizado.'
  if (status === 'error') return errorMessage?.trim() || 'Falha no envio.'
  return null
}
