-- Um serviço pode estar vinculado a várias unidades sem duplicar linhas em business_services.

CREATE TABLE IF NOT EXISTS public.business_service_locations (
  service_id uuid NOT NULL REFERENCES public.business_services(id) ON DELETE CASCADE,
  location_id uuid NOT NULL REFERENCES public.business_locations(id) ON DELETE CASCADE,
  PRIMARY KEY (service_id, location_id)
);

CREATE INDEX IF NOT EXISTS business_service_locations_location_idx
  ON public.business_service_locations (location_id);

COMMENT ON TABLE public.business_service_locations IS
  'Unidades onde o serviço está disponível. Vazio = todas as unidades (global).';

-- Retrocompat: location_id único vira vínculos na junction.
INSERT INTO public.business_service_locations (service_id, location_id)
SELECT id, location_id
FROM public.business_services
WHERE location_id IS NOT NULL
ON CONFLICT DO NOTHING;

UPDATE public.business_services
SET location_id = NULL
WHERE location_id IS NOT NULL;

ALTER TABLE public.business_service_locations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owner: full access on service locations"
  ON public.business_service_locations
  FOR ALL
  USING (
    EXISTS (
      SELECT 1
      FROM public.business_services bs
      JOIN public.businesses b ON b.id = bs.business_id
      WHERE bs.id = service_id AND b.user_id = auth.uid()
    )
  );

CREATE POLICY "Public: read active service locations"
  ON public.business_service_locations
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1
      FROM public.business_services bs
      WHERE bs.id = service_id AND bs.is_active = true
    )
  );

GRANT ALL ON TABLE public.business_service_locations TO anon;
GRANT ALL ON TABLE public.business_service_locations TO authenticated;
GRANT ALL ON TABLE public.business_service_locations TO service_role;

COMMENT ON COLUMN public.business_services.location_id IS
  'Legado — preferir business_service_locations. Mantido null após migração 022.';
