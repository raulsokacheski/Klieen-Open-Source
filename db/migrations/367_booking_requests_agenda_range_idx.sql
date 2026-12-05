-- Objetivo: acelerar SELECT da agenda (business_id + preferred_date + status ativos + professional_id).
-- Escopo: índice parcial em booking_requests alinhado a getBookingRequestsInDateRange.
-- RLS: ok (índice apenas)
-- GRANTs: nenhum

CREATE INDEX IF NOT EXISTS booking_requests_agenda_range_idx
  ON public.booking_requests (business_id, preferred_date, professional_id)
  WHERE preferred_date IS NOT NULL
    AND status IN ('pending', 'contacted', 'scheduled', 'done', 'late');
