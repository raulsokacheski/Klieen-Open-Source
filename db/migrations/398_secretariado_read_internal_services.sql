-- Objetivo: secretariado e profissional vinculado leem serviços da agenda interna
--           (show_on_public_page = false), ocultos pela policy pública da 396.
-- Escopo: business_services e business_service_locations (SELECT)
-- RLS: policies de leitura interna adicionadas; policy pública da vitrine permanece
-- GRANTs: nenhum

DROP POLICY IF EXISTS "Internal staff: read business services" ON public.business_services;

CREATE POLICY "Internal staff: read business services"
  ON public.business_services
  FOR SELECT
  USING (
    public.secretariado_is_active_in_business(business_services.business_id)
    OR EXISTS (
      SELECT 1
      FROM public.business_professionals bp
      WHERE bp.business_id = business_services.business_id
        AND bp.linked_user_id = auth.uid()
        AND bp.is_active = true
        AND bp.deleted_at IS NULL
        AND bp.professional_type IS DISTINCT FROM 'temp'
    )
  );

DROP POLICY IF EXISTS "Internal staff: read service locations" ON public.business_service_locations;

CREATE POLICY "Internal staff: read service locations"
  ON public.business_service_locations
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1
      FROM public.business_services bs
      WHERE bs.id = business_service_locations.service_id
        AND (
          public.secretariado_is_active_in_business(bs.business_id)
          OR EXISTS (
            SELECT 1
            FROM public.business_professionals bp
            WHERE bp.business_id = bs.business_id
              AND bp.linked_user_id = auth.uid()
              AND bp.is_active = true
              AND bp.deleted_at IS NULL
              AND bp.professional_type IS DISTINCT FROM 'temp'
          )
        )
    )
  );
