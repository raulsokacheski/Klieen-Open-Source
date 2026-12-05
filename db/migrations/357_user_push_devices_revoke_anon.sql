-- Objetivo: Remover GRANTs excessivos de anon em user_push_devices (só authenticated + service_role).
-- Escopo: public.user_push_devices
-- RLS: ok (policies own-user já existentes na 356)
-- GRANTs: REVOKE ALL FROM anon; reafirma authenticated + service_role

REVOKE ALL ON TABLE public.user_push_devices FROM anon;
REVOKE ALL ON TABLE public.user_push_devices FROM PUBLIC;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.user_push_devices TO authenticated;
GRANT ALL ON TABLE public.user_push_devices TO service_role;
