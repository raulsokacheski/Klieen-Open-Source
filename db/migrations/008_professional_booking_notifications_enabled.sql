-- ── 008_professional_booking_notifications_enabled.sql ──────────────────────

-- Toggle por profissional: quando false, nenhuma notificação WhatsApp de agendamento
-- (paciente nem profissional) é enviada para pedidos vinculados a este profissional.
-- Somente o dono do estabelecimento pode alterar (trigger restringe profissional vinculado).

ALTER TABLE public.business_professionals
  ADD COLUMN IF NOT EXISTS booking_notifications_enabled boolean NOT NULL DEFAULT true;

COMMENT ON COLUMN public.business_professionals.booking_notifications_enabled IS
  'Quando false, pedidos deste profissional não disparam WhatsApp para paciente nem profissional.';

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
    THEN
      RAISE EXCEPTION 'linked_professional_update_restricted';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;
