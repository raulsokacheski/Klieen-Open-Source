-- Objetivo: templates WhatsApp usam {{location_maps_or_address}} (link Maps se houver; senão endereço).
-- Escopo: global_booking_notification_templates, business_default_booking_notification_templates,
--         business_booking_notification_templates
-- RLS: sem alteração
-- GRANTs: nenhum

-- Substitui placeholder antigo em todos os templates já gravados.
UPDATE public.global_booking_notification_templates
SET body_template = replace(body_template, '{{location_address_formatted}}', '{{location_maps_or_address}}'),
    updated_at = now()
WHERE body_template LIKE '%{{location_address_formatted}}%';

UPDATE public.business_default_booking_notification_templates
SET body_template = replace(body_template, '{{location_address_formatted}}', '{{location_maps_or_address}}'),
    updated_at = now()
WHERE body_template LIKE '%{{location_address_formatted}}%';

UPDATE public.business_booking_notification_templates
SET body_template = replace(body_template, '{{location_address_formatted}}', '{{location_maps_or_address}}'),
    updated_at = now()
WHERE body_template LIKE '%{{location_address_formatted}}%';

-- Confirmação / pedido recebido (paciente): inclui linha de Maps/endereço se o seed ainda só tinha o nome.
UPDATE public.global_booking_notification_templates
SET body_template = replace(
      body_template,
      E'📍 {{location_name}}',
      E'📍 {{location_name}}\n{{location_maps_or_address}}'
    ),
    updated_at = now()
WHERE audience = 'patient'
  AND event IN ('booking_submitted', 'booking_accepted')
  AND body_template LIKE '%📍 {{location_name}}%'
  AND body_template NOT LIKE '%{{location_maps_or_address}}%'
  AND body_template NOT LIKE '%{{location_address_formatted}}%'
  AND body_template NOT LIKE '%{{location_maps_url}}%';

UPDATE public.business_default_booking_notification_templates
SET body_template = replace(
      body_template,
      E'📍 {{location_name}}',
      E'📍 {{location_name}}\n{{location_maps_or_address}}'
    ),
    updated_at = now()
WHERE audience = 'patient'
  AND event IN ('booking_submitted', 'booking_accepted')
  AND body_template LIKE '%📍 {{location_name}}%'
  AND body_template NOT LIKE '%{{location_maps_or_address}}%'
  AND body_template NOT LIKE '%{{location_address_formatted}}%'
  AND body_template NOT LIKE '%{{location_maps_url}}%';
