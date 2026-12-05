-- Marca quando o owner revisou e salvou a unidade na configuração inicial.

ALTER TABLE public.business_locations
  ADD COLUMN IF NOT EXISTS setup_completed_at timestamptz;

COMMENT ON COLUMN public.business_locations.setup_completed_at IS
  'Preenchido quando a unidade principal é salva com dados mínimos na revisão pós-cadastro.';
