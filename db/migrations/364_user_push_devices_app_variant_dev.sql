-- Objetivo: Alinhar app_variant com flavors do app mobile (dev/local/prod).
-- Escopo: public.user_push_devices
-- RLS: ok (sem mudança de policies)
-- GRANTs: nenhum

ALTER TABLE public.user_push_devices
  DROP CONSTRAINT IF EXISTS user_push_devices_app_variant_check;

ALTER TABLE public.user_push_devices
  ADD CONSTRAINT user_push_devices_app_variant_check
  CHECK (app_variant IN ('local', 'internal', 'dev', 'prod'));
