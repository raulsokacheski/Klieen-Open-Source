-- Objetivo: remover delegação opcional (linked_self_manage_*) — só o dono edita agenda/serviços/prontuário.
-- Escopo: business_professionals, professional_schedules, professional_services, professional_schedule_overrides; trigger linked.
-- RLS: policies de mutação por vinculado removidas
-- GRANTs: nenhum

DROP POLICY IF EXISTS "Linked professional: manage own schedule" ON public.professional_schedules;
DROP POLICY IF EXISTS "Linked professional: manage own services" ON public.professional_services;
DROP POLICY IF EXISTS "Linked professional: update prontuario prefs when allowed" ON public.business_professionals;
DROP POLICY IF EXISTS "Linked professional: update fortnight anchor when agenda allowed" ON public.business_professionals;
DROP POLICY IF EXISTS "Linked professional: manage own schedule overrides" ON public.professional_schedule_overrides;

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
      OR NEW.prontuario_schema_ids IS DISTINCT FROM OLD.prontuario_schema_ids
      OR NEW.fortnight_anchor_date IS DISTINCT FROM OLD.fortnight_anchor_date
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

ALTER TABLE public.business_professionals
  DROP COLUMN IF EXISTS linked_self_manage_agenda,
  DROP COLUMN IF EXISTS linked_self_manage_services,
  DROP COLUMN IF EXISTS linked_self_manage_prontuario;
