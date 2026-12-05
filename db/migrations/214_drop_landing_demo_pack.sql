-- Remove coluna legada de pacote demo LP (apply_landing_demo_pack_klieen nunca implementado).

ALTER TABLE public.business_landing_settings
  DROP COLUMN IF EXISTS landing_demo_pack;
