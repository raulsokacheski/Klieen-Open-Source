-- Objetivo: Histórico de pushes FCM manuais enviados pelo painel admin.
-- Escopo: public.admin_push_broadcasts
-- RLS: ativo; deny ALL para anon e authenticated (só service_role)
-- GRANTs: nenhum para authenticated/anon; GRANT ALL para service_role

CREATE TABLE IF NOT EXISTS public.admin_push_broadcasts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sent_by_admin_id uuid REFERENCES public.admin_users (id) ON DELETE SET NULL,
  sent_by_user_id uuid REFERENCES auth.users (id) ON DELETE SET NULL,
  sent_by_email text,
  title text NOT NULL,
  body text NOT NULL,
  route text NOT NULL DEFAULT '/p/dashboard',
  mode text NOT NULL
    CHECK (mode IN ('selected', 'all_with_devices')),
  app_variant text NOT NULL DEFAULT 'prod',
  targeted_users integer NOT NULL DEFAULT 0
    CHECK (targeted_users >= 0),
  delivered integer NOT NULL DEFAULT 0
    CHECK (delivered >= 0),
  recipient_emails text[] NOT NULL DEFAULT '{}'::text[],
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS admin_push_broadcasts_created_at_idx
  ON public.admin_push_broadcasts (created_at DESC);

ALTER TABLE public.admin_push_broadcasts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS admin_push_broadcasts_deny_anon ON public.admin_push_broadcasts;
CREATE POLICY admin_push_broadcasts_deny_anon
  ON public.admin_push_broadcasts
  FOR ALL
  TO anon
  USING (false)
  WITH CHECK (false);

DROP POLICY IF EXISTS admin_push_broadcasts_deny_authenticated ON public.admin_push_broadcasts;
CREATE POLICY admin_push_broadcasts_deny_authenticated
  ON public.admin_push_broadcasts
  FOR ALL
  TO authenticated
  USING (false)
  WITH CHECK (false);

REVOKE ALL ON TABLE public.admin_push_broadcasts FROM anon;
REVOKE ALL ON TABLE public.admin_push_broadcasts FROM authenticated;
GRANT ALL ON TABLE public.admin_push_broadcasts TO service_role;

COMMENT ON TABLE public.admin_push_broadcasts IS
  'Histórico de envios manuais de push FCM pelo admin (service_role only).';
