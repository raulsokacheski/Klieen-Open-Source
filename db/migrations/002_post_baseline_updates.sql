-- ============================================================
-- 002_post_baseline_updates.sql
-- Migração unificada: consolida 002–043 (42 arquivos incrementais).
-- Executar após 001_baseline_schema.sql.
-- SQL idempotente onde possível (IF NOT EXISTS, DROP IF EXISTS).
-- ============================================================

-- ── 002_landing_logo_branding.sql ──────────────────────────────────────────────────────

-- Logo da LP: URL (PNG/SVG) e formato (quadrado ou horizontal).
-- RLS inalterada; leitura pública já existente em business_landing_settings.

ALTER TABLE "public"."business_landing_settings"
  ADD COLUMN IF NOT EXISTS "landing_logo_url" "text",
  ADD COLUMN IF NOT EXISTS "landing_logo_layout" "text" DEFAULT 'square'::"text" NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'business_landing_settings_landing_logo_layout_check'
  ) THEN
    ALTER TABLE "public"."business_landing_settings"
      ADD CONSTRAINT "business_landing_settings_landing_logo_layout_check"
      CHECK (("landing_logo_layout" = ANY (ARRAY['square'::"text", 'horizontal'::"text"])));
  END IF;
END $$;

COMMENT ON COLUMN "public"."business_landing_settings"."landing_logo_url" IS 'Logo da landing (PNG/SVG, URL pública).';
COMMENT ON COLUMN "public"."business_landing_settings"."landing_logo_layout" IS 'square: marca compacta; horizontal: faixa largura variável.';

-- ── 002_security_fixes.sql ──────────────────────────────────────────────────────

-- ============================================================
-- 002_security_fixes.sql
-- Addresses security findings from the 2026-04 review:
--   Schema  Missing columns in support_tickets / messages / attachments
--   H-03    admin_users RLS exposes admin list to all authenticated users
--   H-04    business-assets + support-attachments upload policies too permissive
--   M-03    booking_slots_public view includes cancelled/rejected bookings
--   L-01    support_tickets RLS misses client (non-business) tickets
-- ============================================================


-- ── SCHEMA FIXES ────────────────────────────────────────────────────────────
-- The consolidated 001_baseline_schema.sql was missing several columns that
-- the application layer expects.  These DO-blocks are idempotent and safe to
-- re-run on a database that already has the correct columns.
-- ─────────────────────────────────────────────────────────────────────────────

-- support_tickets: rename the `sender` enum column → `sender_type`
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name   = 'support_tickets'
      AND column_name  = 'sender'
  ) THEN
    ALTER TABLE support_tickets RENAME COLUMN sender TO sender_type;
  END IF;
END $$;

-- support_tickets: add sender_user_id (the auth user who opened the ticket)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name   = 'support_tickets'
      AND column_name  = 'sender_user_id'
  ) THEN
    ALTER TABLE support_tickets
      ADD COLUMN sender_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL;
  END IF;
END $$;

-- support_tickets: add auto-incrementing ticket_number for human-readable IDs
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name   = 'support_tickets'
      AND column_name  = 'ticket_number'
  ) THEN
    CREATE SEQUENCE IF NOT EXISTS support_tickets_ticket_number_seq;
    ALTER TABLE support_tickets
      ADD COLUMN ticket_number bigint DEFAULT nextval('support_tickets_ticket_number_seq');
    ALTER SEQUENCE support_tickets_ticket_number_seq
      OWNED BY support_tickets.ticket_number;
  END IF;
END $$;

-- support_ticket_messages: rename `sender` (uuid) → `sender_user_id`
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name   = 'support_ticket_messages'
      AND column_name  = 'sender'
  ) THEN
    ALTER TABLE support_ticket_messages RENAME COLUMN sender TO sender_user_id;
  END IF;
END $$;

-- support_ticket_attachments: add uploaded_by (the user who uploaded the file)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name   = 'support_ticket_attachments'
      AND column_name  = 'uploaded_by'
  ) THEN
    ALTER TABLE support_ticket_attachments
      ADD COLUMN uploaded_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;
  END IF;
END $$;


-- ── H-03 ────────────────────────────────────────────────────────────────────
-- Restrict SELECT on admin_users to active admins only.
-- Uses the existing SECURITY DEFINER function get_my_admin_role() to avoid
-- a self-referential RLS recursion issue.
-- ─────────────────────────────────────────────────────────────────────────────

DROP POLICY IF EXISTS "Authenticated: view admin users" ON admin_users;
DROP POLICY IF EXISTS "Admin: view admin users" ON admin_users;

CREATE POLICY "Admin: view admin users"
  ON admin_users FOR SELECT
  USING (get_my_admin_role() IS NOT NULL);


-- ── H-04 ────────────────────────────────────────────────────────────────────
-- Scope storage INSERT policies so users can only write to paths they own.
--
-- business-assets path patterns (all call sites):
--   <userId>/avatar-*   <userId>/banner-*         ← ImageUploader
--   services/<bizId>/*                            ← ServicesManager
--   professionals/<bizId>/*                       ← ProfessionalsManager
--
-- support-attachments path pattern:
--   <userId>/<ticketId>/<timestamp>_<filename>    ← TicketList / TicketForm / TicketsClient
-- ─────────────────────────────────────────────────────────────────────────────

-- business-assets: replace the catch-all INSERT policy
DROP POLICY IF EXISTS "Authenticated: upload to business-assets" ON storage.objects;
DROP POLICY IF EXISTS "Owner: upload to own business-assets" ON storage.objects;

CREATE POLICY "Owner: upload to own business-assets"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'business-assets'
    AND (
      -- Profile images: path starts with <userId>/
      LEFT(name, 37) = (auth.uid()::text || '/')
      OR (
        -- Service / professional images: folder[1] ∈ {services, professionals}, folder[2] is an owned biz id
        (storage.foldername(name))[1] IN ('services', 'professionals')
        AND (storage.foldername(name))[2] IN (
          SELECT id::text FROM public.businesses WHERE user_id = auth.uid()
        )
      )
    )
  );

-- support-attachments: replace the catch-all INSERT policy
DROP POLICY IF EXISTS "User: upload support attachments" ON storage.objects;
DROP POLICY IF EXISTS "User: upload own support attachments" ON storage.objects;

CREATE POLICY "User: upload own support attachments"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'support-attachments'
    -- Path must start with the uploader's own user ID
    AND LEFT(name, 37) = (auth.uid()::text || '/')
  );


-- ── M-03 ────────────────────────────────────────────────────────────────────
-- Exclude cancelled and rejected bookings from the public slot view so that
-- freed-up time slots become available again and cannot be used to block
-- a business's calendar via cancel-spam.
-- ─────────────────────────────────────────────────────────────────────────────

CREATE OR REPLACE VIEW booking_slots_public
WITH (security_invoker = true)
AS
SELECT
  id,
  business_id,
  preferred_date,
  preferred_time,
  service_duration_min,
  professional_id,
  location_id
FROM booking_requests
WHERE preferred_time IS NOT NULL
  AND status NOT IN ('cancelled', 'rejected');

GRANT SELECT ON booking_slots_public TO anon, authenticated;


-- ── L-01 ────────────────────────────────────────────────────────────────────
-- Add sender_user_id check to the "User: own tickets" family of policies so
-- that individual (non-business) client tickets are accessible to their
-- creators when business_id IS NULL.
-- ─────────────────────────────────────────────────────────────────────────────

-- support_tickets
DROP POLICY IF EXISTS "User: own tickets" ON support_tickets;

CREATE POLICY "User: own tickets"
  ON support_tickets FOR ALL
  USING (
    sender_user_id = auth.uid()
    OR business_id IN (SELECT id FROM public.businesses WHERE user_id = auth.uid())
  );

-- support_ticket_messages (mirrors the tickets policy)
DROP POLICY IF EXISTS "User: messages on own tickets" ON support_ticket_messages;

CREATE POLICY "User: messages on own tickets"
  ON support_ticket_messages FOR ALL
  USING (
    ticket_id IN (
      SELECT id FROM support_tickets
      WHERE sender_user_id = auth.uid()
         OR business_id IN (SELECT id FROM public.businesses WHERE user_id = auth.uid())
    )
  );

-- support_ticket_attachments (mirrors the tickets policy)
DROP POLICY IF EXISTS "User: attachments on own tickets" ON support_ticket_attachments;

CREATE POLICY "User: attachments on own tickets"
  ON support_ticket_attachments FOR ALL
  USING (
    ticket_id IN (
      SELECT id FROM support_tickets
      WHERE sender_user_id = auth.uid()
         OR business_id IN (SELECT id FROM public.businesses WHERE user_id = auth.uid())
    )
  );

-- ── 003_landing_video_frame_preset.sql ──────────────────────────────────────────────────────

-- Formato do quadro de vídeo na LP (evita depender só de JS/metadados e limita tamanho na tela).

ALTER TABLE "public"."business_landing_videos"
  ADD COLUMN IF NOT EXISTS "frame_preset" "text" DEFAULT '16:9'::"text" NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'business_landing_videos_frame_preset_check'
  ) THEN
    ALTER TABLE "public"."business_landing_videos"
      ADD CONSTRAINT "business_landing_videos_frame_preset_check"
      CHECK (("frame_preset" = ANY (ARRAY[
        '16:9'::"text",
        '4:3'::"text",
        '9:16'::"text",
        '1:1'::"text",
        '21:9'::"text",
        'auto'::"text"
      ])));
  END IF;
END $$;

COMMENT ON COLUMN "public"."business_landing_videos"."frame_preset" IS 'Proporção do quadro na LP: 16:9, 4:3, 9:16, 1:1, 21:9 ou auto (metadados do arquivo).';

-- ── 003_reviews.sql ──────────────────────────────────────────────────────

-- Add reviews toggle to businesses
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS reviews_enabled boolean NOT NULL DEFAULT true;

-- Business reviews table
CREATE TABLE IF NOT EXISTS business_reviews (
  id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id   uuid        NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  user_id       uuid        NOT NULL REFERENCES auth.users(id)  ON DELETE CASCADE,
  reviewer_name text        NOT NULL DEFAULT 'Paciente',
  rating        smallint    NOT NULL CHECK (rating >= 1 AND rating <= 5),
  comment       text,
  created_at    timestamptz NOT NULL DEFAULT NOW(),
  updated_at    timestamptz NOT NULL DEFAULT NOW(),
  UNIQUE (business_id, user_id)
);

ALTER TABLE business_reviews ENABLE ROW LEVEL SECURITY;

-- Anyone can read reviews
DROP POLICY IF EXISTS "business_reviews_public_read" ON business_reviews;
CREATE POLICY "business_reviews_public_read"
  ON business_reviews FOR SELECT
  USING (true);

-- Authenticated users can insert their own review
DROP POLICY IF EXISTS "business_reviews_insert_own" ON business_reviews;
CREATE POLICY "business_reviews_insert_own"
  ON business_reviews FOR INSERT
  WITH CHECK (auth.uid() = user_id);

-- Authenticated users can update their own review
DROP POLICY IF EXISTS "business_reviews_update_own" ON business_reviews;
CREATE POLICY "business_reviews_update_own"
  ON business_reviews FOR UPDATE
  USING  (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Authenticated users can delete their own review
DROP POLICY IF EXISTS "business_reviews_delete_own" ON business_reviews;
CREATE POLICY "business_reviews_delete_own"
  ON business_reviews FOR DELETE
  USING (auth.uid() = user_id);

-- ── 004_landing_video_frame_no_auto.sql ──────────────────────────────────────────────────────

-- Remove preset legado `auto`: valores migrados para 16:9; CHECK sem `auto`.

UPDATE "public"."business_landing_videos"
SET "frame_preset" = '16:9'::"text"
WHERE "frame_preset" = 'auto'::"text";

ALTER TABLE "public"."business_landing_videos"
  DROP CONSTRAINT IF EXISTS "business_landing_videos_frame_preset_check";

ALTER TABLE "public"."business_landing_videos"
  ADD CONSTRAINT "business_landing_videos_frame_preset_check"
  CHECK (("frame_preset" = ANY (ARRAY[
    '16:9'::"text",
    '4:3'::"text",
    '9:16'::"text",
    '1:1'::"text",
    '21:9'::"text"
  ])));

-- ── 004_linked_professional_access.sql ──────────────────────────────────────────────────────

-- ============================================================
-- 004_linked_professional_access.sql
-- Grants linked (connected) professional accounts access to
-- prontuário data and booking consent info for their patients.
-- Without these policies, linked professionals get silently
-- blocked by RLS even though the application layer authorises
-- the request, breaking the professional dashboard.
-- ============================================================

-- ── booking_data_consents ────────────────────────────────────────────────────
-- Linked professionals need to read consent status so that
-- getBookingRequestById can decide whether to expose patient data.

DROP POLICY IF EXISTS "Linked professional: read patient consents" ON booking_data_consents;
CREATE POLICY "Linked professional: read patient consents"
  ON booking_data_consents FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM business_professionals bp
      WHERE bp.business_id = booking_data_consents.business_id
        AND bp.linked_user_id = auth.uid()
        AND EXISTS (
          SELECT 1 FROM booking_requests br
          WHERE br.user_id = booking_data_consents.user_id
            AND br.business_id = booking_data_consents.business_id
            AND br.professional_id = bp.id
        )
    )
  );

-- ── prontuario_schemas ───────────────────────────────────────────────────────
-- Linked professionals must be able to read all schemas in their business
-- so the prontuário rendering layer can build the form templates.

DROP POLICY IF EXISTS "Linked professional: read business schemas" ON prontuario_schemas;
CREATE POLICY "Linked professional: read business schemas"
  ON prontuario_schemas FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM business_professionals
      WHERE business_id = prontuario_schemas.business_id
        AND linked_user_id = auth.uid()
    )
  );

-- ── prontuario_schema_modules ────────────────────────────────────────────────

DROP POLICY IF EXISTS "Linked professional: read schema modules" ON prontuario_schema_modules;
CREATE POLICY "Linked professional: read schema modules"
  ON prontuario_schema_modules FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM prontuario_schemas ps
      JOIN business_professionals bp ON bp.business_id = ps.business_id
      WHERE ps.id = prontuario_schema_modules.schema_id
        AND bp.linked_user_id = auth.uid()
    )
  );

-- ── prontuario_schema_fields ─────────────────────────────────────────────────

DROP POLICY IF EXISTS "Linked professional: read schema fields" ON prontuario_schema_fields;
CREATE POLICY "Linked professional: read schema fields"
  ON prontuario_schema_fields FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM prontuario_schema_modules psm
      JOIN prontuario_schemas ps ON ps.id = psm.schema_id
      JOIN business_professionals bp ON bp.business_id = ps.business_id
      WHERE psm.id = prontuario_schema_fields.module_id
        AND bp.linked_user_id = auth.uid()
    )
  );

-- ── patient_prontuarios ──────────────────────────────────────────────────────
-- Linked professionals can read and write prontuário instances only for
-- patients who have at least one booking assigned to them.

DROP POLICY IF EXISTS "Linked professional: access own patient prontuarios" ON patient_prontuarios;
CREATE POLICY "Linked professional: access own patient prontuarios"
  ON patient_prontuarios FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM business_professionals bp
      WHERE bp.business_id = patient_prontuarios.business_id
        AND bp.linked_user_id = auth.uid()
        AND EXISTS (
          SELECT 1 FROM booking_requests br
          WHERE br.business_id = patient_prontuarios.business_id
            AND br.patient_phone = patient_prontuarios.patient_phone
            AND br.professional_id = bp.id
        )
    )
  );

-- ── prontuario_module_data ───────────────────────────────────────────────────

DROP POLICY IF EXISTS "Linked professional: access own patient module data" ON prontuario_module_data;
CREATE POLICY "Linked professional: access own patient module data"
  ON prontuario_module_data FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM patient_prontuarios pp
      JOIN business_professionals bp ON bp.business_id = pp.business_id
      WHERE pp.id = prontuario_module_data.prontuario_id
        AND bp.linked_user_id = auth.uid()
        AND EXISTS (
          SELECT 1 FROM booking_requests br
          WHERE br.business_id = pp.business_id
            AND br.patient_phone = pp.patient_phone
            AND br.professional_id = bp.id
        )
    )
  );

-- ── prontuario_note_entries ──────────────────────────────────────────────────

DROP POLICY IF EXISTS "Linked professional: access own patient notes" ON prontuario_note_entries;
CREATE POLICY "Linked professional: access own patient notes"
  ON prontuario_note_entries FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM patient_prontuarios pp
      JOIN business_professionals bp ON bp.business_id = pp.business_id
      WHERE pp.id = prontuario_note_entries.prontuario_id
        AND bp.linked_user_id = auth.uid()
        AND EXISTS (
          SELECT 1 FROM booking_requests br
          WHERE br.business_id = pp.business_id
            AND br.patient_phone = pp.patient_phone
            AND br.professional_id = bp.id
        )
    )
  );

-- ── prontuario_file_entries ──────────────────────────────────────────────────

DROP POLICY IF EXISTS "Linked professional: access own patient files" ON prontuario_file_entries;
CREATE POLICY "Linked professional: access own patient files"
  ON prontuario_file_entries FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM patient_prontuarios pp
      JOIN business_professionals bp ON bp.business_id = pp.business_id
      WHERE pp.id = prontuario_file_entries.prontuario_id
        AND bp.linked_user_id = auth.uid()
        AND EXISTS (
          SELECT 1 FROM booking_requests br
          WHERE br.business_id = pp.business_id
            AND br.patient_phone = pp.patient_phone
            AND br.professional_id = bp.id
        )
    )
  );

-- ── prontuario_evolucao_entries ──────────────────────────────────────────────

DROP POLICY IF EXISTS "Linked professional: access own patient evolucao" ON prontuario_evolucao_entries;
CREATE POLICY "Linked professional: access own patient evolucao"
  ON prontuario_evolucao_entries FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM patient_prontuarios pp
      JOIN business_professionals bp ON bp.business_id = pp.business_id
      WHERE pp.id = prontuario_evolucao_entries.prontuario_id
        AND bp.linked_user_id = auth.uid()
        AND EXISTS (
          SELECT 1 FROM booking_requests br
          WHERE br.business_id = pp.business_id
            AND br.patient_phone = pp.patient_phone
            AND br.professional_id = bp.id
        )
    )
  );

-- ── 005_business_professional_private.sql ──────────────────────────────────────────────────────

-- ============================================================
-- 005_business_professional_private.sql
-- Panel-only fields (e.g. phone) — NOT exposed via public RLS on business_professionals.
-- ============================================================

CREATE TABLE IF NOT EXISTS business_professional_private (
  professional_id uuid PRIMARY KEY REFERENCES business_professionals(id) ON DELETE CASCADE,
  phone             text,
  created_at        timestamptz DEFAULT NOW(),
  updated_at        timestamptz DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS business_professional_private_prof_idx
  ON business_professional_private (professional_id);

ALTER TABLE business_professional_private ENABLE ROW LEVEL SECURITY;

-- Owner of the business only (no public/anonymous SELECT)
DROP POLICY IF EXISTS "Owner: manage professional private data" ON business_professional_private;
CREATE POLICY "Owner: manage professional private data"
  ON business_professional_private
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM business_professionals bp
      INNER JOIN businesses b ON b.id = bp.business_id
      WHERE bp.id = professional_id AND b.user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM business_professionals bp
      INNER JOIN businesses b ON b.id = bp.business_id
      WHERE bp.id = professional_id AND b.user_id = auth.uid()
    )
  );

-- ── 005_landing_video_poster.sql ──────────────────────────────────────────────────────

-- Capa (poster) para vídeos enviados ao bucket — exibida no <video poster> antes da reprodução.

ALTER TABLE "public"."business_landing_videos"
  ADD COLUMN IF NOT EXISTS "poster_url" "text";

COMMENT ON COLUMN "public"."business_landing_videos"."poster_url" IS 'URL https da imagem de capa (.webp/.jpg no bucket público); YouTube não usa.';

-- ── 006_professional_public_description.sql ──────────────────────────────────────────────────────

-- Texto opcional exibido ao paciente no perfil público (agendamento online).

ALTER TABLE public.business_professionals
ADD COLUMN IF NOT EXISTS public_description text;

COMMENT ON COLUMN public.business_professionals.public_description IS 'Descrição opcional para a página pública de agendamento (modal Ver perfil).';

-- ── 007_landing_color_overrides.sql ──────────────────────────────────────────────────────

-- Landing: mais paletas e cores opcionais (botões do corpo, fundo/texto do header, CTA Agendar).
-- RLS inalterada; leitura pública já existente em business_landing_settings.

ALTER TABLE "public"."business_landing_settings"
  DROP CONSTRAINT IF EXISTS "business_landing_settings_palette_preset_check";

ALTER TABLE "public"."business_landing_settings"
  ADD CONSTRAINT "business_landing_settings_palette_preset_check"
  CHECK (
    "palette_preset" = ANY (
      ARRAY[
        'teal'::text,
        'musgo'::text,
        'vermelho'::text,
        'dark'::text,
        'bege'::text,
        'azul-marinho'::text,
        'lavanda'::text,
        'coral'::text,
        'grafite'::text,
        'floresta'::text,
        'rosa-po'::text,
        'indigo'::text
      ]
    )
  );

ALTER TABLE "public"."business_landing_settings"
  ADD COLUMN IF NOT EXISTS "lp_button_primary_hex" text,
  ADD COLUMN IF NOT EXISTS "lp_header_bg_hex" text,
  ADD COLUMN IF NOT EXISTS "lp_header_text_hex" text,
  ADD COLUMN IF NOT EXISTS "lp_header_cta_bg_hex" text,
  ADD COLUMN IF NOT EXISTS "lp_header_cta_text_hex" text;

COMMENT ON COLUMN "public"."business_landing_settings"."lp_button_primary_hex" IS 'Opcional: cor dos botões primários da LP (corpo); null = paleta.';
COMMENT ON COLUMN "public"."business_landing_settings"."lp_header_bg_hex" IS 'Opcional: fundo do header; null = superfície da paleta.';
COMMENT ON COLUMN "public"."business_landing_settings"."lp_header_text_hex" IS 'Opcional: texto do header (menu, nome); null = on-surface da paleta.';
COMMENT ON COLUMN "public"."business_landing_settings"."lp_header_cta_bg_hex" IS 'Opcional: fundo do botão Agendar no header; null = primária da paleta.';
COMMENT ON COLUMN "public"."business_landing_settings"."lp_header_cta_text_hex" IS 'Opcional: texto do botão Agendar no header; null = branco.';

-- ── 008_landing_header_cta_animation.sql ──────────────────────────────────────────────────────

-- Landing: animação configurável do botão Agendar no header (destaque + acessibilidade).
-- RLS inalterada.

ALTER TABLE "public"."business_landing_settings"
  ADD COLUMN IF NOT EXISTS "lp_header_cta_animation" text;

UPDATE "public"."business_landing_settings"
SET "lp_header_cta_animation" = 'glow'
WHERE "lp_header_cta_animation" IS NULL;

ALTER TABLE "public"."business_landing_settings"
  ALTER COLUMN "lp_header_cta_animation" SET DEFAULT 'glow';

ALTER TABLE "public"."business_landing_settings"
  ALTER COLUMN "lp_header_cta_animation" SET NOT NULL;

ALTER TABLE "public"."business_landing_settings"
  DROP CONSTRAINT IF EXISTS "business_landing_settings_lp_header_cta_animation_check";

ALTER TABLE "public"."business_landing_settings"
  ADD CONSTRAINT "business_landing_settings_lp_header_cta_animation_check"
  CHECK (
    "lp_header_cta_animation" = ANY (
      ARRAY['none'::text, 'pulse'::text, 'glow'::text, 'bounce'::text, 'wiggle'::text]
    )
  );

COMMENT ON COLUMN "public"."business_landing_settings"."lp_header_cta_animation" IS 'Animação do CTA Agendar no header: none | pulse | glow | bounce | wiggle.';

-- ── 009_lgpd_erase_user_business_data.sql ──────────────────────────────────────────────────────

-- Migration 009: LGPD right-to-erasure function
-- Allows an authenticated user to permanently delete all their data linked to
-- a specific business (booking_requests, booking_data_consents,
-- business_account_connections). Runs SECURITY DEFINER so it can bypass per-table
-- RLS delete policies while still being scoped strictly to auth.uid().

CREATE OR REPLACE FUNCTION erase_user_data_from_business(p_business_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
BEGIN
  -- Require authentication
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  -- Delete all booking requests this user made for that business
  DELETE FROM booking_requests
  WHERE user_id = v_user_id
    AND business_id = p_business_id;

  -- Delete the data-consent record (hard delete — no soft revoke)
  DELETE FROM booking_data_consents
  WHERE user_id = v_user_id
    AND business_id = p_business_id;

  -- Remove any staff / team-member connections
  DELETE FROM business_account_connections
  WHERE invited_user_id = v_user_id
    AND business_id = p_business_id;
END;
$$;

-- Restrict execution: only authenticated users may call this
REVOKE ALL ON FUNCTION erase_user_data_from_business(uuid) FROM PUBLIC;
GRANT  EXECUTE ON FUNCTION erase_user_data_from_business(uuid) TO authenticated;

-- ── 010_location_google_maps_url.sql ──────────────────────────────────────────────────────

-- Migration 010: add google_maps_url to business_locations
-- Stores the optional direct Google Maps business page URL set by the owner.
-- When present, this URL is used as the "Abrir no Maps" link on the public page
-- instead of the auto-generated coordinate/query-based URL.

ALTER TABLE "public"."business_locations"
  ADD COLUMN IF NOT EXISTS google_maps_url text;

COMMENT ON COLUMN "public"."business_locations"."google_maps_url"
  IS 'Optional direct link to the business Google Maps listing (maps.app.goo.gl or google.com/maps/place/…). When set, overrides the auto-generated mapsUrl on the public page.';

-- ── 011_storage_buckets.sql ──────────────────────────────────────────────────────

-- ============================================================
-- 011_storage_buckets.sql
-- Garante buckets do Storage referenciados pelo app (upload de
-- fotos de profissionais, anexos de tickets, prontuários).
-- Sem estes buckets, createSignedUploadUrl / upload falham.
-- ============================================================

INSERT INTO storage.buckets (id, name, public)
VALUES
  ('business-assets', 'business-assets', true),
  ('support-attachments', 'support-attachments', false),
  ('patient-records', 'patient-records', false)
ON CONFLICT (id) DO NOTHING;

-- ── 012_storage_business_assets_select_no_list.sql ──────────────────────────────────────────────────────

-- ============================================================
-- 012_storage_business_assets_select_no_list.sql
-- Advisor: public_bucket_allows_listing (lint 0025)
--
-- Bucket público não precisa de política SELECT ampla em storage.objects
-- para servir ficheiros pela URL pública; essa política permitia
-- listagem de todos os objetos via API (enumeration).
-- Ver: https://supabase.com/docs/guides/storage/security/access-control
-- ============================================================

DROP POLICY IF EXISTS "Public: read business-assets" ON storage.objects;

-- ── 013_rls_deny_anon_authenticated_admin_tables.sql ──────────────────────────────────────────────────────

-- ============================================================
-- 013_rls_deny_anon_authenticated_admin_tables.sql
-- Advisor: RLS enabled no policy (lint 0008)
--
-- Estas tabelas só são usadas no servidor com service_role
-- (createAdminClient), que ignora RLS. Políticas explícitas para
-- anon/authenticated deixam a intenção clara e silenciam o linter.
-- ============================================================

-- admin_audit_logs
DROP POLICY IF EXISTS "admin_audit_logs_deny_anon" ON public.admin_audit_logs;
DROP POLICY IF EXISTS "admin_audit_logs_deny_authenticated" ON public.admin_audit_logs;
CREATE POLICY "admin_audit_logs_deny_anon"
  ON public.admin_audit_logs FOR ALL TO anon USING (false) WITH CHECK (false);
CREATE POLICY "admin_audit_logs_deny_authenticated"
  ON public.admin_audit_logs FOR ALL TO authenticated USING (false) WITH CHECK (false);

-- booking_native_notification_logs
DROP POLICY IF EXISTS "booking_native_notification_logs_deny_anon" ON public.booking_native_notification_logs;
DROP POLICY IF EXISTS "booking_native_notification_logs_deny_authenticated" ON public.booking_native_notification_logs;
CREATE POLICY "booking_native_notification_logs_deny_anon"
  ON public.booking_native_notification_logs FOR ALL TO anon USING (false) WITH CHECK (false);
CREATE POLICY "booking_native_notification_logs_deny_authenticated"
  ON public.booking_native_notification_logs FOR ALL TO authenticated USING (false) WITH CHECK (false);

-- global_booking_notification_templates
DROP POLICY IF EXISTS "global_booking_notification_templates_deny_anon" ON public.global_booking_notification_templates;
DROP POLICY IF EXISTS "global_booking_notification_templates_deny_authenticated" ON public.global_booking_notification_templates;
CREATE POLICY "global_booking_notification_templates_deny_anon"
  ON public.global_booking_notification_templates FOR ALL TO anon USING (false) WITH CHECK (false);
CREATE POLICY "global_booking_notification_templates_deny_authenticated"
  ON public.global_booking_notification_templates FOR ALL TO authenticated USING (false) WITH CHECK (false);

-- ── 014_revoke_anon_execute_internal_rpc.sql ──────────────────────────────────────────────────────

-- ============================================================
-- 014_revoke_anon_execute_internal_rpc.sql
-- Advisors: anon_security_definer_function_executable (lint 0028)
--
-- Remove EXECUTE para o papel `anon` em funções internas que não
-- devem ser chamáveis sem sessão:
--   - mark_late_schedules: só cron (service_role) ou admin autenticado
--   - get_my_admin_role: só políticas RLS / admins autenticados
--
-- Mantém EXECUTE em anon para nearby_businesses e search_businesses —
-- o app chama-as via createMobileClient() (anon) nas rotas /api/v1/.
--
-- set_updated_at continua com EXECUTE para anon (triggers em INSERT/UPDATE).
-- ============================================================

REVOKE EXECUTE ON FUNCTION public.mark_late_schedules() FROM anon;
REVOKE EXECUTE ON FUNCTION public.get_my_admin_role() FROM anon;

-- ── 015_linked_self_manage_agenda_prontuario.sql ──────────────────────────────────────────────────────

-- ============================================================
-- 015 — Permissões de delegação: profissional vinculado pode
-- gerenciar agenda/serviços e prontuário apenas quando o dono liberar.
-- Padrão restritivo (false) para todas as linhas.
-- Reforço RLS em professional_* + UPDATE limitado em business_professionals.
-- ============================================================

ALTER TABLE public.business_professionals
  ADD COLUMN IF NOT EXISTS linked_self_manage_agenda boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS linked_self_manage_prontuario boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.business_professionals.linked_self_manage_agenda IS
  'Quando true e linked_user_id não é nulo, o profissional vinculado pode alterar horários e vínculos de serviços. O dono do negócio sempre pode alterar.';
COMMENT ON COLUMN public.business_professionals.linked_self_manage_prontuario IS
  'Quando true e linked_user_id não é nulo, o profissional vinculado pode alterar prontuario_schema_ids. O dono do negócio sempre pode alterar.';

-- ── professional_schedules / professional_services: exigir flag ─────────────

DROP POLICY IF EXISTS "Linked professional: manage own schedule" ON public.professional_schedules;
CREATE POLICY "Linked professional: manage own schedule" ON public.professional_schedules
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.business_professionals bp
      WHERE bp.id = professional_schedules.professional_id
        AND bp.linked_user_id = auth.uid()
        AND bp.linked_self_manage_agenda IS TRUE
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.business_professionals bp
      WHERE bp.id = professional_schedules.professional_id
        AND bp.linked_user_id = auth.uid()
        AND bp.linked_self_manage_agenda IS TRUE
    )
  );

DROP POLICY IF EXISTS "Linked professional: manage own services" ON public.professional_services;
CREATE POLICY "Linked professional: manage own services" ON public.professional_services
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.business_professionals bp
      WHERE bp.id = professional_services.professional_id
        AND bp.linked_user_id = auth.uid()
        AND bp.linked_self_manage_agenda IS TRUE
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.business_professionals bp
      WHERE bp.id = professional_services.professional_id
        AND bp.linked_user_id = auth.uid()
        AND bp.linked_self_manage_agenda IS TRUE
    )
  );

-- ── business_professionals: vinculado só altera prontuario_schema_ids ─────────

CREATE OR REPLACE FUNCTION public.trg_enforce_linked_professional_row_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP <> 'UPDATE' THEN
    RETURN NEW;
  END IF;

  -- Dono do negócio: sem restrição extra (política Owner já aplicável).
  IF EXISTS (
    SELECT 1 FROM public.businesses b
    WHERE b.id = NEW.business_id AND b.user_id = auth.uid()
  ) THEN
    RETURN NEW;
  END IF;

  -- Linha do profissional vinculado (sessão = linked_user): só prontuario_schema_ids pode mudar.
  IF OLD.linked_user_id IS NOT NULL AND OLD.linked_user_id = auth.uid() THEN
    IF NEW.id IS DISTINCT FROM OLD.id
      OR NEW.business_id IS DISTINCT FROM OLD.business_id
      OR NEW.name IS DISTINCT FROM OLD.name
      OR NEW.specialty IS DISTINCT FROM OLD.specialty
      OR NEW.is_active IS DISTINCT FROM OLD.is_active
      OR NEW.sort_order IS DISTINCT FROM OLD.sort_order
      OR NEW.avatar_url IS DISTINCT FROM OLD.avatar_url
      OR NEW.linked_user_id IS DISTINCT FROM OLD.linked_user_id
      OR NEW.linked_user_email IS DISTINCT FROM OLD.linked_user_email
      OR NEW.professional_type IS DISTINCT FROM OLD.professional_type
      OR NEW.created_at IS DISTINCT FROM OLD.created_at
      OR NEW.profession IS DISTINCT FROM OLD.profession
      OR NEW.practice_areas IS DISTINCT FROM OLD.practice_areas
      OR NEW.practice_areas_search IS DISTINCT FROM OLD.practice_areas_search
      OR NEW.public_description IS DISTINCT FROM OLD.public_description
      OR NEW.linked_self_manage_agenda IS DISTINCT FROM OLD.linked_self_manage_agenda
      OR NEW.linked_self_manage_prontuario IS DISTINCT FROM OLD.linked_self_manage_prontuario
    THEN
      RAISE EXCEPTION 'linked_professional_update_restricted';
    END IF;
    -- prontuario_schema_ids pode mudar; validado pela política RLS (delegação).
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_linked_professional_row_update ON public.business_professionals;
CREATE TRIGGER trg_enforce_linked_professional_row_update
  BEFORE UPDATE ON public.business_professionals
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_enforce_linked_professional_row_update();

DROP POLICY IF EXISTS "Linked professional: update prontuario prefs when allowed" ON public.business_professionals;
CREATE POLICY "Linked professional: update prontuario prefs when allowed" ON public.business_professionals
  FOR UPDATE TO authenticated
  USING (
    linked_user_id = auth.uid()
    AND linked_self_manage_prontuario IS TRUE
  )
  WITH CHECK (
    linked_user_id = auth.uid()
    AND linked_self_manage_prontuario IS TRUE
  );

-- ── 020_linked_self_manage_services_split.sql ──────────────────────────────────────────────────────

-- ============================================================
-- 020 — Separa delegação de horários (agenda) e de serviços.
-- linked_self_manage_agenda: só professional_schedules.
-- linked_self_manage_services: só professional_services (novo).
-- Retrocompat: copia agenda=true → services=true nas linhas existentes.
-- ============================================================

ALTER TABLE public.business_professionals
  ADD COLUMN IF NOT EXISTS linked_self_manage_services boolean NOT NULL DEFAULT false;

UPDATE public.business_professionals
SET linked_self_manage_services = true
WHERE linked_self_manage_agenda IS TRUE;

COMMENT ON COLUMN public.business_professionals.linked_self_manage_agenda IS
  'Quando true e linked_user_id não é nulo, o profissional vinculado pode alterar horários (professional_schedules). O dono do negócio sempre pode alterar.';
COMMENT ON COLUMN public.business_professionals.linked_self_manage_services IS
  'Quando true e linked_user_id não é nulo, o profissional vinculado pode alterar vínculos de serviços (professional_services). O dono do negócio sempre pode alterar.';

-- professional_services: exige linked_self_manage_services
DROP POLICY IF EXISTS "Linked professional: manage own services" ON public.professional_services;
CREATE POLICY "Linked professional: manage own services" ON public.professional_services
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.business_professionals bp
      WHERE bp.id = professional_services.professional_id
        AND bp.linked_user_id = auth.uid()
        AND bp.linked_self_manage_services IS TRUE
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.business_professionals bp
      WHERE bp.id = professional_services.professional_id
        AND bp.linked_user_id = auth.uid()
        AND bp.linked_self_manage_services IS TRUE
    )
  );

-- Vinculado não pode alterar as flags de delegação (só dono): incluir services no trigger
CREATE OR REPLACE FUNCTION public.trg_enforce_linked_professional_row_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP <> 'UPDATE' THEN
    RETURN NEW;
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.businesses b
    WHERE b.id = NEW.business_id AND b.user_id = auth.uid()
  ) THEN
    RETURN NEW;
  END IF;

  IF OLD.linked_user_id IS NOT NULL AND OLD.linked_user_id = auth.uid() THEN
    IF NEW.id IS DISTINCT FROM OLD.id
      OR NEW.business_id IS DISTINCT FROM OLD.business_id
      OR NEW.name IS DISTINCT FROM OLD.name
      OR NEW.specialty IS DISTINCT FROM OLD.specialty
      OR NEW.is_active IS DISTINCT FROM OLD.is_active
      OR NEW.sort_order IS DISTINCT FROM OLD.sort_order
      OR NEW.avatar_url IS DISTINCT FROM OLD.avatar_url
      OR NEW.linked_user_id IS DISTINCT FROM OLD.linked_user_id
      OR NEW.linked_user_email IS DISTINCT FROM OLD.linked_user_email
      OR NEW.professional_type IS DISTINCT FROM OLD.professional_type
      OR NEW.created_at IS DISTINCT FROM OLD.created_at
      OR NEW.profession IS DISTINCT FROM OLD.profession
      OR NEW.practice_areas IS DISTINCT FROM OLD.practice_areas
      OR NEW.practice_areas_search IS DISTINCT FROM OLD.practice_areas_search
      OR NEW.public_description IS DISTINCT FROM OLD.public_description
      OR NEW.linked_self_manage_agenda IS DISTINCT FROM OLD.linked_self_manage_agenda
      OR NEW.linked_self_manage_services IS DISTINCT FROM OLD.linked_self_manage_services
      OR NEW.linked_self_manage_prontuario IS DISTINCT FROM OLD.linked_self_manage_prontuario
    THEN
      RAISE EXCEPTION 'linked_professional_update_restricted';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

-- ── 021_professional_fortnight_schedule.sql ──────────────────────────────────────────────────────

-- Quinzenal (semana A/B): âncora por profissional + fase por linha de agenda.
-- fortnight_phase: -1 = todas as semanas (padrão legado); 0 e 1 alternam por semana civil desde a âncora.

ALTER TABLE public.business_professionals
  ADD COLUMN IF NOT EXISTS fortnight_anchor_date date;

COMMENT ON COLUMN public.business_professionals.fortnight_anchor_date IS
  'Data de referência no calendário para alternância quinzenal (ex.: próxima ocorrência do weekday ao ativar); obrigatória se houver linhas com fortnight_phase 0 ou 1.';

ALTER TABLE public.professional_schedules
  ADD COLUMN IF NOT EXISTS fortnight_phase smallint NOT NULL DEFAULT -1;

ALTER TABLE public.professional_schedules
  DROP CONSTRAINT IF EXISTS professional_schedules_fortnight_phase_check;

ALTER TABLE public.professional_schedules
  ADD CONSTRAINT professional_schedules_fortnight_phase_check
  CHECK (fortnight_phase IN (-1, 0, 1));

COMMENT ON COLUMN public.professional_schedules.fortnight_phase IS
  '-1 = semanal (todas as semanas); 0/1 = quinzenal — aplica quando índice de semana desde fortnight_anchor_date coincide.';

DROP INDEX IF EXISTS public.prof_sched_global_unique;
DROP INDEX IF EXISTS public.prof_sched_location_unique;

CREATE UNIQUE INDEX prof_sched_global_unique
  ON public.professional_schedules (professional_id, day_of_week, segment_index, fortnight_phase)
  WHERE (location_id IS NULL);

CREATE UNIQUE INDEX prof_sched_location_unique
  ON public.professional_schedules (professional_id, location_id, day_of_week, segment_index, fortnight_phase)
  WHERE (location_id IS NOT NULL);

-- Profissional vinculado com delegação de agenda pode atualizar a âncora quinzenal
-- (o trigger trg_enforce_linked_professional_row_update já restringe outras colunas).
DROP POLICY IF EXISTS "Linked professional: update fortnight anchor when agenda allowed" ON public.business_professionals;
CREATE POLICY "Linked professional: update fortnight anchor when agenda allowed" ON public.business_professionals
  FOR UPDATE TO authenticated
  USING (
    linked_user_id = auth.uid()
    AND linked_self_manage_agenda IS TRUE
  )
  WITH CHECK (
    linked_user_id = auth.uid()
    AND linked_self_manage_agenda IS TRUE
  );

-- ── 022_temp_professional.sql ──────────────────────────────────────────────────────

-- ============================================================
-- 022_temp_professional.sql
-- Introduces a "temp" professional type: a linked professional
-- with agenda-only access and no patient/clinical data exposure.
--
-- Changes:
--   1. Extend professional_type CHECK to include 'temp'
--   2. Add temp_access_expires_at (optional expiry timestamp)
--   3. Restrictive RLS policies blocking temp professionals from
--      all patient/clinical tables and schedule/service management
-- ============================================================

-- ── 1. Extend professional_type constraint ───────────────────────────────────

ALTER TABLE "public"."business_professionals"
  DROP CONSTRAINT IF EXISTS "business_professionals_professional_type_check";

ALTER TABLE "public"."business_professionals"
  ADD CONSTRAINT "business_professionals_professional_type_check"
  CHECK (professional_type = ANY (ARRAY['local'::text, 'linked'::text, 'temp'::text]));

-- ── 2. Expiry column ─────────────────────────────────────────────────────────

ALTER TABLE "public"."business_professionals"
  ADD COLUMN IF NOT EXISTS "temp_access_expires_at" timestamp with time zone DEFAULT NULL;

-- ── 3. Helper: is the caller a temp professional? ────────────────────────────
-- Used in restrictive RLS policies to avoid repeated sub-selects.

CREATE OR REPLACE FUNCTION "public"."caller_is_temp_professional"()
  RETURNS boolean
  LANGUAGE sql
  STABLE
  SECURITY DEFINER
  SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM business_professionals
    WHERE linked_user_id = auth.uid()
      AND professional_type = 'temp'
      AND is_active = true
  )
$$;

-- ── 4. Block expired temp professionals from booking_requests ────────────────
-- Even if the permissive "Linked professional" policy would otherwise grant
-- access, an expired temp professional must be denied at the DB layer.

DROP POLICY IF EXISTS "Temp professional: block if expired" ON "public"."booking_requests";
CREATE POLICY "Temp professional: block if expired"
  ON "public"."booking_requests"
  AS RESTRICTIVE
  USING (
    NOT EXISTS (
      SELECT 1 FROM "public"."business_professionals"
      WHERE linked_user_id = auth.uid()
        AND professional_type = 'temp'
        AND temp_access_expires_at IS NOT NULL
        AND temp_access_expires_at <= now()
    )
  );

-- ── 5. Block temp professionals from patient/clinical data ───────────────────

DROP POLICY IF EXISTS "Temp professional: no manual patient access" ON "public"."manual_patients";
CREATE POLICY "Temp professional: no manual patient access"
  ON "public"."manual_patients"
  AS RESTRICTIVE
  USING (NOT "public"."caller_is_temp_professional"());

DROP POLICY IF EXISTS "Temp professional: no patient note access" ON "public"."patient_notes";
CREATE POLICY "Temp professional: no patient note access"
  ON "public"."patient_notes"
  AS RESTRICTIVE
  USING (NOT "public"."caller_is_temp_professional"());

DROP POLICY IF EXISTS "Temp professional: no patient file access" ON "public"."patient_files";
CREATE POLICY "Temp professional: no patient file access"
  ON "public"."patient_files"
  AS RESTRICTIVE
  USING (NOT "public"."caller_is_temp_professional"());

DROP POLICY IF EXISTS "Temp professional: no patient prontuario access" ON "public"."patient_prontuarios";
CREATE POLICY "Temp professional: no patient prontuario access"
  ON "public"."patient_prontuarios"
  AS RESTRICTIVE
  USING (NOT "public"."caller_is_temp_professional"());

DROP POLICY IF EXISTS "Temp professional: no prontuario evolucao access" ON "public"."prontuario_evolucao_entries";
CREATE POLICY "Temp professional: no prontuario evolucao access"
  ON "public"."prontuario_evolucao_entries"
  AS RESTRICTIVE
  USING (NOT "public"."caller_is_temp_professional"());

DROP POLICY IF EXISTS "Temp professional: no prontuario module data access" ON "public"."prontuario_module_data";
CREATE POLICY "Temp professional: no prontuario module data access"
  ON "public"."prontuario_module_data"
  AS RESTRICTIVE
  USING (NOT "public"."caller_is_temp_professional"());

DROP POLICY IF EXISTS "Temp professional: no prontuario note access" ON "public"."prontuario_note_entries";
CREATE POLICY "Temp professional: no prontuario note access"
  ON "public"."prontuario_note_entries"
  AS RESTRICTIVE
  USING (NOT "public"."caller_is_temp_professional"());

DROP POLICY IF EXISTS "Temp professional: no prontuario file access" ON "public"."prontuario_file_entries";
CREATE POLICY "Temp professional: no prontuario file access"
  ON "public"."prontuario_file_entries"
  AS RESTRICTIVE
  USING (NOT "public"."caller_is_temp_professional"());

DROP POLICY IF EXISTS "Temp professional: no booking consent access" ON "public"."booking_data_consents";
CREATE POLICY "Temp professional: no booking consent access"
  ON "public"."booking_data_consents"
  AS RESTRICTIVE
  USING (NOT "public"."caller_is_temp_professional"());

DROP POLICY IF EXISTS "Temp professional: no schema access" ON "public"."prontuario_schemas";
CREATE POLICY "Temp professional: no schema access"
  ON "public"."prontuario_schemas"
  AS RESTRICTIVE
  USING (NOT "public"."caller_is_temp_professional"());

DROP POLICY IF EXISTS "Temp professional: no schema module access" ON "public"."prontuario_schema_modules";
CREATE POLICY "Temp professional: no schema module access"
  ON "public"."prontuario_schema_modules"
  AS RESTRICTIVE
  USING (NOT "public"."caller_is_temp_professional"());

DROP POLICY IF EXISTS "Temp professional: no schema field access" ON "public"."prontuario_schema_fields";
CREATE POLICY "Temp professional: no schema field access"
  ON "public"."prontuario_schema_fields"
  AS RESTRICTIVE
  USING (NOT "public"."caller_is_temp_professional"());

-- ── 6. Block temp professionals from managing schedule or services ────────────

DROP POLICY IF EXISTS "Temp professional: no schedule management" ON "public"."professional_schedules";
CREATE POLICY "Temp professional: no schedule management"
  ON "public"."professional_schedules"
  AS RESTRICTIVE
  USING (NOT "public"."caller_is_temp_professional"());

DROP POLICY IF EXISTS "Temp professional: no service management" ON "public"."professional_services";
CREATE POLICY "Temp professional: no service management"
  ON "public"."professional_services"
  AS RESTRICTIVE
  USING (NOT "public"."caller_is_temp_professional"());

-- ── 024_professional_auto_accept.sql ──────────────────────────────────────────────────────

-- Aceite automático por profissional (remove flag global em businesses).

ALTER TABLE public.business_professionals
  ADD COLUMN IF NOT EXISTS auto_accept_requests boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.business_professionals.auto_accept_requests IS
  'Quando true, novos pedidos deste profissional entram como Agendado sem aprovação manual.';

-- Herda configuração global anterior para todos os profissionais do negócio.
UPDATE public.business_professionals bp
SET auto_accept_requests = true
FROM public.businesses b
WHERE bp.business_id = b.id
  AND b.auto_accept_requests IS TRUE;

ALTER TABLE public.businesses
  DROP COLUMN IF EXISTS auto_accept_requests;

-- Profissional vinculado pode alterar apenas o próprio aceite automático.
DROP POLICY IF EXISTS "Linked professional: update auto accept on own row" ON public.business_professionals;
CREATE POLICY "Linked professional: update auto accept on own row" ON public.business_professionals
  FOR UPDATE TO authenticated
  USING (linked_user_id = auth.uid())
  WITH CHECK (linked_user_id = auth.uid());

-- ── 025_drop_schedule_suggestion_enabled.sql ──────────────────────────────────────────────────────

-- Remove flag legado de sugestão automática de horário (feature descontinuada).

ALTER TABLE public.businesses
  DROP COLUMN IF EXISTS schedule_suggestion_enabled;

-- ── 026_professional_default_calendar_view.sql ──────────────────────────────────────────────────────

-- Visualização padrão da agenda por profissional (remove flag global em businesses).

ALTER TABLE public.business_professionals
  ADD COLUMN IF NOT EXISTS default_calendar_view text NOT NULL DEFAULT 'week';

ALTER TABLE public.business_professionals
  DROP CONSTRAINT IF EXISTS business_professionals_default_calendar_view_check;

ALTER TABLE public.business_professionals
  ADD CONSTRAINT business_professionals_default_calendar_view_check
  CHECK (default_calendar_view = ANY (ARRAY['week'::text, 'month'::text]));

COMMENT ON COLUMN public.business_professionals.default_calendar_view IS
  'Modo exibido ao abrir a agenda no painel: week (semanal) ou month (mensal).';

UPDATE public.business_professionals bp
SET default_calendar_view = CASE
  WHEN b.default_calendar_view = 'month' THEN 'month'
  ELSE 'week'
END
FROM public.businesses b
WHERE bp.business_id = b.id
  AND b.default_calendar_view IS NOT NULL;

ALTER TABLE public.businesses
  DROP COLUMN IF EXISTS default_calendar_view;

DROP POLICY IF EXISTS "Linked professional: update default calendar view on own row" ON public.business_professionals;
CREATE POLICY "Linked professional: update default calendar view on own row" ON public.business_professionals
  FOR UPDATE TO authenticated
  USING (linked_user_id = auth.uid())
  WITH CHECK (linked_user_id = auth.uid());

-- ── 027_linked_professional_read_private_phone.sql ──────────────────────────────────────────────────────

-- ============================================================
-- 027_linked_professional_read_private_phone.sql
-- Profissional vinculado pode ler o próprio telefone interno (somente SELECT).
-- RLS em business_professional_private; dono continua com FOR ALL existente.
-- ============================================================

DROP POLICY IF EXISTS "Linked professional: read own private contact" ON public.business_professional_private;
CREATE POLICY "Linked professional: read own private contact"
  ON public.business_professional_private
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.business_professionals bp
      WHERE bp.id = professional_id
        AND bp.linked_user_id = auth.uid()
    )
  );

-- ── 028_booking_requests_billing.sql ──────────────────────────────────────────────────────

-- Billing fields for concluded appointments (non-accounting operational summary).
-- RLS unchanged: columns live on booking_requests covered by existing policies.

ALTER TABLE public.booking_requests
  ADD COLUMN IF NOT EXISTS billing_was_charged boolean,
  ADD COLUMN IF NOT EXISTS billing_amount_cents bigint,
  ADD COLUMN IF NOT EXISTS billing_payment_method text,
  ADD COLUMN IF NOT EXISTS billing_card_installments smallint,
  ADD COLUMN IF NOT EXISTS billing_notes text,
  ADD COLUMN IF NOT EXISTS billing_updated_at timestamptz;

COMMENT ON COLUMN public.booking_requests.billing_was_charged IS 'NULL = bilhetagem ainda não registrada; false = não cobrada; true = cobrada.';
COMMENT ON COLUMN public.booking_requests.billing_amount_cents IS 'Valor efetivamente cobrado em centavos (BRL), quando billing_was_charged.';
COMMENT ON COLUMN public.booking_requests.billing_payment_method IS 'credit_card | debit_card | pix | cash | cheque | bank_transfer';
COMMENT ON COLUMN public.booking_requests.billing_card_installments IS 'Parcelas 1–10 quando billing_payment_method = credit_card.';

ALTER TABLE public.booking_requests
  ADD CONSTRAINT booking_requests_billing_payment_method_check
  CHECK (
    billing_payment_method IS NULL
    OR billing_payment_method = ANY (ARRAY[
      'credit_card',
      'debit_card',
      'pix',
      'cash',
      'cheque',
      'bank_transfer'
    ])
  );

ALTER TABLE public.booking_requests
  ADD CONSTRAINT booking_requests_billing_installments_check
  CHECK (
    billing_card_installments IS NULL
    OR (billing_card_installments >= 1 AND billing_card_installments <= 10)
  );

ALTER TABLE public.booking_requests
  ADD CONSTRAINT booking_requests_billing_amount_nonnegative_check
  CHECK (billing_amount_cents IS NULL OR billing_amount_cents >= 0);

CREATE INDEX IF NOT EXISTS booking_requests_business_done_billing_idx
  ON public.booking_requests (business_id)
  WHERE status = 'done';

CREATE INDEX IF NOT EXISTS booking_requests_business_status_preferred_date_idx
  ON public.booking_requests (business_id, status, preferred_date);

-- ── 029_clear_professional_link_on_user_delete.sql ──────────────────────────────────────────────────────

-- Ao excluir usuário em auth.users, o FK só zera linked_user_id; linked_user_email ficava órfão.
-- Este trigger limpa ambos antes da exclusão (também cobre delete via Dashboard Supabase).

CREATE OR REPLACE FUNCTION public.clear_professional_links_on_auth_user_delete()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.business_professionals
  SET
    linked_user_id = NULL,
    linked_user_email = NULL
  WHERE linked_user_id = OLD.id;

  IF OLD.email IS NOT NULL AND btrim(OLD.email) <> '' THEN
    UPDATE public.business_professionals
    SET linked_user_email = NULL
    WHERE linked_user_id IS NULL
      AND linked_user_email IS NOT NULL
      AND lower(linked_user_email) = lower(OLD.email);
  END IF;

  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS clear_professional_links_on_auth_user_delete ON auth.users;

CREATE TRIGGER clear_professional_links_on_auth_user_delete
  BEFORE DELETE ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.clear_professional_links_on_auth_user_delete();

-- ── 030_professional_agenda_location_access.sql ──────────────────────────────────────────────────────

-- Unidades da agenda que cada perfil de secretariado (professional_type = temp) pode operar.

CREATE TABLE IF NOT EXISTS public.professional_agenda_location_access (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  professional_id uuid NOT NULL REFERENCES public.business_professionals(id) ON DELETE CASCADE,
  location_id uuid NOT NULL REFERENCES public.business_locations(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT professional_agenda_location_access_unique UNIQUE (professional_id, location_id)
);

CREATE INDEX IF NOT EXISTS professional_agenda_location_access_professional_idx
  ON public.professional_agenda_location_access (professional_id);

CREATE INDEX IF NOT EXISTS professional_agenda_location_access_business_idx
  ON public.professional_agenda_location_access (business_id);

ALTER TABLE public.professional_agenda_location_access ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Owner: full access" ON public.professional_agenda_location_access;
CREATE POLICY "Owner: full access"
  ON public.professional_agenda_location_access
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.businesses b
      WHERE b.id = professional_agenda_location_access.business_id
        AND b.user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.businesses b
      WHERE b.id = professional_agenda_location_access.business_id
        AND b.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Linked professional: view own agenda locations" ON public.professional_agenda_location_access;
CREATE POLICY "Linked professional: view own agenda locations"
  ON public.professional_agenda_location_access
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.business_professionals bp
      WHERE bp.id = professional_agenda_location_access.professional_id
        AND bp.linked_user_id = auth.uid()
        AND bp.is_active = true
    )
  );

-- Secretariado: leitura de agendamentos só nas unidades permitidas.
DROP POLICY IF EXISTS "Secretariado: bookings only allowed locations" ON public.booking_requests;
CREATE POLICY "Secretariado: bookings only allowed locations"
  ON public.booking_requests
  AS RESTRICTIVE
  FOR SELECT
  USING (
    NOT public.caller_is_temp_professional()
    OR booking_requests.location_id IS NULL
    OR EXISTS (
      SELECT 1
      FROM public.professional_agenda_location_access pala
      INNER JOIN public.business_professionals bp ON bp.id = pala.professional_id
      WHERE bp.linked_user_id = auth.uid()
        AND bp.professional_type = 'temp'
        AND bp.is_active = true
        AND pala.professional_id = booking_requests.professional_id
        AND pala.location_id = booking_requests.location_id
    )
  );

DROP POLICY IF EXISTS "Secretariado: update bookings only allowed locations" ON public.booking_requests;
CREATE POLICY "Secretariado: update bookings only allowed locations"
  ON public.booking_requests
  AS RESTRICTIVE
  FOR UPDATE
  USING (
    NOT public.caller_is_temp_professional()
    OR booking_requests.location_id IS NULL
    OR EXISTS (
      SELECT 1
      FROM public.professional_agenda_location_access pala
      INNER JOIN public.business_professionals bp ON bp.id = pala.professional_id
      WHERE bp.linked_user_id = auth.uid()
        AND bp.professional_type = 'temp'
        AND bp.is_active = true
        AND pala.professional_id = booking_requests.professional_id
        AND pala.location_id = booking_requests.location_id
    )
  );

-- ── 031_fix_secretariado_booking_rls.sql ──────────────────────────────────────────────────────

-- Corrige RLS do secretariado: acesso por unidade permitida, não pelo id do perfil temp.

DROP POLICY IF EXISTS "Secretariado: bookings only allowed locations" ON public.booking_requests;
CREATE POLICY "Secretariado: bookings only allowed locations"
  ON public.booking_requests
  AS RESTRICTIVE
  FOR SELECT
  USING (
    NOT public.caller_is_temp_professional()
    OR booking_requests.location_id IS NULL
    OR EXISTS (
      SELECT 1
      FROM public.professional_agenda_location_access pala
      INNER JOIN public.business_professionals bp ON bp.id = pala.professional_id
      WHERE bp.linked_user_id = auth.uid()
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
    NOT public.caller_is_temp_professional()
    OR booking_requests.location_id IS NULL
    OR EXISTS (
      SELECT 1
      FROM public.professional_agenda_location_access pala
      INNER JOIN public.business_professionals bp ON bp.id = pala.professional_id
      WHERE bp.linked_user_id = auth.uid()
        AND bp.professional_type = 'temp'
        AND bp.is_active = true
        AND pala.location_id = booking_requests.location_id
    )
  );

-- ── 032_secretariado_read_schedules_services.sql ──────────────────────────────────────────────────────

-- Secretariado precisa LER grades e serviços para operar a agenda (sem editar).
-- A policy 022 usava FOR ALL e bloqueava SELECT em professional_schedules / professional_services.

DROP POLICY IF EXISTS "Temp professional: no schedule management" ON public.professional_schedules;
CREATE POLICY "Temp professional: no schedule insert"
  ON public.professional_schedules
  AS RESTRICTIVE
  FOR INSERT
  WITH CHECK (NOT public.caller_is_temp_professional());

CREATE POLICY "Temp professional: no schedule update"
  ON public.professional_schedules
  AS RESTRICTIVE
  FOR UPDATE
  USING (NOT public.caller_is_temp_professional())
  WITH CHECK (NOT public.caller_is_temp_professional());

CREATE POLICY "Temp professional: no schedule delete"
  ON public.professional_schedules
  AS RESTRICTIVE
  FOR DELETE
  USING (NOT public.caller_is_temp_professional());

DROP POLICY IF EXISTS "Temp professional: no service management" ON public.professional_services;
CREATE POLICY "Temp professional: no service insert"
  ON public.professional_services
  AS RESTRICTIVE
  FOR INSERT
  WITH CHECK (NOT public.caller_is_temp_professional());

CREATE POLICY "Temp professional: no service update"
  ON public.professional_services
  AS RESTRICTIVE
  FOR UPDATE
  USING (NOT public.caller_is_temp_professional())
  WITH CHECK (NOT public.caller_is_temp_professional());

CREATE POLICY "Temp professional: no service delete"
  ON public.professional_services
  AS RESTRICTIVE
  FOR DELETE
  USING (NOT public.caller_is_temp_professional());

-- ── 033_professional_logo.sql ──────────────────────────────────────────────────────

-- Logo por profissional (marca separada da foto de perfil).

ALTER TABLE public.business_professionals
  ADD COLUMN IF NOT EXISTS logo_url text,
  ADD COLUMN IF NOT EXISTS logo_layout text DEFAULT 'square'::text NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'business_professionals_logo_layout_check'
  ) THEN
    ALTER TABLE public.business_professionals
      ADD CONSTRAINT business_professionals_logo_layout_check
      CHECK (logo_layout = ANY (ARRAY['square'::text, 'horizontal'::text]));
  END IF;
END $$;

COMMENT ON COLUMN public.business_professionals.logo_url IS 'Logo/marca do profissional (PNG/SVG/JPG/WebP, URL pública). Distinto de avatar_url (foto).';
COMMENT ON COLUMN public.business_professionals.logo_layout IS 'square: marca compacta; horizontal: faixa com largura variável.';

-- ── 034_professional_social_links.sql ──────────────────────────────────────────────────────

-- Redes sociais públicas por profissional (landing page / equipe).

ALTER TABLE public.business_professionals
  ADD COLUMN IF NOT EXISTS instagram text,
  ADD COLUMN IF NOT EXISTS facebook text,
  ADD COLUMN IF NOT EXISTS linkedin text;

COMMENT ON COLUMN public.business_professionals.instagram IS
  'Handle público do Instagram do profissional (sem @), exibido na landing page.';

COMMENT ON COLUMN public.business_professionals.facebook IS
  'URL pública do Facebook do profissional, exibida na landing page.';

COMMENT ON COLUMN public.business_professionals.linkedin IS
  'URL pública do LinkedIn do profissional, exibida na landing page.';

-- ── 034_remove_anamnese_module_type.sql ──────────────────────────────────────────────────────

-- Remove anamnese module type (custom_form covers customizable field blocks).

DELETE FROM public.prontuario_module_data
WHERE module_id IN (
  SELECT id FROM public.prontuario_schema_modules WHERE module_type = 'anamnese'
);

DELETE FROM public.prontuario_schema_modules WHERE module_type = 'anamnese';

ALTER TYPE public.prontuario_module_type RENAME TO prontuario_module_type_old;

CREATE TYPE public.prontuario_module_type AS ENUM (
  'personal_info',
  'notes',
  'files',
  'custom_form',
  'evolucao'
);

ALTER TABLE public.prontuario_schema_modules
  ALTER COLUMN module_type TYPE public.prontuario_module_type
  USING module_type::text::public.prontuario_module_type;

DROP TYPE public.prontuario_module_type_old;

-- ── 035_landing_professionals_section.sql ──────────────────────────────────────────────────────

-- Textos configuráveis da seção de profissionais na landing page.

ALTER TABLE public.business_landing_settings
  ADD COLUMN IF NOT EXISTS professionals_kicker text,
  ADD COLUMN IF NOT EXISTS professionals_title text,
  ADD COLUMN IF NOT EXISTS professionals_subtitle text;

COMMENT ON COLUMN public.business_landing_settings.professionals_kicker IS
  'Kicker da seção de profissionais da landing page.';

COMMENT ON COLUMN public.business_landing_settings.professionals_title IS
  'Título da seção de profissionais da landing page.';

COMMENT ON COLUMN public.business_landing_settings.professionals_subtitle IS
  'Subtítulo da seção de profissionais da landing page.';

-- ── 036_booking_native_notification_logs_delivery.sql ──────────────────────────────────────────────────────

-- Detalhes de envio Evolution (número usado, fallback 9º dígito, observações).
ALTER TABLE public.booking_native_notification_logs
  ADD COLUMN IF NOT EXISTS recipient_sent text,
  ADD COLUMN IF NOT EXISTS delivery_note text;

COMMENT ON COLUMN public.booking_native_notification_logs.recipient_sent IS
  'JID/número efetivamente enviado à Evolution (ex.: 55119887766@s.whatsapp.net).';

COMMENT ON COLUMN public.booking_native_notification_logs.delivery_note IS
  'Observação operacional: fallback com/sem 9º dígito, tentativas, etc.';

-- ── 037_evolution_connected_whatsapp_digits.sql ──────────────────────────────────────────────────────

-- Número da sessão WhatsApp pareada (Evolution owner JID), persistido na conexão.

ALTER TABLE public.business_evolution_integrations
  ADD COLUMN IF NOT EXISTS connected_whatsapp_digits text;

COMMENT ON COLUMN public.business_evolution_integrations.connected_whatsapp_digits IS
  'Dígitos do WhatsApp conectado na instância (owner JID). Preenchido ao parear; limpo ao desconectar.';

CREATE TABLE IF NOT EXISTS public.klieen_official_evolution (
  id smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  connected_whatsapp_digits text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.klieen_official_evolution IS
  'Estado do WhatsApp oficial KLIEEN (singleton id=1). Telefone da sessão conectada.';

ALTER TABLE public.klieen_official_evolution ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "klieen_official_evolution_deny_anon" ON public.klieen_official_evolution;
DROP POLICY IF EXISTS "klieen_official_evolution_deny_authenticated" ON public.klieen_official_evolution;

CREATE POLICY "klieen_official_evolution_deny_anon"
  ON public.klieen_official_evolution FOR ALL TO anon USING (false) WITH CHECK (false);

CREATE POLICY "klieen_official_evolution_deny_authenticated"
  ON public.klieen_official_evolution FOR ALL TO authenticated USING (false) WITH CHECK (false);

-- ── 038_business_booking_notification_templates.sql ──────────────────────────────────────────────────────

-- Templates de notificacao WhatsApp por negocio (override do global)

CREATE TABLE IF NOT EXISTS public.business_booking_notification_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  event text NOT NULL,
  audience text NOT NULL,
  body_template text NOT NULL,
  enabled_override boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT business_booking_notification_templates_unique
    UNIQUE (business_id, event, audience)
);

CREATE INDEX IF NOT EXISTS business_booking_notification_templates_business_event_idx
  ON public.business_booking_notification_templates (business_id, event);

COMMENT ON TABLE public.business_booking_notification_templates IS
  'Templates customizados de WhatsApp por negocio. Quando enabled_override=true, pode sobrescrever o template global.';

COMMENT ON COLUMN public.business_booking_notification_templates.enabled_override IS
  'Se true, habilita override do template global para o evento/audience desta linha.';

ALTER TABLE public.business_booking_notification_templates ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Owner: manage business booking templates" ON public.business_booking_notification_templates;
CREATE POLICY "Owner: manage business booking templates"
  ON public.business_booking_notification_templates
  FOR ALL
  USING (
    EXISTS (
      SELECT 1
      FROM public.businesses b
      WHERE b.id = business_booking_notification_templates.business_id
        AND b.user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.businesses b
      WHERE b.id = business_booking_notification_templates.business_id
        AND b.user_id = auth.uid()
    )
  );

DROP TRIGGER IF EXISTS trg_business_booking_notification_templates_updated_at
  ON public.business_booking_notification_templates;
CREATE TRIGGER trg_business_booking_notification_templates_updated_at
  BEFORE UPDATE ON public.business_booking_notification_templates
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ── 039_schedule_cycle_weeks.sql ──────────────────────────────────────────────────────

-- Ciclo de agenda: semanal (1), quinzenal A/B (2) ou mensal A/B/C/D (4 semanas).
-- fortnight_phase: -1 = semanal; 0..(cycle_weeks-1) = fase rotativa desde fortnight_anchor_date.

ALTER TABLE public.professional_schedules
  ADD COLUMN IF NOT EXISTS schedule_cycle_weeks smallint NOT NULL DEFAULT 1;

ALTER TABLE public.professional_schedules
  DROP CONSTRAINT IF EXISTS professional_schedules_schedule_cycle_weeks_check;

ALTER TABLE public.professional_schedules
  ADD CONSTRAINT professional_schedules_schedule_cycle_weeks_check
  CHECK (schedule_cycle_weeks IN (1, 2, 4));

ALTER TABLE public.professional_schedules
  DROP CONSTRAINT IF EXISTS professional_schedules_fortnight_phase_check;

ALTER TABLE public.professional_schedules
  ADD CONSTRAINT professional_schedules_fortnight_phase_check
  CHECK (fortnight_phase IN (-1, 0, 1, 2, 3));

COMMENT ON COLUMN public.professional_schedules.schedule_cycle_weeks IS
  '1 = semanal; 2 = quinzenal (A/B); 4 = mensal em 4 semanas (A/B/C/D). Com phase -1, tratar como semanal.';

COMMENT ON COLUMN public.professional_schedules.fortnight_phase IS
  '-1 = semanal; 0..3 = fase do ciclo (0=A, 1=B, 2=C, 3=D) conforme schedule_cycle_weeks e fortnight_anchor_date.';

-- Legado quinzenal: linhas com fase 0/1 passam a cycle 2.
UPDATE public.professional_schedules
SET schedule_cycle_weeks = 2
WHERE fortnight_phase IN (0, 1)
  AND schedule_cycle_weeks = 1;

DROP INDEX IF EXISTS public.prof_sched_global_unique;
DROP INDEX IF EXISTS public.prof_sched_location_unique;

CREATE UNIQUE INDEX prof_sched_global_unique
  ON public.professional_schedules (professional_id, day_of_week, segment_index, schedule_cycle_weeks, fortnight_phase)
  WHERE (location_id IS NULL);

CREATE UNIQUE INDEX prof_sched_location_unique
  ON public.professional_schedules (professional_id, location_id, day_of_week, segment_index, schedule_cycle_weeks, fortnight_phase)
  WHERE (location_id IS NOT NULL);

-- ── 040_professional_schedule_overrides.sql ──────────────────────────────────────────────────────

-- Atendimentos temporários por data (override da agenda recorrente).

CREATE TABLE IF NOT EXISTS public.professional_schedule_overrides (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  professional_id uuid NOT NULL REFERENCES public.business_professionals(id) ON DELETE CASCADE,
  location_id uuid NOT NULL REFERENCES public.business_locations(id) ON DELETE CASCADE,
  override_date date NOT NULL,
  segment_index smallint NOT NULL DEFAULT 0,
  start_time time NOT NULL,
  end_time time NOT NULL,
  break_start time,
  break_end time,
  note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT professional_schedule_overrides_time_order_chk CHECK (start_time < end_time),
  CONSTRAINT professional_schedule_overrides_break_pair_chk CHECK (
    (break_start IS NULL AND break_end IS NULL)
    OR (break_start IS NOT NULL AND break_end IS NOT NULL AND break_start < break_end)
  ),
  CONSTRAINT professional_schedule_overrides_unique_seg UNIQUE (
    professional_id, location_id, override_date, segment_index
  )
);

CREATE INDEX IF NOT EXISTS professional_schedule_overrides_prof_date_idx
  ON public.professional_schedule_overrides (professional_id, override_date);

CREATE INDEX IF NOT EXISTS professional_schedule_overrides_business_date_idx
  ON public.professional_schedule_overrides (business_id, override_date);

COMMENT ON TABLE public.professional_schedule_overrides IS
  'Horários pontuais por data que prevalecem sobre a agenda recorrente na geração de slots.';

ALTER TABLE public.professional_schedule_overrides ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public: read schedule overrides" ON public.professional_schedule_overrides;
CREATE POLICY "Public: read schedule overrides"
  ON public.professional_schedule_overrides
  FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Owner: full access schedule overrides" ON public.professional_schedule_overrides;
CREATE POLICY "Owner: full access schedule overrides"
  ON public.professional_schedule_overrides
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.businesses b
      WHERE b.id = professional_schedule_overrides.business_id
        AND b.user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.businesses b
      WHERE b.id = professional_schedule_overrides.business_id
        AND b.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Linked professional: manage own schedule overrides" ON public.professional_schedule_overrides;
CREATE POLICY "Linked professional: manage own schedule overrides"
  ON public.professional_schedule_overrides
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.business_professionals bp
      WHERE bp.id = professional_schedule_overrides.professional_id
        AND bp.linked_user_id = auth.uid()
        AND bp.linked_self_manage_agenda IS TRUE
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.business_professionals bp
      WHERE bp.id = professional_schedule_overrides.professional_id
        AND bp.linked_user_id = auth.uid()
        AND bp.linked_self_manage_agenda IS TRUE
    )
  );

DROP POLICY IF EXISTS "Temp professional: no schedule override insert" ON public.professional_schedule_overrides;
CREATE POLICY "Temp professional: no schedule override insert"
  ON public.professional_schedule_overrides
  AS RESTRICTIVE
  FOR INSERT
  WITH CHECK (NOT public.caller_is_temp_professional());

DROP POLICY IF EXISTS "Temp professional: no schedule override update" ON public.professional_schedule_overrides;
CREATE POLICY "Temp professional: no schedule override update"
  ON public.professional_schedule_overrides
  AS RESTRICTIVE
  FOR UPDATE
  USING (NOT public.caller_is_temp_professional())
  WITH CHECK (NOT public.caller_is_temp_professional());

DROP POLICY IF EXISTS "Temp professional: no schedule override delete" ON public.professional_schedule_overrides;
CREATE POLICY "Temp professional: no schedule override delete"
  ON public.professional_schedule_overrides
  AS RESTRICTIVE
  FOR DELETE
  USING (NOT public.caller_is_temp_professional());

GRANT SELECT ON TABLE public.professional_schedule_overrides TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.professional_schedule_overrides TO authenticated;
GRANT ALL ON TABLE public.professional_schedule_overrides TO service_role;

-- ── 041_schedule_cycle_three_weeks.sql ──────────────────────────────────────────────────────

-- Permite ciclo de 3 semanas (A/B/C) além de quinzenal (2) e mensal (4).

ALTER TABLE public.professional_schedules
  DROP CONSTRAINT IF EXISTS professional_schedules_schedule_cycle_weeks_check;

ALTER TABLE public.professional_schedules
  ADD CONSTRAINT professional_schedules_schedule_cycle_weeks_check
  CHECK (schedule_cycle_weeks IN (1, 2, 3, 4));

COMMENT ON COLUMN public.professional_schedules.schedule_cycle_weeks IS
  '1 = semanal; 2 = quinzenal (A/B); 3 = ciclo de 3 semanas (A/B/C); 4 = mensal (A/B/C/D). Com phase -1, tratar como semanal.';

-- ── 042_schedule_override_blocks.sql ──────────────────────────────────────────────────────

-- Bloqueios adicionais e bloqueio de dia inteiro em atendimentos temporários.

ALTER TABLE public.professional_schedule_overrides
  ADD COLUMN IF NOT EXISTS blocked_windows jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS is_day_block boolean NOT NULL DEFAULT false;

ALTER TABLE public.professional_schedule_overrides
  DROP CONSTRAINT IF EXISTS professional_schedule_overrides_time_order_chk;

ALTER TABLE public.professional_schedule_overrides
  ADD CONSTRAINT professional_schedule_overrides_time_order_chk CHECK (
    is_day_block OR start_time < end_time
  );

COMMENT ON COLUMN public.professional_schedule_overrides.blocked_windows IS
  'Intervalos bloqueados dentro do período (ex.: deslocamento). Array JSON [{start_time,end_time,label?}].';

COMMENT ON COLUMN public.professional_schedule_overrides.is_day_block IS
  'Quando true, suspende a agenda recorrente do profissional nesta data (sem slots de atendimento).';

-- ── 043_schedule_override_only_this.sql ──────────────────────────────────────────────────────

-- Atendimento temporário exclusivo: só o horário cadastrado vale; restante do dia recorrente fica bloqueado.

ALTER TABLE public.professional_schedule_overrides
  ADD COLUMN IF NOT EXISTS only_this_schedule boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.professional_schedule_overrides.only_this_schedule IS
  'Quando true, suspende a agenda recorrente no restante do dia e em outras unidades; só valem os horários temporários.';

-- ── 044_booking_native_notification_logs_message_body.sql ──────────────────────────────────────────────────────

ALTER TABLE public.booking_native_notification_logs
  ADD COLUMN IF NOT EXISTS message_body text;

COMMENT ON COLUMN public.booking_native_notification_logs.message_body IS
  'Texto enviado ao WhatsApp (após render do template), para auditoria no admin.';
