import type { BookingTemplateAudience } from '@/lib/notifications/booking-template-defaults'

/** Descrição amigável de cada mensagem (evento + destinatário) para listagens no dashboard. */
const TEMPLATE_AUDIENCE_DESC: Record<string, string> = {
  'booking_submitted::patient':
    'Confirma ao paciente que o pedido foi recebido, com serviço, data, horário e local.',
  'booking_submitted::professional':
    'Notifica o profissional sobre um novo pedido de agendamento.',
  'booking_submitted::professional_on_patient_failure':
    'Alerta o profissional quando a mensagem ao paciente não pôde ser enviada.',

  'booking_accepted::patient':
    'Informa ao paciente que o horário foi confirmado.',
  'booking_accepted::professional':
    'Avisa o profissional que um pedido foi confirmado.',
  'booking_accepted::professional_on_patient_failure':
    'Alerta o profissional quando a confirmação não chegou ao paciente.',

  'booking_cancelled::patient':
    'Informa ao paciente que o agendamento foi cancelado.',
  'booking_cancelled::professional':
    'Avisa o profissional sobre um cancelamento.',
  'booking_cancelled::professional_on_patient_failure':
    'Alerta o profissional quando o cancelamento não pôde ser enviado ao paciente.',

  'booking_rescheduled::patient':
    'Informa ao paciente o novo horário e mostra a data anterior.',
  'booking_rescheduled::professional':
    'Avisa o profissional sobre a alteração de data ou horário.',
  'booking_rescheduled::professional_on_patient_failure':
    'Alerta o profissional quando o reagendamento não pôde ser enviado ao paciente.',

  'booking_reminder_24h::patient':
    'Lembrete automático enviado cerca de 24 horas antes da consulta.',
  'booking_reminder_near::patient':
    'Lembrete automático enviado minutos antes da consulta.',
  'booking_reminder::patient':
    'Lembrete enviado manualmente pelo painel antes da consulta.',

  'professional_agenda_preview::professional':
    'Resumo diário com quantidade e horários dos atendimentos de amanhã.',

  'return_reminder_due::patient':
    'Convida o paciente a reagendar após o prazo de retorno pós-consulta.',
}

export function getBookingTemplateAudienceDescription(
  event: string,
  audience: BookingTemplateAudience | string,
): string {
  return (
    TEMPLATE_AUDIENCE_DESC[`${event}::${audience}`] ??
    'Mensagem automática enviada por WhatsApp neste evento.'
  )
}
