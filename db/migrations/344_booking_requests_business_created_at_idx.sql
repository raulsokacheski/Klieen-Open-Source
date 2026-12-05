-- Objetivo: acelerar listagens de booking_requests por negócio ordenadas por created_at
-- Escopo: índice em booking_requests (business_id, created_at DESC)
-- RLS: ok (índice apenas)
-- GRANTs: nenhum

CREATE INDEX IF NOT EXISTS booking_requests_business_created_at_desc_idx
  ON public.booking_requests (business_id, created_at DESC);
