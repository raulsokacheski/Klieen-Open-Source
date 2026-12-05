-- Per-event master switches for transactional WhatsApp (business level)

ALTER TABLE public.businesses
  ADD COLUMN IF NOT EXISTS whatsapp_notify_submitted_enabled boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS whatsapp_notify_accepted_enabled boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS whatsapp_notify_cancelled_enabled boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS whatsapp_notify_rescheduled_enabled boolean NOT NULL DEFAULT true;

COMMENT ON COLUMN public.businesses.whatsapp_notify_submitted_enabled IS
  'When false, skip WhatsApp for booking_submitted (patient + professional).';

COMMENT ON COLUMN public.businesses.whatsapp_notify_accepted_enabled IS
  'When false, skip WhatsApp for booking_accepted (patient + professional).';

COMMENT ON COLUMN public.businesses.whatsapp_notify_cancelled_enabled IS
  'When false, skip WhatsApp for booking_cancelled (patient + professional).';

COMMENT ON COLUMN public.businesses.whatsapp_notify_rescheduled_enabled IS
  'When false, skip WhatsApp for booking_rescheduled (patient + professional).';
