-- Objetivo: no INSERT de booking_requests, anon só pode user_id nulo;
--   authenticated pode user_id nulo ou igual a auth.uid(), e não pode user_id de outra pessoa.
--   Horário interno do dono ou do profissional (user_id nulo) continua permitido.
--   Pedido anônimo (user_id nulo) e POST autenticado com o próprio id continuam permitidos.
--   A checagem «authenticated ⇒ user_id = auth.uid()» quebraria o painel, porque o dono
--   insere como authenticated com user_id nulo. Por isso nulo permanece válido.
--   A regra é RESTRICTIVE: as policies permissivas de INSERT se combinam com OU
--   (Public: insert booking, Owner: full access, Linked professional: insert bookings,
--   Secretariado: insert bookings in allowed locations). Sem o AND restritivo, o dono
--   ainda gravaria o user_id de outra pessoa pela policy Owner: full access.
-- Escopo: public.booking_requests (INSERT)
-- RLS: policy RESTRICTIVE de INSERT para anon e authenticated
-- GRANTs: nenhum (a tabela já tem os grants; RLS é o limite)

DROP POLICY IF EXISTS "Insert: user_id self or null" ON public.booking_requests;

CREATE POLICY "Insert: user_id self or null"
  ON public.booking_requests
  AS RESTRICTIVE
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    (current_user = 'anon' AND user_id IS NULL)
    OR (
      current_user = 'authenticated'
      AND (
        user_id IS NULL
        OR user_id = (SELECT auth.uid())
      )
    )
  );
