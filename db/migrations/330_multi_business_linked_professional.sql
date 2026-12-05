-- Objetivo: permitir que a mesma conta auth seja profissional vinculado (linked ou temp/secretariado)
--           em múltiplos negócios, com no máximo um vínculo por negócio.
-- Escopo: business_professionals (índice), caller_is_temp_professional*, policies RLS de secretariado
-- RLS: policies temp passam a ser por business_id (evita bloquear médico vinculado em B por ser temp em A)
-- GRANTs: nenhum

-- ── 1. Unique: um linked_user_id por negócio (não mais global) ───────────────

DROP INDEX IF EXISTS public.professionals_linked_user_unique;

CREATE UNIQUE INDEX IF NOT EXISTS professionals_linked_user_per_business_unique
  ON public.business_professionals (business_id, linked_user_id)
  WHERE linked_user_id IS NOT NULL;

-- ── 2. Helpers RLS escopados por negócio ─────────────────────────────────────

CREATE OR REPLACE FUNCTION public.caller_is_temp_professional_for_business(p_business_id uuid)
  RETURNS boolean
  LANGUAGE sql
  STABLE
  SECURITY DEFINER
  SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.business_professionals
    WHERE linked_user_id = auth.uid()
      AND business_id = p_business_id
      AND professional_type = 'temp'
      AND is_active = true
      AND (
        temp_access_expires_at IS NULL
        OR temp_access_expires_at > now()
      )
  )
$$;

CREATE OR REPLACE FUNCTION public.caller_is_temp_professional_for_professional(p_professional_id uuid)
  RETURNS boolean
  LANGUAGE sql
  STABLE
  SECURITY DEFINER
  SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.business_professionals bp_target
    INNER JOIN public.business_professionals bp_temp
      ON bp_temp.business_id = bp_target.business_id
    WHERE bp_target.id = p_professional_id
      AND bp_temp.linked_user_id = auth.uid()
      AND bp_temp.professional_type = 'temp'
      AND bp_temp.is_active = true
      AND (
        bp_temp.temp_access_expires_at IS NULL
        OR bp_temp.temp_access_expires_at > now()
      )
  )
$$;

COMMENT ON FUNCTION public.caller_is_temp_professional_for_business(uuid) IS
  'True se auth.uid() é secretariado (temp) ativo e não expirado no negócio informado.';

COMMENT ON FUNCTION public.caller_is_temp_professional_for_professional(uuid) IS
  'True se auth.uid() é secretariado (temp) ativo no mesmo negócio do profissional informado.';

-- Mantém compatibilidade: temp em qualquer negócio (usado só onde não há business_id na linha).
CREATE OR REPLACE FUNCTION public.caller_is_temp_professional()
  RETURNS boolean
  LANGUAGE sql
  STABLE
  SECURITY DEFINER
  SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.business_professionals
    WHERE linked_user_id = auth.uid()
      AND professional_type = 'temp'
      AND is_active = true
      AND (
        temp_access_expires_at IS NULL
        OR temp_access_expires_at > now()
      )
  )
$$;

-- ── 3. booking_requests: expiração e secretariado por negócio ────────────────

DROP POLICY IF EXISTS "Temp professional: block if expired" ON public.booking_requests;
CREATE POLICY "Temp professional: block if expired"
  ON public.booking_requests
  AS RESTRICTIVE
  USING (
    NOT EXISTS (
      SELECT 1
      FROM public.business_professionals
      WHERE linked_user_id = auth.uid()
        AND business_id = booking_requests.business_id
        AND professional_type = 'temp'
        AND temp_access_expires_at IS NOT NULL
        AND temp_access_expires_at <= now()
    )
  );

DROP POLICY IF EXISTS "Secretariado: bookings only allowed locations" ON public.booking_requests;
CREATE POLICY "Secretariado: bookings only allowed locations"
  ON public.booking_requests
  AS RESTRICTIVE
  FOR SELECT
  USING (
    NOT public.caller_is_temp_professional_for_business(booking_requests.business_id)
    OR booking_requests.location_id IS NULL
    OR EXISTS (
      SELECT 1
      FROM public.professional_agenda_location_access pala
      INNER JOIN public.business_professionals bp ON bp.id = pala.professional_id
      WHERE bp.linked_user_id = auth.uid()
        AND bp.business_id = booking_requests.business_id
        AND bp.professional_type = 'temp'
        AND bp.is_active = true
        AND pala.location_id = booking_requests.location_id
    )
  );

DROP POLICY IF EXISTS "Secretariado: update bookings only allowed locations" ON public.booking_requests;
CREATE POLICY "Secretariado: update bookings only allowed locations"
  ON public.booking_requests
  AS RESTRICTIVE
  FOR UPDATE
  USING (
    NOT public.caller_is_temp_professional_for_business(booking_requests.business_id)
    OR booking_requests.location_id IS NULL
    OR EXISTS (
      SELECT 1
      FROM public.professional_agenda_location_access pala
      INNER JOIN public.business_professionals bp ON bp.id = pala.professional_id
      WHERE bp.linked_user_id = auth.uid()
        AND bp.business_id = booking_requests.business_id
        AND bp.professional_type = 'temp'
        AND bp.is_active = true
        AND pala.location_id = booking_requests.location_id
    )
  );

-- ── 4. Dados clínicos / pacientes (business_id na linha) ───────────────────

DROP POLICY IF EXISTS "Temp professional: no manual patient access" ON public.manual_patients;
CREATE POLICY "Temp professional: no manual patient access"
  ON public.manual_patients
  AS RESTRICTIVE
  USING (NOT public.caller_is_temp_professional_for_business(business_id));

DROP POLICY IF EXISTS "Temp professional: no patient note access" ON public.patient_notes;
CREATE POLICY "Temp professional: no patient note access"
  ON public.patient_notes
  AS RESTRICTIVE
  USING (NOT public.caller_is_temp_professional_for_business(business_id));

DROP POLICY IF EXISTS "Temp professional: no patient file access" ON public.patient_files;
CREATE POLICY "Temp professional: no patient file access"
  ON public.patient_files
  AS RESTRICTIVE
  USING (NOT public.caller_is_temp_professional_for_business(business_id));

DROP POLICY IF EXISTS "Temp professional: no patient prontuario access" ON public.patient_prontuarios;
CREATE POLICY "Temp professional: no patient prontuario access"
  ON public.patient_prontuarios
  AS RESTRICTIVE
  USING (NOT public.caller_is_temp_professional_for_business(business_id));

DROP POLICY IF EXISTS "Temp professional: no booking consent access" ON public.booking_data_consents;
CREATE POLICY "Temp professional: no booking consent access"
  ON public.booking_data_consents
  AS RESTRICTIVE
  USING (NOT public.caller_is_temp_professional_for_business(business_id));

DROP POLICY IF EXISTS "Temp professional: no schema access" ON public.prontuario_schemas;
CREATE POLICY "Temp professional: no schema access"
  ON public.prontuario_schemas
  AS RESTRICTIVE
  USING (NOT public.caller_is_temp_professional_for_business(business_id));

DROP POLICY IF EXISTS "Temp professional: no schema module access" ON public.prontuario_schema_modules;
CREATE POLICY "Temp professional: no schema module access"
  ON public.prontuario_schema_modules
  AS RESTRICTIVE
  USING (
    NOT public.caller_is_temp_professional_for_business(
      (SELECT ps.business_id FROM public.prontuario_schemas ps WHERE ps.id = schema_id)
    )
  );

DROP POLICY IF EXISTS "Temp professional: no schema field access" ON public.prontuario_schema_fields;
CREATE POLICY "Temp professional: no schema field access"
  ON public.prontuario_schema_fields
  AS RESTRICTIVE
  USING (
    NOT public.caller_is_temp_professional_for_business(
      (
        SELECT ps.business_id
        FROM public.prontuario_schema_modules psm
        INNER JOIN public.prontuario_schemas ps ON ps.id = psm.schema_id
        WHERE psm.id = module_id
      )
    )
  );

DROP POLICY IF EXISTS "Temp professional: no manual notification access" ON public.patient_manual_notifications;
CREATE POLICY "Temp professional: no manual notification access"
  ON public.patient_manual_notifications
  AS RESTRICTIVE
  USING (NOT public.caller_is_temp_professional_for_business(business_id));

-- Prontuário (business_id via patient_prontuarios)

DROP POLICY IF EXISTS "Temp professional: no prontuario evolucao access" ON public.prontuario_evolucao_entries;
CREATE POLICY "Temp professional: no prontuario evolucao access"
  ON public.prontuario_evolucao_entries
  AS RESTRICTIVE
  USING (
    NOT public.caller_is_temp_professional_for_business(
      (SELECT pp.business_id FROM public.patient_prontuarios pp WHERE pp.id = prontuario_id)
    )
  );

DROP POLICY IF EXISTS "Temp professional: no prontuario module data access" ON public.prontuario_module_data;
CREATE POLICY "Temp professional: no prontuario module data access"
  ON public.prontuario_module_data
  AS RESTRICTIVE
  USING (
    NOT public.caller_is_temp_professional_for_business(
      (SELECT pp.business_id FROM public.patient_prontuarios pp WHERE pp.id = prontuario_id)
    )
  );

DROP POLICY IF EXISTS "Temp professional: no prontuario note access" ON public.prontuario_note_entries;
CREATE POLICY "Temp professional: no prontuario note access"
  ON public.prontuario_note_entries
  AS RESTRICTIVE
  USING (
    NOT public.caller_is_temp_professional_for_business(
      (SELECT pp.business_id FROM public.patient_prontuarios pp WHERE pp.id = prontuario_id)
    )
  );

DROP POLICY IF EXISTS "Temp professional: no prontuario file access" ON public.prontuario_file_entries;
CREATE POLICY "Temp professional: no prontuario file access"
  ON public.prontuario_file_entries
  AS RESTRICTIVE
  USING (
    NOT public.caller_is_temp_professional_for_business(
      (SELECT pp.business_id FROM public.patient_prontuarios pp WHERE pp.id = prontuario_id)
    )
  );

-- ── 5. Agenda recorrente / serviços (via professional_id) ──────────────────

DROP POLICY IF EXISTS "Temp professional: no schedule insert" ON public.professional_schedules;
CREATE POLICY "Temp professional: no schedule insert"
  ON public.professional_schedules
  AS RESTRICTIVE
  FOR INSERT
  WITH CHECK (NOT public.caller_is_temp_professional_for_professional(professional_id));

DROP POLICY IF EXISTS "Temp professional: no schedule update" ON public.professional_schedules;
CREATE POLICY "Temp professional: no schedule update"
  ON public.professional_schedules
  AS RESTRICTIVE
  FOR UPDATE
  USING (NOT public.caller_is_temp_professional_for_professional(professional_id))
  WITH CHECK (NOT public.caller_is_temp_professional_for_professional(professional_id));

DROP POLICY IF EXISTS "Temp professional: no schedule delete" ON public.professional_schedules;
CREATE POLICY "Temp professional: no schedule delete"
  ON public.professional_schedules
  AS RESTRICTIVE
  FOR DELETE
  USING (NOT public.caller_is_temp_professional_for_professional(professional_id));

DROP POLICY IF EXISTS "Temp professional: no service insert" ON public.professional_services;
CREATE POLICY "Temp professional: no service insert"
  ON public.professional_services
  AS RESTRICTIVE
  FOR INSERT
  WITH CHECK (NOT public.caller_is_temp_professional_for_professional(professional_id));

DROP POLICY IF EXISTS "Temp professional: no service update" ON public.professional_services;
CREATE POLICY "Temp professional: no service update"
  ON public.professional_services
  AS RESTRICTIVE
  FOR UPDATE
  USING (NOT public.caller_is_temp_professional_for_professional(professional_id))
  WITH CHECK (NOT public.caller_is_temp_professional_for_professional(professional_id));

DROP POLICY IF EXISTS "Temp professional: no service delete" ON public.professional_services;
CREATE POLICY "Temp professional: no service delete"
  ON public.professional_services
  AS RESTRICTIVE
  FOR DELETE
  USING (NOT public.caller_is_temp_professional_for_professional(professional_id));

-- ── 6. Overrides temporários ─────────────────────────────────────────────────

DROP POLICY IF EXISTS "Temp professional: no schedule override insert" ON public.professional_schedule_overrides;
CREATE POLICY "Temp professional: no schedule override insert"
  ON public.professional_schedule_overrides
  AS RESTRICTIVE
  FOR INSERT
  WITH CHECK (NOT public.caller_is_temp_professional_for_business(business_id));

DROP POLICY IF EXISTS "Temp professional: no schedule override update" ON public.professional_schedule_overrides;
CREATE POLICY "Temp professional: no schedule override update"
  ON public.professional_schedule_overrides
  AS RESTRICTIVE
  FOR UPDATE
  USING (NOT public.caller_is_temp_professional_for_business(business_id))
  WITH CHECK (NOT public.caller_is_temp_professional_for_business(business_id));

DROP POLICY IF EXISTS "Temp professional: no schedule override delete" ON public.professional_schedule_overrides;
CREATE POLICY "Temp professional: no schedule override delete"
  ON public.professional_schedule_overrides
  AS RESTRICTIVE
  FOR DELETE
  USING (NOT public.caller_is_temp_professional_for_business(business_id));
