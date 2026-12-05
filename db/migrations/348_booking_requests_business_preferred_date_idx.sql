-- Objetivo: acelerar listagens por intervalo de preferred_date (agenda, home, relatórios).
-- Escopo: índice parcial em booking_requests para consultas ativas do dashboard.
-- RLS: ok (índice apenas)
-- GRANTs: nenhum

CREATE INDEX IF NOT EXISTS booking_requests_business_preferred_date_idx
  ON public.booking_requests (business_id, preferred_date DESC)
  WHERE preferred_date IS NOT NULL;
