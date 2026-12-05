-- PF: mesma conta pode ter vários negócios com o mesmo CPF.
-- PJ: continua 1 CNPJ = 1 negócio na plataforma.
-- CPF de outra conta continua bloqueado (trigger).

ALTER TABLE public.businesses
  DROP CONSTRAINT IF EXISTS businesses_cnpj_key;

CREATE UNIQUE INDEX IF NOT EXISTS businesses_cnpj_pj_unique
  ON public.businesses (cnpj)
  WHERE legal_person_type = 'pj';

CREATE OR REPLACE FUNCTION public.enforce_business_tax_id_ownership()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.cnpj IS NULL OR btrim(NEW.cnpj) = '' THEN
    RETURN NEW;
  END IF;

  IF NEW.legal_person_type = 'pf' AND length(NEW.cnpj) = 11 THEN
    IF EXISTS (
      SELECT 1
      FROM public.businesses b
      WHERE b.cnpj = NEW.cnpj
        AND b.user_id IS DISTINCT FROM NEW.user_id
        AND b.id IS DISTINCT FROM NEW.id
    ) THEN
      RAISE EXCEPTION 'CPF already registered by another account'
        USING ERRCODE = '23505';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_businesses_tax_id_ownership ON public.businesses;

CREATE TRIGGER trg_businesses_tax_id_ownership
  BEFORE INSERT OR UPDATE OF cnpj, user_id, legal_person_type
  ON public.businesses
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_business_tax_id_ownership();

COMMENT ON INDEX public.businesses_cnpj_pj_unique IS
  'CNPJ (PJ) único na plataforma. CPF (PF) permite vários negócios na mesma conta; outra conta é bloqueada pelo trigger.';
