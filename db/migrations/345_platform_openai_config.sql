-- Objetivo: configuração singleton da integração OpenAI (painel admin /admin/integracao/ia)
-- Escopo: tabela public.platform_openai_config
-- RLS: ativa, deny-all para anon/authenticated — acesso somente via service_role
-- GRANTs: SELECT, INSERT, UPDATE apenas service_role

CREATE TABLE IF NOT EXISTS public.platform_openai_config (
  id smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  api_key text NOT NULL DEFAULT '',
  model text NOT NULL DEFAULT 'gpt-4o-mini',
  enabled boolean NOT NULL DEFAULT false,
  max_output_tokens int NOT NULL DEFAULT 3000,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL
);

ALTER TABLE public.platform_openai_config ENABLE ROW LEVEL SECURITY;

CREATE POLICY "platform_openai_config: deny all"
  ON public.platform_openai_config
  FOR ALL
  TO anon, authenticated
  USING (false)
  WITH CHECK (false);

GRANT SELECT, INSERT, UPDATE ON TABLE public.platform_openai_config TO service_role;

COMMENT ON TABLE public.platform_openai_config IS
  'Configuração OpenAI da plataforma (singleton id=1). Chave somente via service role.';

INSERT INTO public.platform_openai_config (id, api_key, model, enabled)
VALUES (1, '', 'gpt-4o-mini', false)
ON CONFLICT (id) DO NOTHING;
