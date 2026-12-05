-- Objetivo: arquivar profissionais com atendimentos concluídos em vez de apagar o registro
-- Escopo: business_professionals.deleted_at
-- RLS: ok (políticas existentes; arquivados ficam is_active = false e fora do agendamento público)
-- GRANTs: nenhum

ALTER TABLE public.business_professionals
  ADD COLUMN IF NOT EXISTS deleted_at timestamptz NULL;

COMMENT ON COLUMN public.business_professionals.deleted_at IS
  'Preenchido ao excluir profissional que já teve atendimentos concluídos; preserva vínculo em booking_requests e permite consulta somente leitura pelo dono.';

CREATE INDEX IF NOT EXISTS business_professionals_active_business_idx
  ON public.business_professionals (business_id, sort_order, name)
  WHERE deleted_at IS NULL;
