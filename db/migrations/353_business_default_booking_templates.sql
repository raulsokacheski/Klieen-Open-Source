-- Objetivo: criar tabela de templates "Global do Cliente" (padrao quando o negocio conecta o WhatsApp proprio)
-- Escopo: nova tabela business_default_booking_notification_templates; comentario da global KLIEEN
-- RLS: policies deny anon/authenticated (admin-only via service_role, igual global_booking_notification_templates)
-- GRANTs: apenas service_role (tabela de config global interna; sem grant para authenticated/anon)

CREATE TABLE IF NOT EXISTS public.business_default_booking_notification_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event text NOT NULL,
  audience text NOT NULL,
  body_template text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT business_default_booking_notification_templates_event_audience_key
    UNIQUE (event, audience),
  CONSTRAINT business_default_booking_notification_templates_audience_check
    CHECK (audience = ANY (ARRAY['patient'::text, 'professional'::text, 'professional_on_patient_failure'::text])),
  CONSTRAINT business_default_booking_notification_templates_event_check
    CHECK (event = ANY (ARRAY[
      'booking_submitted'::text,
      'booking_accepted'::text,
      'booking_cancelled'::text,
      'booking_rescheduled'::text,
      'booking_reminder'::text,
      'booking_reminder_24h'::text,
      'booking_reminder_near'::text,
      'professional_agenda_preview'::text,
      'return_reminder_due'::text
    ]))
);

COMMENT ON TABLE public.business_default_booking_notification_templates IS
  'Templates globais padrao usados quando o negocio conecta o WhatsApp proprio (antes de personalizar). Editados so por admin full_access no app.';

CREATE INDEX IF NOT EXISTS idx_business_default_booking_notification_templates_event
  ON public.business_default_booking_notification_templates USING btree (event);

DROP TRIGGER IF EXISTS trg_business_default_booking_notification_templates_updated_at
  ON public.business_default_booking_notification_templates;
CREATE TRIGGER trg_business_default_booking_notification_templates_updated_at
  BEFORE UPDATE ON public.business_default_booking_notification_templates
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.business_default_booking_notification_templates ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "business_default_booking_notification_templates_deny_anon"
  ON public.business_default_booking_notification_templates;
DROP POLICY IF EXISTS "business_default_booking_notification_templates_deny_authenticated"
  ON public.business_default_booking_notification_templates;
CREATE POLICY "business_default_booking_notification_templates_deny_anon"
  ON public.business_default_booking_notification_templates
  FOR ALL TO anon USING (false) WITH CHECK (false);
CREATE POLICY "business_default_booking_notification_templates_deny_authenticated"
  ON public.business_default_booking_notification_templates
  FOR ALL TO authenticated USING (false) WITH CHECK (false);

GRANT ALL ON TABLE public.business_default_booking_notification_templates TO service_role;

-- Deixa explicito o escopo da global existente (WhatsApp oficial KLIEEN)
COMMENT ON TABLE public.global_booking_notification_templates IS
  'Templates globais usados no envio pela instancia oficial KLIEEN (WhatsApp proprio do negocio inativo). Editados so por admin full_access no app.';

-- Seeds iniciais (tom de clinica/negocio, sem branding KLIEEN). O app faz upsert idempotente do restante.
INSERT INTO public.business_default_booking_notification_templates (event, audience, body_template)
VALUES
  (
    'booking_submitted', 'patient',
    E'🏥 *{{business_name}}*\n\n📬 *Recebemos seu pedido*\n\nOlá {{patient_name}}! 👋\n\nSeu pedido de agendamento chegou até nós:\n🩺 {{service_name}}\n📅 {{preferred_date}} · 🕐 {{preferred_time}}\n📍 {{location_name}}\n\nEm breve retornamos com a confirmação. 🙂'
  ),
  (
    'booking_submitted', 'professional',
    E'🏥 *{{business_name}}*\n\n📋 *Novo pedido de agendamento*\n\n👤 {{patient_name}} · 📞 {{patient_phone}}\n🩺 {{service_name}}\n📅 {{preferred_date}} {{preferred_time}}\n📍 {{location_name}}\n\nRef.: {{booking_request_id}}'
  ),
  (
    'booking_submitted', 'professional_on_patient_failure',
    E'🏥 *{{business_name}}*\n\n⚠️ *Falha ao enviar WhatsApp para o paciente*\n\nPaciente: {{patient_name}}\nMotivo: {{delivery_error}}\n\nRef.: {{booking_request_id}}'
  ),
  (
    'booking_accepted', 'patient',
    E'🏥 *{{business_name}}*\n\n✅ *Agendamento confirmado*\n\nOlá {{patient_name}}!\nSeu horário está confirmado:\n🩺 {{service_name}}\n📅 {{preferred_date}} · 🕐 {{preferred_time}}\n📍 {{location_name}}\n\nAté lá! 🙂'
  ),
  (
    'booking_accepted', 'professional',
    E'🏥 *{{business_name}}*\n\n✅ *Pedido confirmado*\n\n👤 {{patient_name}} · 📞 {{patient_phone}}\n🩺 {{service_name}}\n📅 {{preferred_date}} {{preferred_time}}\n📍 {{location_name}}'
  ),
  (
    'booking_accepted', 'professional_on_patient_failure',
    E'🏥 *{{business_name}}*\n\n⚠️ *Falha ao notificar o paciente (confirmação)*\n\nPaciente: {{patient_name}}\nMotivo: {{delivery_error}}\n\nRef.: {{booking_request_id}}'
  ),
  (
    'booking_cancelled', 'patient',
    E'🏥 *{{business_name}}*\n\n❌ *Agendamento cancelado*\n\nOlá {{patient_name}},\nseu agendamento foi cancelado.\n📅 {{preferred_date}} · 🕐 {{preferred_time}}\n🩺 {{service_name}}\n\nSe precisar, estamos à disposição para remarcar. 💙'
  ),
  (
    'booking_cancelled', 'professional',
    E'🏥 *{{business_name}}*\n\n❌ *Pedido cancelado*\n\n👤 {{patient_name}} · 📞 {{patient_phone}}\n🩺 {{service_name}}\n📅 {{preferred_date}} {{preferred_time}}'
  ),
  (
    'booking_cancelled', 'professional_on_patient_failure',
    E'🏥 *{{business_name}}*\n\n⚠️ *Falha ao notificar o paciente (cancelamento)*\n\nPaciente: {{patient_name}}\nMotivo: {{delivery_error}}\n\nRef.: {{booking_request_id}}'
  ),
  (
    'booking_rescheduled', 'patient',
    E'🏥 *{{business_name}}*\n\n🔁 *Agendamento remarcado*\n\nOlá {{patient_name}}!\nNovo horário:\n📅 {{new_preferred_date}} · 🕐 {{new_preferred_time}}\n\nAntes: {{previous_preferred_date}} {{previous_preferred_time}}'
  ),
  (
    'booking_rescheduled', 'professional',
    E'🏥 *{{business_name}}*\n\n🔁 *Pedido remarcado*\n\n👤 {{patient_name}} · 📞 {{patient_phone}}\n🩺 {{service_name}}\nAntes: {{previous_preferred_date}} {{previous_preferred_time}}\nAgora: {{new_preferred_date}} {{new_preferred_time}}'
  ),
  (
    'booking_rescheduled', 'professional_on_patient_failure',
    E'🏥 *{{business_name}}*\n\n⚠️ *Falha ao notificar o paciente (remarcação)*\n\nPaciente: {{patient_name}}\nMotivo: {{delivery_error}}\n\nRef.: {{booking_request_id}}'
  ),
  (
    'booking_reminder', 'patient',
    E'🏥 *{{business_name}}*\n\n🔔 *Lembrete do seu horário*\n\nOlá {{patient_name}}!\n\nSó reforçando seu agendamento:\n🩺 {{service_name}}\n👤 {{professional_name}}\n📅 {{preferred_date}} · 🕐 {{preferred_time}}\n📍 {{location_name}}\n{{location_address_formatted}}\n\n*Vai conseguir comparecer?* Responda confirmando — sua resposta nos ajuda a organizar o atendimento.\n\nTe esperamos! 🙂'
  ),
  (
    'booking_reminder_24h', 'patient',
    E'🏥 *{{business_name}}*\n\n📅 *Sua consulta é amanhã*\n\nOlá {{patient_name}}! 👋\n\nPassando para lembrar do seu horário:\n🩺 {{service_name}}\n👤 {{professional_name}}\n📅 {{preferred_date}} · 🕐 {{preferred_time}}\n📍 {{location_name}}\n{{location_address_formatted}}\n\n*Contamos com você amanhã.* Por favor, *responda esta mensagem* confirmando que virá. Estamos te esperando! 🙂'
  ),
  (
    'booking_reminder_near', 'patient',
    E'🏥 *{{business_name}}*\n\n⏰ *Faltam {{minutes_before_label}} para sua consulta*\n\nOlá {{patient_name}}!\n\nJá estamos te esperando:\n🩺 {{service_name}}\n👤 {{professional_name}}\n📅 {{preferred_date}} · 🕐 {{preferred_time}}\n📍 {{location_name}}\n{{location_address_formatted}}\n\n*Confirme que está a caminho* respondendo esta mensagem. Até já! 💙'
  ),
  (
    'professional_agenda_preview', 'professional',
    E'📅 *Sua agenda de amanhã*\n\nOlá {{professional_name}}!\n\nAmanhã, {{target_date_label}}, você tem *{{appointment_count_label}}*, com horários das {{time_ranges_label}}.\n\nBoa preparação! 🙂'
  ),
  (
    'return_reminder_due', 'patient',
    E'🏥 *{{business_name}}*\n\n👋 Olá {{patient_name}}!\n\nJá faz *{{period_label}}* desde seu último atendimento com {{professional_name}}.\n\nQue tal agendar uma nova revisão? Estamos à disposição para cuidar da sua saúde visual.\n\n📅 Agende por aqui: {{public_booking_url}}'
  )
ON CONFLICT (event, audience) DO NOTHING;
