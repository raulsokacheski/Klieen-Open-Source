-- Objetivo: Apertar GRANTs de authenticated em user_push_devices (sem REFERENCES/TRIGGER/TRUNCATE).
-- Escopo: public.user_push_devices
-- RLS: ok
-- GRANTs: REVOKE ALL FROM authenticated; SELECT/INSERT/UPDATE/DELETE apenas

REVOKE ALL ON TABLE public.user_push_devices FROM authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.user_push_devices TO authenticated;
