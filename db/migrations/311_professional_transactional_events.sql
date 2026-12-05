-- Objetivo: toggles transacionais por evento e aviso de falha no nível do profissional.
-- Escopo: business_professionals.transactional_notify_*_enabled; trigger linked professional.
-- RLS: ok
-- GRANTs: nenhum

ALTER TABLE public.business_professionals
  ADD COLUMN IF NOT EXISTS transactional_notify_submitted_enabled boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS transactional_notify_accepted_enabled boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS transactional_notify_cancelled_enabled boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS transactional_notify_rescheduled_enabled boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS transactional_patient_failure_alert_enabled boolean NOT NULL DEFAULT true;

COMMENT ON COLUMN public.business_professionals.transactional_notify_submitted_enabled IS
  'When false, skip transactional WhatsApp for booking_submitted on this professional bookings.';

COMMENT ON COLUMN public.business_professionals.transactional_notify_accepted_enabled IS
  'When false, skip transactional WhatsApp for booking_accepted on this professional bookings.';

COMMENT ON COLUMN public.business_professionals.transactional_notify_cancelled_enabled IS
  'When false, skip transactional WhatsApp for booking_cancelled on this professional bookings.';

COMMENT ON COLUMN public.business_professionals.transactional_notify_rescheduled_enabled IS
  'When false, skip transactional WhatsApp for booking_rescheduled on this professional bookings.';

COMMENT ON COLUMN public.business_professionals.transactional_patient_failure_alert_enabled IS
  'When false, skip professional_on_patient_failure alert for this professional bookings.';

CREATE OR REPLACE FUNCTION public.trg_enforce_linked_professional_row_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP <> 'UPDATE' THEN
    RETURN NEW;
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.businesses b
    WHERE b.id = NEW.business_id AND b.user_id = auth.uid()
  ) THEN
    RETURN NEW;
  END IF;

  IF OLD.linked_user_id IS NOT NULL AND OLD.linked_user_id = auth.uid() THEN
    IF NEW.id IS DISTINCT FROM OLD.id
      OR NEW.business_id IS DISTINCT FROM OLD.business_id
      OR NEW.name IS DISTINCT FROM OLD.name
      OR NEW.specialty IS DISTINCT FROM OLD.specialty
      OR NEW.is_active IS DISTINCT FROM OLD.is_active
      OR NEW.sort_order IS DISTINCT FROM OLD.sort_order
      OR NEW.avatar_url IS DISTINCT FROM OLD.avatar_url
      OR NEW.linked_user_id IS DISTINCT FROM OLD.linked_user_id
      OR NEW.linked_user_email IS DISTINCT FROM OLD.linked_user_email
      OR NEW.professional_type IS DISTINCT FROM OLD.professional_type
      OR NEW.created_at IS DISTINCT FROM OLD.created_at
      OR NEW.profession IS DISTINCT FROM OLD.profession
      OR NEW.practice_areas IS DISTINCT FROM OLD.practice_areas
      OR NEW.practice_areas_search IS DISTINCT FROM OLD.practice_areas_search
      OR NEW.public_description IS DISTINCT FROM OLD.public_description
      OR NEW.linked_self_manage_agenda IS DISTINCT FROM OLD.linked_self_manage_agenda
      OR NEW.linked_self_manage_services IS DISTINCT FROM OLD.linked_self_manage_services
      OR NEW.linked_self_manage_prontuario IS DISTINCT FROM OLD.linked_self_manage_prontuario
      OR NEW.booking_notifications_enabled IS DISTINCT FROM OLD.booking_notifications_enabled
      OR NEW.transactional_patient_enabled IS DISTINCT FROM OLD.transactional_patient_enabled
      OR NEW.transactional_professional_enabled IS DISTINCT FROM OLD.transactional_professional_enabled
      OR NEW.transactional_notify_submitted_enabled IS DISTINCT FROM OLD.transactional_notify_submitted_enabled
      OR NEW.transactional_notify_accepted_enabled IS DISTINCT FROM OLD.transactional_notify_accepted_enabled
      OR NEW.transactional_notify_cancelled_enabled IS DISTINCT FROM OLD.transactional_notify_cancelled_enabled
      OR NEW.transactional_notify_rescheduled_enabled IS DISTINCT FROM OLD.transactional_notify_rescheduled_enabled
      OR NEW.transactional_patient_failure_alert_enabled IS DISTINCT FROM OLD.transactional_patient_failure_alert_enabled
    THEN
      RAISE EXCEPTION 'linked_professional_update_restricted';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;
