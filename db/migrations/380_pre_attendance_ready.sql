-- Objetivo: fase pré-atendimento pronto + controller de sessão (handoff / Assumir)
-- Escopo: booking_requests.pre_attendance_ready_at, session_controller_user_id, session_controller_at
-- RLS: ok (colunas adicionais; policies existentes em booking_requests)
-- GRANTs: nenhum

ALTER TABLE public.booking_requests
  ADD COLUMN IF NOT EXISTS pre_attendance_ready_at timestamptz;

ALTER TABLE public.booking_requests
  ADD COLUMN IF NOT EXISTS session_controller_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE public.booking_requests
  ADD COLUMN IF NOT EXISTS session_controller_at timestamptz;

COMMENT ON COLUMN public.booking_requests.pre_attendance_ready_at IS
  'Quando preenchido (e sessão pausada), o pré-atendimento foi concluído e aguarda Assumir no consultório.';

COMMENT ON COLUMN public.booking_requests.session_controller_user_id IS
  'Usuário que segura a edição ativa do atendimento (preparação para soft-lock).';

COMMENT ON COLUMN public.booking_requests.session_controller_at IS
  'Último heartbeat / momento em que o controller assumiu a sessão.';
