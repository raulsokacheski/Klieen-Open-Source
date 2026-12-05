import type { BookingNotificationEvent } from '@/lib/notifications/booking-payload'

export type BookingTemplateAudience = 'patient' | 'professional' | 'professional_on_patient_failure'
export type BookingTemplateEvent =
  | BookingNotificationEvent
  | 'booking_reminder'
  | 'booking_reminder_24h'
  | 'booking_reminder_near'
  | 'professional_agenda_preview'
  | 'return_reminder_due'

export type BookingTemplateSeedRow = {
  event: BookingTemplateEvent
  audience: BookingTemplateAudience
  body_template: string
}

/**
 * Seeds do template "Global KLIEEN" — usados no envio pela instância oficial KLIEEN
 * (quando o negócio não conectou o WhatsApp próprio). Servem de fallback em código
 * caso a tabela `global_booking_notification_templates` esteja vazia.
 */
export const KLIEEN_OFFICIAL_TEMPLATE_SEED_ROWS: BookingTemplateSeedRow[] = [
  {
    event: 'booking_submitted',
    audience: 'patient',
    body_template:
      '🏥 *{{business_name}}*\n\n📬 *Pedido enviado*\n\nOlá {{patient_name}}! 👋\n\nRecebemos seu pedido:\n🩺 {{service_name}}\n📅 {{preferred_date}} · 🕐 {{preferred_time}}\n📍 {{location_name}}\n{{location_maps_or_address}}\n\nEm breve confirmaremos por aqui.',
  },
  {
    event: 'booking_submitted',
    audience: 'professional',
    body_template:
      '🏥 *{{business_name}}*\n\n📋 *Novo pedido de agendamento*\n\n👤 {{patient_name}} · 📞 {{patient_phone}}\n🩺 {{service_name}}\n📅 {{preferred_date}} {{preferred_time}}\n📍 {{location_name}}\n\nRef.: {{booking_request_id}}',
  },
  {
    event: 'booking_submitted',
    audience: 'professional_on_patient_failure',
    body_template:
      '🏥 *{{business_name}}*\n\n⚠️ *Falha ao enviar WhatsApp para paciente*\n\nPaciente: {{patient_name}}\nMotivo: {{delivery_error}}\n\nRef.: {{booking_request_id}}',
  },
  {
    event: 'booking_accepted',
    audience: 'patient',
    body_template:
      '🏥 *{{business_name}}*\n\n✅ *Agendamento confirmado*\n\nOlá {{patient_name}}!\nSeu horário foi confirmado:\n🩺 {{service_name}}\n📅 {{preferred_date}} · 🕐 {{preferred_time}}\n📍 {{location_name}}\n{{location_maps_or_address}}',
  },
  {
    event: 'booking_accepted',
    audience: 'professional',
    body_template:
      '🏥 *{{business_name}}*\n\n✅ *Pedido confirmado*\n\n👤 {{patient_name}} · 📞 {{patient_phone}}\n🩺 {{service_name}}\n📅 {{preferred_date}} {{preferred_time}}\n📍 {{location_name}}',
  },
  {
    event: 'booking_accepted',
    audience: 'professional_on_patient_failure',
    body_template:
      '🏥 *{{business_name}}*\n\n⚠️ *Falha ao notificar paciente (confirmação)*\n\nPaciente: {{patient_name}}\nMotivo: {{delivery_error}}\n\nRef.: {{booking_request_id}}',
  },
  {
    event: 'booking_cancelled',
    audience: 'patient',
    body_template:
      '🏥 *{{business_name}}*\n\n❌ *Agendamento cancelado*\n\nOlá {{patient_name}},\nseu agendamento foi cancelado.\n📅 {{preferred_date}} · 🕐 {{preferred_time}}\n🩺 {{service_name}}',
  },
  {
    event: 'booking_cancelled',
    audience: 'professional',
    body_template:
      '🏥 *{{business_name}}*\n\n❌ *Pedido cancelado*\n\n👤 {{patient_name}} · 📞 {{patient_phone}}\n🩺 {{service_name}}\n📅 {{preferred_date}} {{preferred_time}}',
  },
  {
    event: 'booking_cancelled',
    audience: 'professional_on_patient_failure',
    body_template:
      '🏥 *{{business_name}}*\n\n⚠️ *Falha ao notificar paciente (cancelamento)*\n\nPaciente: {{patient_name}}\nMotivo: {{delivery_error}}\n\nRef.: {{booking_request_id}}',
  },
  {
    event: 'booking_rescheduled',
    audience: 'patient',
    body_template:
      '🏥 *{{business_name}}*\n\n🔁 *Agendamento reagendado*\n\nOlá {{patient_name}}!\nNovo horário:\n📅 {{new_preferred_date}} · 🕐 {{new_preferred_time}}\n\nAntes: {{previous_preferred_date}} {{previous_preferred_time}}',
  },
  {
    event: 'booking_rescheduled',
    audience: 'professional',
    body_template:
      '🏥 *{{business_name}}*\n\n🔁 *Pedido reagendado*\n\n👤 {{patient_name}} · 📞 {{patient_phone}}\n🩺 {{service_name}}\nAntes: {{previous_preferred_date}} {{previous_preferred_time}}\nAgora: {{new_preferred_date}} {{new_preferred_time}}',
  },
  {
    event: 'booking_rescheduled',
    audience: 'professional_on_patient_failure',
    body_template:
      '🏥 *{{business_name}}*\n\n⚠️ *Falha ao notificar paciente (reagendamento)*\n\nPaciente: {{patient_name}}\nMotivo: {{delivery_error}}\n\nRef.: {{booking_request_id}}',
  },
  {
    event: 'booking_reminder',
    audience: 'patient',
    body_template:
      '🏥 *{{business_name}}*\n\n🔔 *Lembrete do seu horário*\n\nOlá {{patient_name}}!\n\nSó reforçando seu agendamento:\n🩺 {{service_name}}\n👤 {{professional_name}}\n📅 {{preferred_date}} · 🕐 {{preferred_time}}\n📍 {{location_name}}\n{{location_maps_or_address}}\n\n*Vai conseguir comparecer?* Responda confirmando — sua resposta nos ajuda a organizar o atendimento.\n\nTe esperamos! 🙂',
  },
  {
    event: 'booking_reminder_24h',
    audience: 'patient',
    body_template:
      '🏥 *{{business_name}}*\n\n📅 *Sua consulta é amanhã*\n\nOlá {{patient_name}}! 👋\n\nPassando para lembrar do seu horário:\n🩺 {{service_name}}\n👤 {{professional_name}}\n📅 {{preferred_date}} · 🕐 {{preferred_time}}\n📍 {{location_name}}\n{{location_maps_or_address}}\n\n*Contamos com você amanhã.* Sua presença faz toda a diferença no seu cuidado.\n\nPor favor, *responda esta mensagem* confirmando que virá — e chegue com alguns minutos de antecedência. Estamos te esperando! 🙂',
  },
  {
    event: 'booking_reminder_near',
    audience: 'patient',
    body_template:
      '🏥 *{{business_name}}*\n\n⏰ *Faltam {{minutes_before_label}} para sua consulta*\n\nOlá {{patient_name}}!\n\nJá estamos te esperando:\n🩺 {{service_name}}\n👤 {{professional_name}}\n📅 {{preferred_date}} · 🕐 {{preferred_time}}\n📍 {{location_name}}\n{{location_maps_or_address}}\n\n*Confirme que está a caminho* respondendo esta mensagem.\n\nAté já — vamos cuidar de você com carinho! 💙',
  },
  {
    event: 'professional_agenda_preview',
    audience: 'professional',
    body_template:
      '📅 *Sua agenda de amanhã*\n\nOlá {{professional_name}}!\n\nAmanhã, {{target_date_label}}, você tem *{{appointment_count_label}}*, com horários das {{time_ranges_label}}.\n\nBoa preparação! 🙂',
  },
  {
    event: 'return_reminder_due',
    audience: 'patient',
    body_template:
      '🏥 *{{business_name}}*\n\n👋 Olá {{patient_name}}!\n\nJá faz *{{period_label}}* desde seu último atendimento com {{professional_name}}.\n\nQue tal agendar uma nova revisão? Estamos à disposição para cuidar da sua saúde visual.\n\n📅 Agende por aqui: {{public_booking_url}}',
  },
]

/**
 * Seeds do template "Global do Cliente" — padrão usado quando o negócio conecta o
 * WhatsApp próprio e ainda não personalizou. Tom de clínica/negócio, sem branding KLIEEN.
 * Servem de fallback em código caso `business_default_booking_notification_templates`
 * esteja vazia. Mantém paridade com a migration 353.
 */
export const BUSINESS_DEFAULT_BOOKING_TEMPLATE_SEED_ROWS: BookingTemplateSeedRow[] = [
  {
    event: 'booking_submitted',
    audience: 'patient',
    body_template:
      '🏥 *{{business_name}}*\n\n📬 *Recebemos seu pedido*\n\nOlá {{patient_name}}! 👋\n\nSeu pedido de agendamento chegou até nós:\n🩺 {{service_name}}\n📅 {{preferred_date}} · 🕐 {{preferred_time}}\n📍 {{location_name}}\n{{location_maps_or_address}}\n\nEm breve retornamos com a confirmação. 🙂',
  },
  {
    event: 'booking_submitted',
    audience: 'professional',
    body_template:
      '🏥 *{{business_name}}*\n\n📋 *Novo pedido de agendamento*\n\n👤 {{patient_name}} · 📞 {{patient_phone}}\n🩺 {{service_name}}\n📅 {{preferred_date}} {{preferred_time}}\n📍 {{location_name}}\n\nRef.: {{booking_request_id}}',
  },
  {
    event: 'booking_submitted',
    audience: 'professional_on_patient_failure',
    body_template:
      '🏥 *{{business_name}}*\n\n⚠️ *Falha ao enviar WhatsApp para o paciente*\n\nPaciente: {{patient_name}}\nMotivo: {{delivery_error}}\n\nRef.: {{booking_request_id}}',
  },
  {
    event: 'booking_accepted',
    audience: 'patient',
    body_template:
      '🏥 *{{business_name}}*\n\n✅ *Agendamento confirmado*\n\nOlá {{patient_name}}!\nSeu horário está confirmado:\n🩺 {{service_name}}\n📅 {{preferred_date}} · 🕐 {{preferred_time}}\n📍 {{location_name}}\n{{location_maps_or_address}}\n\nAté lá! 🙂',
  },
  {
    event: 'booking_accepted',
    audience: 'professional',
    body_template:
      '🏥 *{{business_name}}*\n\n✅ *Pedido confirmado*\n\n👤 {{patient_name}} · 📞 {{patient_phone}}\n🩺 {{service_name}}\n📅 {{preferred_date}} {{preferred_time}}\n📍 {{location_name}}',
  },
  {
    event: 'booking_accepted',
    audience: 'professional_on_patient_failure',
    body_template:
      '🏥 *{{business_name}}*\n\n⚠️ *Falha ao notificar o paciente (confirmação)*\n\nPaciente: {{patient_name}}\nMotivo: {{delivery_error}}\n\nRef.: {{booking_request_id}}',
  },
  {
    event: 'booking_cancelled',
    audience: 'patient',
    body_template:
      '🏥 *{{business_name}}*\n\n❌ *Agendamento cancelado*\n\nOlá {{patient_name}},\nseu agendamento foi cancelado.\n📅 {{preferred_date}} · 🕐 {{preferred_time}}\n🩺 {{service_name}}\n\nSe precisar, estamos à disposição para remarcar. 💙',
  },
  {
    event: 'booking_cancelled',
    audience: 'professional',
    body_template:
      '🏥 *{{business_name}}*\n\n❌ *Pedido cancelado*\n\n👤 {{patient_name}} · 📞 {{patient_phone}}\n🩺 {{service_name}}\n📅 {{preferred_date}} {{preferred_time}}',
  },
  {
    event: 'booking_cancelled',
    audience: 'professional_on_patient_failure',
    body_template:
      '🏥 *{{business_name}}*\n\n⚠️ *Falha ao notificar o paciente (cancelamento)*\n\nPaciente: {{patient_name}}\nMotivo: {{delivery_error}}\n\nRef.: {{booking_request_id}}',
  },
  {
    event: 'booking_rescheduled',
    audience: 'patient',
    body_template:
      '🏥 *{{business_name}}*\n\n🔁 *Agendamento remarcado*\n\nOlá {{patient_name}}!\nNovo horário:\n📅 {{new_preferred_date}} · 🕐 {{new_preferred_time}}\n\nAntes: {{previous_preferred_date}} {{previous_preferred_time}}',
  },
  {
    event: 'booking_rescheduled',
    audience: 'professional',
    body_template:
      '🏥 *{{business_name}}*\n\n🔁 *Pedido remarcado*\n\n👤 {{patient_name}} · 📞 {{patient_phone}}\n🩺 {{service_name}}\nAntes: {{previous_preferred_date}} {{previous_preferred_time}}\nAgora: {{new_preferred_date}} {{new_preferred_time}}',
  },
  {
    event: 'booking_rescheduled',
    audience: 'professional_on_patient_failure',
    body_template:
      '🏥 *{{business_name}}*\n\n⚠️ *Falha ao notificar o paciente (remarcação)*\n\nPaciente: {{patient_name}}\nMotivo: {{delivery_error}}\n\nRef.: {{booking_request_id}}',
  },
  {
    event: 'booking_reminder',
    audience: 'patient',
    body_template:
      '🏥 *{{business_name}}*\n\n🔔 *Lembrete do seu horário*\n\nOlá {{patient_name}}!\n\nSó reforçando seu agendamento:\n🩺 {{service_name}}\n👤 {{professional_name}}\n📅 {{preferred_date}} · 🕐 {{preferred_time}}\n📍 {{location_name}}\n{{location_maps_or_address}}\n\n*Vai conseguir comparecer?* Responda confirmando — sua resposta nos ajuda a organizar o atendimento.\n\nTe esperamos! 🙂',
  },
  {
    event: 'booking_reminder_24h',
    audience: 'patient',
    body_template:
      '🏥 *{{business_name}}*\n\n📅 *Sua consulta é amanhã*\n\nOlá {{patient_name}}! 👋\n\nPassando para lembrar do seu horário:\n🩺 {{service_name}}\n👤 {{professional_name}}\n📅 {{preferred_date}} · 🕐 {{preferred_time}}\n📍 {{location_name}}\n{{location_maps_or_address}}\n\n*Contamos com você amanhã.* Por favor, *responda esta mensagem* confirmando que virá. Estamos te esperando! 🙂',
  },
  {
    event: 'booking_reminder_near',
    audience: 'patient',
    body_template:
      '🏥 *{{business_name}}*\n\n⏰ *Faltam {{minutes_before_label}} para sua consulta*\n\nOlá {{patient_name}}!\n\nJá estamos te esperando:\n🩺 {{service_name}}\n👤 {{professional_name}}\n📅 {{preferred_date}} · 🕐 {{preferred_time}}\n📍 {{location_name}}\n{{location_maps_or_address}}\n\n*Confirme que está a caminho* respondendo esta mensagem. Até já! 💙',
  },
  {
    event: 'professional_agenda_preview',
    audience: 'professional',
    body_template:
      '📅 *Sua agenda de amanhã*\n\nOlá {{professional_name}}!\n\nAmanhã, {{target_date_label}}, você tem *{{appointment_count_label}}*, com horários das {{time_ranges_label}}.\n\nBoa preparação! 🙂',
  },
  {
    event: 'return_reminder_due',
    audience: 'patient',
    body_template:
      '🏥 *{{business_name}}*\n\n👋 Olá {{patient_name}}!\n\nJá faz *{{period_label}}* desde seu último atendimento com {{professional_name}}.\n\nQue tal agendar uma nova revisão? Estamos à disposição para cuidar da sua saúde visual.\n\n📅 Agende por aqui: {{public_booking_url}}',
  },
]
