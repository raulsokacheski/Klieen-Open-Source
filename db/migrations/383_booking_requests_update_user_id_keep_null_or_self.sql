-- Objetivo: no UPDATE de booking_requests, o user_id novo pode ser o que a linha
--   já tinha, nulo, ou auth.uid(). Não pode ser o uuid de uma terceira pessoa.
--   O WITH CHECK «user_id IS NULL OR user_id = auth.uid()» quebra o painel: o dono
--   (authenticated) atualiza pedido cujo user_id já é o do paciente, não o do dono.
--   A função é STABLE de propósito. Função STABLE não enxerga a tupla nova do
--   próprio comando, então o SELECT lê o user_id anterior. Se fosse VOLATILE,
--   leria o valor novo e a comparação ficaria sempre verdadeira.
--   A policy é RESTRICTIVE: as permissivas de UPDATE (Owner: full access,
--   Linked professional: update own professional bookings, Secretariado: update
--   bookings in allowed locations) se combinam com OU. Sem o AND restritivo,
--   o dono ainda gravaria o user_id de outra pessoa.
-- Escopo: public.booking_requests (UPDATE);
--   função public.booking_request_user_id_update_allowed(uuid, uuid)
-- RLS: policy RESTRICTIVE de UPDATE para anon e authenticated
-- GRANTs: nenhum

CREATE OR REPLACE FUNCTION public.booking_request_user_id_update_allowed(
  p_id uuid,
  p_new_user_id uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT COALESCE(
    p_new_user_id IS NULL
    OR p_new_user_id = (SELECT auth.uid())
    OR p_new_user_id IS NOT DISTINCT FROM (
      SELECT br.user_id
      FROM public.booking_requests AS br
      WHERE br.id = p_id
    ),
    false
  );
$$;

COMMENT ON FUNCTION public.booking_request_user_id_update_allowed(uuid, uuid) IS
  'UPDATE de booking_requests: true se o user_id novo é nulo, é auth.uid(), ou é o user_id que a linha já tinha. STABLE para ler o valor anterior, não a tupla nova deste UPDATE.';

DROP POLICY IF EXISTS "Update: user_id keep, null, or self" ON public.booking_requests;

CREATE POLICY "Update: user_id keep, null, or self"
  ON public.booking_requests
  AS RESTRICTIVE
  FOR UPDATE
  TO anon, authenticated
  WITH CHECK (
    public.booking_request_user_id_update_allowed(id, user_id)
  );
