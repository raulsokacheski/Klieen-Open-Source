-- Sincroniza business_professionals.linked_user_email quando auth.users.email muda
-- (ex.: confirmação de troca de e-mail em Configurações → Conta).

CREATE OR REPLACE FUNCTION public.sync_professional_linked_email_on_auth_user_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.email IS DISTINCT FROM OLD.email AND NEW.email IS NOT NULL THEN
    UPDATE public.business_professionals
    SET linked_user_email = lower(btrim(NEW.email))
    WHERE linked_user_id = NEW.id;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS sync_professional_linked_email_on_auth_user_update ON auth.users;

CREATE TRIGGER sync_professional_linked_email_on_auth_user_update
  AFTER UPDATE OF email ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_professional_linked_email_on_auth_user_update();
