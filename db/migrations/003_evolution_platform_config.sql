-- Configuração da Evolution API no singleton da plataforma (painel admin).
-- Segurança: RLS deny-all permanece; acesso somente via service role.

ALTER TABLE public.klieen_official_evolution
  ADD COLUMN IF NOT EXISTS managed_base_url text,
  ADD COLUMN IF NOT EXISTS managed_global_api_key text,
  ADD COLUMN IF NOT EXISTS official_instance_name text NOT NULL DEFAULT 'klieen-oficial';

COMMENT ON TABLE public.klieen_official_evolution IS
  'Configuração da Evolution API da plataforma (singleton id=1): URL, API key global, instância oficial e telefone da sessão conectada.';

COMMENT ON COLUMN public.klieen_official_evolution.managed_base_url IS
  'URL base do servidor Evolution (sem barra final). Configurável no painel admin.';

COMMENT ON COLUMN public.klieen_official_evolution.managed_global_api_key IS
  'Chave mestra da Evolution API. Somente leitura/escrita via service role.';

COMMENT ON COLUMN public.klieen_official_evolution.official_instance_name IS
  'Nome da instância oficial KLIEEN usada quando o consultório não conecta WhatsApp próprio.';
