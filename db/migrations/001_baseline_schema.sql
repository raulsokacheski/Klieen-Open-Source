


SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;


CREATE EXTENSION IF NOT EXISTS "pg_net" WITH SCHEMA "extensions";






COMMENT ON SCHEMA "public" IS 'standard public schema';



CREATE EXTENSION IF NOT EXISTS "pg_graphql" WITH SCHEMA "graphql";






CREATE EXTENSION IF NOT EXISTS "pg_stat_statements" WITH SCHEMA "extensions";






CREATE EXTENSION IF NOT EXISTS "pgcrypto" WITH SCHEMA "extensions";






CREATE EXTENSION IF NOT EXISTS "supabase_vault" WITH SCHEMA "vault";






CREATE EXTENSION IF NOT EXISTS "uuid-ossp" WITH SCHEMA "extensions";






CREATE TYPE "public"."admin_role" AS ENUM (
    'full_access',
    'support_access'
);


ALTER TYPE "public"."admin_role" OWNER TO "postgres";


CREATE TYPE "public"."prontuario_field_type" AS ENUM (
    'text',
    'textarea',
    'number',
    'date',
    'select',
    'checkbox'
);


ALTER TYPE "public"."prontuario_field_type" OWNER TO "postgres";


CREATE TYPE "public"."prontuario_module_type" AS ENUM (
    'personal_info',
    'notes',
    'files',
    'custom_form',
    'anamnese',
    'evolucao'
);


ALTER TYPE "public"."prontuario_module_type" OWNER TO "postgres";


CREATE TYPE "public"."ticket_priority" AS ENUM (
    'low',
    'normal',
    'high',
    'urgent'
);


ALTER TYPE "public"."ticket_priority" OWNER TO "postgres";


CREATE TYPE "public"."ticket_sender_type" AS ENUM (
    'business',
    'client'
);


ALTER TYPE "public"."ticket_sender_type" OWNER TO "postgres";


CREATE TYPE "public"."ticket_status" AS ENUM (
    'open',
    'in_progress',
    'resolved',
    'closed'
);


ALTER TYPE "public"."ticket_status" OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."get_my_admin_role"() RETURNS "public"."admin_role"
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
  SELECT role
  FROM public.admin_users
  WHERE user_id = auth.uid()
    AND is_active = true
  LIMIT 1;
$$;


ALTER FUNCTION "public"."get_my_admin_role"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."mark_late_schedules"() RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
BEGIN
  UPDATE public.booking_requests br
  SET status = 'late'
  WHERE br.status = 'scheduled'
    AND br.preferred_date IS NOT NULL
    AND br.preferred_time IS NOT NULL
    AND (
      (br.preferred_date + br.preferred_time)::timestamptz
      + (
          COALESCE(
            (SELECT b.late_tolerance_minutes FROM public.businesses b WHERE b.id = br.business_id),
            0
          ) * interval '1 minute'
        )
    ) < NOW();
END;
$$;


ALTER FUNCTION "public"."mark_late_schedules"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."nearby_businesses"("user_lat" double precision, "user_lon" double precision, "radius_km" double precision DEFAULT 10.0) RETURNS TABLE("id" "uuid", "name" "text", "specialty" "text", "slug" "text", "avatar_url" "text", "city" "text", "state" "text", "latitude" double precision, "longitude" double precision, "distance_km" double precision, "profession" "text", "practice_areas" "text"[])
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
  SELECT *
  FROM (
    SELECT
      b.id,
      b.name,
      COALESCE(NULLIF(trim(b.profession), ''), b.specialty) AS specialty,
      b.slug,
      b.avatar_url,
      b.city,
      b.state,
      b.latitude,
      b.longitude,
      (6371 * acos(
        cos(radians(user_lat)) * cos(radians(b.latitude)) *
        cos(radians(b.longitude) - radians(user_lon)) +
        sin(radians(user_lat)) * sin(radians(b.latitude))
      )) AS distance_km,
      b.profession,
      b.practice_areas
    FROM public.businesses b
    WHERE
      b.latitude IS NOT NULL
      AND b.longitude IS NOT NULL
      AND b.latitude  BETWEEN user_lat - (radius_km / 111.0)
                          AND user_lat + (radius_km / 111.0)
      AND b.longitude BETWEEN user_lon - (radius_km / (111.0 * cos(radians(user_lat))))
                          AND user_lon + (radius_km / (111.0 * cos(radians(user_lat))))
  ) AS candidates
  WHERE candidates.distance_km <= radius_km
  ORDER BY distance_km
  LIMIT 50;
$$;


ALTER FUNCTION "public"."nearby_businesses"("user_lat" double precision, "user_lon" double precision, "radius_km" double precision) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."search_businesses"("q" "text", "max_results" integer DEFAULT 20) RETURNS TABLE("id" "uuid", "name" "text", "specialty" "text", "slug" "text", "avatar_url" "text", "city" "text", "state" "text")
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
  SELECT DISTINCT
    b.id,
    b.name,
    COALESCE(NULLIF(trim(b.profession), ''), b.specialty) AS specialty,
    b.slug,
    b.avatar_url,
    b.city,
    b.state
  FROM public.businesses b
  LEFT JOIN public.business_locations bl
    ON bl.business_id = b.id AND bl.is_active = true
  WHERE
    b.name                      ILIKE '%' || q || '%'
    OR b.specialty             ILIKE '%' || q || '%'
    OR b.profession            ILIKE '%' || q || '%'
    OR b.practice_areas_search ILIKE '%' || q || '%'
    OR b.city                  ILIKE '%' || q || '%'
    OR b.state                 ILIKE '%' || q || '%'
    OR bl.address_city         ILIKE '%' || q || '%'
    OR bl.address_state        ILIKE '%' || q || '%'
  ORDER BY b.name
  LIMIT max_results;
$$;


ALTER FUNCTION "public"."search_businesses"("q" "text", "max_results" integer) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."set_practice_areas_search"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public', 'pg_catalog'
    AS $$
BEGIN
  NEW.practice_areas_search := array_to_string(COALESCE(NEW.practice_areas, ARRAY[]::text[]), ' ');
  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."set_practice_areas_search"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."set_updated_at"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."set_updated_at"() OWNER TO "postgres";

SET default_tablespace = '';

SET default_table_access_method = "heap";


CREATE TABLE IF NOT EXISTS "public"."admin_audit_logs" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "admin_user_id" "uuid",
    "action" "text" NOT NULL,
    "resource_type" "text",
    "resource_id" "text",
    "details" "jsonb",
    "created_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."admin_audit_logs" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."admin_users" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "role" "public"."admin_role" DEFAULT 'support_access'::"public"."admin_role" NOT NULL,
    "is_active" boolean DEFAULT true,
    "created_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."admin_users" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."booking_data_consents" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "business_id" "uuid" NOT NULL,
    "granted_at" timestamp with time zone DEFAULT "now"(),
    "revoked_at" timestamp with time zone
);


ALTER TABLE "public"."booking_data_consents" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."booking_native_notification_logs" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "business_id" "uuid" NOT NULL,
    "booking_request_id" "text",
    "webhook_event" "text" NOT NULL,
    "audience" "text" NOT NULL,
    "status" "text" NOT NULL,
    "error_message" "text",
    CONSTRAINT "booking_native_notification_logs_audience_check" CHECK (("audience" = ANY (ARRAY['patient'::"text", 'professional'::"text", 'professional_on_patient_failure'::"text"]))),
    CONSTRAINT "booking_native_notification_logs_status_check" CHECK (("status" = ANY (ARRAY['success'::"text", 'error'::"text", 'skipped'::"text"])))
);


ALTER TABLE "public"."booking_native_notification_logs" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."booking_requests" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "business_id" "uuid" NOT NULL,
    "patient_name" "text" NOT NULL,
    "patient_phone" "text" NOT NULL,
    "preferred_date" "date",
    "preferred_time" time without time zone,
    "notes" "text",
    "status" "text" DEFAULT 'pending'::"text",
    "service_id" "uuid",
    "service_name" "text",
    "service_duration_min" integer DEFAULT 30,
    "professional_id" "uuid",
    "professional_name" "text",
    "location_id" "uuid",
    "location_name" "text",
    "session_started_at" timestamp with time zone,
    "session_ended_at" timestamp with time zone,
    "checked_in_at" timestamp with time zone,
    "user_id" "uuid",
    "person_profile_id" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "patient_convenio" "text"
);


ALTER TABLE "public"."booking_requests" OWNER TO "postgres";


COMMENT ON COLUMN "public"."booking_requests"."patient_convenio" IS 'Nome do plano/convênio informado opcionalmente no agendamento público (texto livre).';



CREATE OR REPLACE VIEW "public"."booking_slots_public" WITH ("security_invoker"='true') AS
 SELECT "id",
    "business_id",
    "preferred_date",
    "preferred_time",
    "service_duration_min",
    "professional_id",
    "location_id"
   FROM "public"."booking_requests"
  WHERE (("preferred_time" IS NOT NULL) AND ("status" <> ALL (ARRAY['cancelled'::"text", 'rejected'::"text"])));


ALTER VIEW "public"."booking_slots_public" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."business_account_connections" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "business_id" "uuid" NOT NULL,
    "invited_email" "text" NOT NULL,
    "invited_user_id" "uuid",
    "status" "text" DEFAULT 'pending'::"text",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "responded_at" timestamp with time zone,
    CONSTRAINT "business_account_connections_status_check" CHECK (("status" = ANY (ARRAY['pending'::"text", 'accepted'::"text", 'rejected'::"text"])))
);


ALTER TABLE "public"."business_account_connections" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."business_closed_dates" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "business_id" "uuid" NOT NULL,
    "location_id" "uuid",
    "date" "date" NOT NULL,
    "reason" "text",
    "professional_id" "uuid"
);


ALTER TABLE "public"."business_closed_dates" OWNER TO "postgres";


COMMENT ON COLUMN "public"."business_closed_dates"."professional_id" IS 'NULL = dia fechado para o negócio/unidade (todos os profissionais); preenchido = apenas a agenda daquele profissional não atende nesta data.';



CREATE TABLE IF NOT EXISTS "public"."business_day_breaks" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "business_id" "uuid" NOT NULL,
    "location_id" "uuid",
    "day_of_week" integer NOT NULL,
    "start_time" time without time zone NOT NULL,
    "end_time" time without time zone NOT NULL,
    "label" "text",
    CONSTRAINT "business_day_breaks_day_of_week_check" CHECK ((("day_of_week" >= 0) AND ("day_of_week" <= 6)))
);


ALTER TABLE "public"."business_day_breaks" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."business_evolution_integrations" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "business_id" "uuid" NOT NULL,
    "server_url" "text" NOT NULL,
    "instance_name" "text" NOT NULL,
    "api_key" "text" NOT NULL,
    "wa_enabled" boolean DEFAULT false,
    "wa_test_to" "text",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."business_evolution_integrations" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."business_landing_gallery" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "business_id" "uuid" NOT NULL,
    "image_url" "text" NOT NULL,
    "alt_text" "text",
    "label" "text",
    "sort_order" integer DEFAULT 0 NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."business_landing_gallery" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."business_landing_settings" (
    "business_id" "uuid" NOT NULL,
    "palette_preset" "text" DEFAULT 'teal'::"text" NOT NULL,
    "palette_primary_hex" "text",
    "hero_kicker" "text",
    "hero_tagline" "text",
    "hero_cta_label" "text",
    "hero_secondary_cta" "text",
    "hero_scroll_label" "text",
    "about_kicker" "text",
    "about_title" "text",
    "about_text" "text",
    "about_text2" "text",
    "about_image_url" "text",
    "units_kicker" "text",
    "units_title" "text",
    "units_subtitle" "text",
    "units_hours_text" "text",
    "units_actions_heading" "text",
    "gallery_kicker" "text",
    "gallery_title" "text",
    "gallery_subtitle" "text",
    "video_kicker" "text",
    "video_title" "text",
    "video_text" "text",
    "services_kicker" "text",
    "services_title" "text",
    "services_subtitle" "text",
    "section_order" "text"[] DEFAULT ARRAY['sobre'::"text", 'unidades'::"text", 'galeria'::"text", 'video_carrossel'::"text", 'video_1'::"text", 'video_2'::"text", 'colecoes'::"text"] NOT NULL,
    "section_enabled" "jsonb" DEFAULT '{"sobre": true, "galeria": true, "video_1": true, "video_2": true, "colecoes": true, "unidades": true, "video_carrossel": true}'::"jsonb" NOT NULL,
    "ui_texts" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "landing_demo_pack" "text",
    CONSTRAINT "business_landing_settings_palette_preset_check" CHECK (("palette_preset" = ANY (ARRAY['teal'::"text", 'musgo'::"text", 'vermelho'::"text", 'dark'::"text", 'bege'::"text", 'azul-marinho'::"text"])))
);


ALTER TABLE "public"."business_landing_settings" OWNER TO "postgres";


COMMENT ON COLUMN "public"."business_landing_settings"."landing_demo_pack" IS 'Pacote demo aplicado (ex.: klieen) ou NULL se limpo / nunca marcado.';



CREATE TABLE IF NOT EXISTS "public"."business_landing_videos" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "business_id" "uuid" NOT NULL,
    "slot" "text" NOT NULL,
    "video_url" "text" NOT NULL,
    "sort_order" integer DEFAULT 0 NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "business_landing_videos_slot_check" CHECK (("slot" = ANY (ARRAY['carousel_1'::"text", 'carousel_2'::"text", 'carousel_3'::"text", 'single_1'::"text", 'single_2'::"text"])))
);


ALTER TABLE "public"."business_landing_videos" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."business_locations" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "business_id" "uuid" NOT NULL,
    "name" "text" NOT NULL,
    "phone" "text",
    "address_street" "text",
    "address_number" "text",
    "address_district" "text",
    "address_zip" "text",
    "address_city" "text",
    "address_state" "text",
    "latitude" double precision,
    "longitude" double precision,
    "is_main" boolean DEFAULT false,
    "is_active" boolean DEFAULT true,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "instagram" "text",
    "facebook" "text",
    "website" "text",
    "whatsapp" "text",
    "cover_url" "text",
    "address_complement" "text",
    "coordinates_manual" boolean DEFAULT false NOT NULL
);


ALTER TABLE "public"."business_locations" OWNER TO "postgres";


COMMENT ON COLUMN "public"."business_locations"."instagram" IS 'Handle do Instagram da unidade (sem @) ou URL completa.';



COMMENT ON COLUMN "public"."business_locations"."facebook" IS 'URL/handle da página do Facebook da unidade.';



COMMENT ON COLUMN "public"."business_locations"."website" IS 'Site institucional da unidade (URL completa).';



COMMENT ON COLUMN "public"."business_locations"."whatsapp" IS 'WhatsApp da unidade — somente dígitos (DDD + número).';



COMMENT ON COLUMN "public"."business_locations"."cover_url" IS 'Foto de capa da unidade (16:9) servida na Landing Page.';



COMMENT ON COLUMN "public"."business_locations"."address_complement" IS 'Complemento (sala, bloco, andar) — exibido junto ao logradouro e usado quando não há coordenadas no mapa.';



COMMENT ON COLUMN "public"."business_locations"."coordinates_manual" IS 'true quando lat/lng foram confirmados pelo dono no mapa; próximo salvamento não substitui por geocode exceto pelo fluxo reset_coords.';



CREATE TABLE IF NOT EXISTS "public"."business_professional_private" (
    "professional_id" "uuid" NOT NULL,
    "phone" "text",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."business_professional_private" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."business_professionals" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "business_id" "uuid" NOT NULL,
    "name" "text" NOT NULL,
    "specialty" "text",
    "is_active" boolean DEFAULT true,
    "sort_order" integer DEFAULT 0,
    "avatar_url" "text",
    "linked_user_id" "uuid",
    "linked_user_email" "text",
    "professional_type" "text" DEFAULT 'local'::"text",
    "prontuario_schema_ids" "uuid"[],
    "created_at" timestamp with time zone DEFAULT "now"(),
    "profession" "text",
    "practice_areas" "text"[] DEFAULT '{}'::"text"[] NOT NULL,
    "practice_areas_search" "text",
    CONSTRAINT "business_professionals_professional_type_check" CHECK (("professional_type" = ANY (ARRAY['local'::"text", 'linked'::"text"])))
);


ALTER TABLE "public"."business_professionals" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."business_reviews" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "business_id" "uuid" NOT NULL,
    "user_id" "uuid" NOT NULL,
    "reviewer_name" "text" DEFAULT 'Paciente'::"text" NOT NULL,
    "rating" smallint NOT NULL,
    "comment" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "business_reviews_rating_check" CHECK ((("rating" >= 1) AND ("rating" <= 5)))
);


ALTER TABLE "public"."business_reviews" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."business_schedule_blocks" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "business_id" "uuid" NOT NULL,
    "location_id" "uuid",
    "professional_id" "uuid",
    "blocked_date" "date" NOT NULL,
    "start_time" time without time zone NOT NULL,
    "end_time" time without time zone NOT NULL,
    "reason" "text",
    "created_at" timestamp with time zone DEFAULT "now"(),
    CONSTRAINT "business_schedule_blocks_time_order_chk" CHECK (("start_time" < "end_time"))
);


ALTER TABLE "public"."business_schedule_blocks" OWNER TO "postgres";


COMMENT ON COLUMN "public"."business_schedule_blocks"."professional_id" IS 'Profissional ao qual o intervalo bloqueado se aplica — um bloqueio = um único business_professionals.id; a aplicação só cria bloqueios já vinculados. Valores NULL são legado e são ignorados na geração de slots.';



CREATE TABLE IF NOT EXISTS "public"."business_services" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "business_id" "uuid" NOT NULL,
    "name" "text" NOT NULL,
    "duration_min" integer DEFAULT 30,
    "price_cents" integer,
    "is_active" boolean DEFAULT true,
    "sort_order" integer DEFAULT 0,
    "image_url" "text",
    "created_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."business_services" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."business_working_days" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "business_id" "uuid" NOT NULL,
    "location_id" "uuid",
    "day_of_week" integer NOT NULL,
    "is_open" boolean DEFAULT true,
    "open_time" time without time zone DEFAULT '08:00:00'::time without time zone,
    "close_time" time without time zone DEFAULT '18:00:00'::time without time zone,
    CONSTRAINT "business_working_days_day_of_week_check" CHECK ((("day_of_week" >= 0) AND ("day_of_week" <= 6)))
);


ALTER TABLE "public"."business_working_days" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."businesses" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "name" "text" NOT NULL,
    "cnpj" "text",
    "phone" "text",
    "whatsapp" "text",
    "email" "text",
    "street" "text",
    "number" "text",
    "complement" "text",
    "neighborhood" "text",
    "city" "text",
    "state" "text",
    "zip_code" "text",
    "slug" "text",
    "description" "text",
    "specialty" "text",
    "website" "text",
    "instagram" "text",
    "facebook" "text",
    "banner_url" "text",
    "avatar_url" "text",
    "latitude" double precision,
    "longitude" double precision,
    "auto_accept_requests" boolean DEFAULT false,
    "schedule_suggestion_enabled" boolean DEFAULT true,
    "allow_dependent_scheduling" boolean DEFAULT true,
    "block_multiple_active_bookings" boolean DEFAULT true,
    "late_tolerance_minutes" integer DEFAULT 0,
    "default_calendar_view" "text" DEFAULT 'week'::"text",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    "reviews_enabled" boolean DEFAULT true NOT NULL,
    "profession" "text",
    "practice_areas" "text"[] DEFAULT '{}'::"text"[] NOT NULL,
    "practice_areas_search" "text",
    "public_page_template" "text" DEFAULT 'agenda'::"text" NOT NULL,
    "legal_person_type" "text" DEFAULT 'pj'::"text" NOT NULL,
    CONSTRAINT "businesses_default_calendar_view_check" CHECK (("default_calendar_view" = ANY (ARRAY['week'::"text", 'month'::"text"]))),
    CONSTRAINT "businesses_legal_person_type_check" CHECK (("legal_person_type" = ANY (ARRAY['pf'::"text", 'pj'::"text"]))),
    CONSTRAINT "businesses_public_page_template_check" CHECK (("public_page_template" = ANY (ARRAY['agenda'::"text", 'landing'::"text"])))
);


ALTER TABLE "public"."businesses" OWNER TO "postgres";


COMMENT ON COLUMN "public"."businesses"."cnpj" IS 'Somente dígitos: CPF (11) para PF ou CNPJ (14) para PJ; único entre negócios.';



COMMENT ON COLUMN "public"."businesses"."legal_person_type" IS 'Natureza jurídica do cadastro: pf (pessoa física, CPF) ou pj (pessoa jurídica, CNPJ).';



CREATE TABLE IF NOT EXISTS "public"."global_booking_notification_templates" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "event" "text" NOT NULL,
    "audience" "text" NOT NULL,
    "body_template" "text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "global_booking_notification_templates_audience_check" CHECK (("audience" = ANY (ARRAY['patient'::"text", 'professional'::"text", 'professional_on_patient_failure'::"text"]))),
    CONSTRAINT "global_booking_notification_templates_event_check" CHECK (("event" = ANY (ARRAY['booking_submitted'::"text", 'booking_accepted'::"text", 'booking_cancelled'::"text", 'booking_rescheduled'::"text", 'booking_reminder'::"text"])))
);


ALTER TABLE "public"."global_booking_notification_templates" OWNER TO "postgres";


COMMENT ON TABLE "public"."global_booking_notification_templates" IS 'Templates globais para notificações nativas via Evolution; editados só por admin full_access no app.';



CREATE TABLE IF NOT EXISTS "public"."help_articles" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "slug" "text" NOT NULL,
    "title" "text" NOT NULL,
    "excerpt" "text",
    "content" "text",
    "category" "text",
    "is_published" boolean DEFAULT false,
    "created_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."help_articles" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."manual_patients" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "business_id" "uuid" NOT NULL,
    "patient_name" "text" NOT NULL,
    "patient_phone" "text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."manual_patients" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."patient_files" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "business_id" "uuid" NOT NULL,
    "patient_phone" "text" NOT NULL,
    "file_name" "text" NOT NULL,
    "file_path" "text" NOT NULL,
    "file_size" integer,
    "mime_type" "text",
    "uploaded_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."patient_files" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."patient_notes" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "business_id" "uuid" NOT NULL,
    "patient_phone" "text" NOT NULL,
    "content" "text" NOT NULL,
    "created_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."patient_notes" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."patient_prontuarios" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "business_id" "uuid" NOT NULL,
    "schema_id" "uuid" NOT NULL,
    "patient_phone" "text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."patient_prontuarios" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."professional_invites" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "professional_id" "uuid" NOT NULL,
    "business_id" "uuid" NOT NULL,
    "invited_email" "text" NOT NULL,
    "status" "text" DEFAULT 'pending'::"text",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "responded_at" timestamp with time zone,
    CONSTRAINT "professional_invites_status_check" CHECK (("status" = ANY (ARRAY['pending'::"text", 'accepted'::"text", 'rejected'::"text"])))
);


ALTER TABLE "public"."professional_invites" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."professional_schedules" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "professional_id" "uuid" NOT NULL,
    "location_id" "uuid",
    "day_of_week" integer NOT NULL,
    "start_time" time without time zone DEFAULT '08:00:00'::time without time zone,
    "end_time" time without time zone DEFAULT '17:00:00'::time without time zone,
    "segment_index" integer DEFAULT 0 NOT NULL,
    "break_start" time without time zone,
    "break_end" time without time zone,
    CONSTRAINT "professional_schedules_break_pair_chk" CHECK (((("break_start" IS NULL) AND ("break_end" IS NULL)) OR (("break_start" IS NOT NULL) AND ("break_end" IS NOT NULL) AND ("break_start" < "break_end")))),
    CONSTRAINT "professional_schedules_day_of_week_check" CHECK ((("day_of_week" >= 0) AND ("day_of_week" <= 6)))
);


ALTER TABLE "public"."professional_schedules" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."professional_services" (
    "professional_id" "uuid" NOT NULL,
    "service_id" "uuid" NOT NULL
);


ALTER TABLE "public"."professional_services" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."prontuario_evolucao_entries" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "prontuario_id" "uuid" NOT NULL,
    "module_id" "uuid" NOT NULL,
    "booking_id" "uuid",
    "content" "text",
    "session_date" "date",
    "created_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."prontuario_evolucao_entries" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."prontuario_file_entries" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "prontuario_id" "uuid" NOT NULL,
    "module_id" "uuid" NOT NULL,
    "file_name" "text" NOT NULL,
    "file_path" "text" NOT NULL,
    "file_size" integer,
    "mime_type" "text",
    "uploaded_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."prontuario_file_entries" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."prontuario_module_data" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "prontuario_id" "uuid" NOT NULL,
    "module_id" "uuid" NOT NULL,
    "data" "jsonb" DEFAULT '{}'::"jsonb",
    "updated_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."prontuario_module_data" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."prontuario_note_entries" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "prontuario_id" "uuid" NOT NULL,
    "module_id" "uuid" NOT NULL,
    "content" "text",
    "created_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."prontuario_note_entries" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."prontuario_schema_fields" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "module_id" "uuid" NOT NULL,
    "label" "text" NOT NULL,
    "field_type" "public"."prontuario_field_type" NOT NULL,
    "placeholder" "text",
    "options" "text"[],
    "is_required" boolean DEFAULT false,
    "sort_order" integer DEFAULT 0,
    "col_span" smallint DEFAULT 3,
    CONSTRAINT "prontuario_schema_fields_col_span_check" CHECK ((("col_span" >= 1) AND ("col_span" <= 3)))
);


ALTER TABLE "public"."prontuario_schema_fields" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."prontuario_schema_modules" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "schema_id" "uuid" NOT NULL,
    "module_type" "public"."prontuario_module_type" NOT NULL,
    "title" "text",
    "sort_order" integer DEFAULT 0,
    "config" "jsonb" DEFAULT '{}'::"jsonb"
);


ALTER TABLE "public"."prontuario_schema_modules" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."prontuario_schemas" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "business_id" "uuid" NOT NULL,
    "name" "text" NOT NULL,
    "description" "text",
    "color" "text",
    "icon" "text",
    "is_active" boolean DEFAULT true,
    "sort_order" integer DEFAULT 0,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."prontuario_schemas" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."support_ticket_attachments" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "ticket_id" "uuid" NOT NULL,
    "message_id" "uuid",
    "uploaded_by" "uuid",
    "file_name" "text" NOT NULL,
    "file_size" integer,
    "mime_type" "text",
    "storage_path" "text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."support_ticket_attachments" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."support_ticket_messages" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "ticket_id" "uuid" NOT NULL,
    "sender_user_id" "uuid",
    "sender_role" "text" NOT NULL,
    "message" "text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"(),
    CONSTRAINT "support_ticket_messages_sender_role_check" CHECK (("sender_role" = ANY (ARRAY['user'::"text", 'admin'::"text"])))
);


ALTER TABLE "public"."support_ticket_messages" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."support_tickets" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "ticket_number" bigint NOT NULL,
    "subject" "text" NOT NULL,
    "status" "public"."ticket_status" DEFAULT 'open'::"public"."ticket_status",
    "priority" "public"."ticket_priority" DEFAULT 'normal'::"public"."ticket_priority",
    "sender_type" "public"."ticket_sender_type" NOT NULL,
    "sender_user_id" "uuid",
    "business_id" "uuid",
    "assigned_to" "uuid",
    "resolved_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."support_tickets" OWNER TO "postgres";


ALTER TABLE "public"."support_tickets" ALTER COLUMN "ticket_number" ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME "public"."support_tickets_ticket_number_seq"
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);



CREATE TABLE IF NOT EXISTS "public"."user_person_profiles" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "full_name" "text" NOT NULL,
    "phone" "text",
    "birth_date" "date",
    "address_cep" "text",
    "address_logradouro" "text",
    "address_numero" "text",
    "address_complemento" "text",
    "address_bairro" "text",
    "address_cidade" "text",
    "address_estado" "text",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."user_person_profiles" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."user_profiles" (
    "user_id" "uuid" NOT NULL,
    "full_name" "text",
    "phone" "text",
    "birth_date" "date",
    "address_cep" "text",
    "address_logradouro" "text",
    "address_numero" "text",
    "address_complemento" "text",
    "address_bairro" "text",
    "address_cidade" "text",
    "address_estado" "text",
    "is_business_account" boolean DEFAULT false,
    "updated_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."user_profiles" OWNER TO "postgres";


ALTER TABLE ONLY "public"."admin_audit_logs"
    ADD CONSTRAINT "admin_audit_logs_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."admin_users"
    ADD CONSTRAINT "admin_users_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."booking_data_consents"
    ADD CONSTRAINT "booking_data_consents_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."booking_data_consents"
    ADD CONSTRAINT "booking_data_consents_user_id_business_id_key" UNIQUE ("user_id", "business_id");



ALTER TABLE ONLY "public"."booking_native_notification_logs"
    ADD CONSTRAINT "booking_native_notification_logs_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."booking_requests"
    ADD CONSTRAINT "booking_requests_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."business_account_connections"
    ADD CONSTRAINT "business_account_connections_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."business_closed_dates"
    ADD CONSTRAINT "business_closed_dates_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."business_day_breaks"
    ADD CONSTRAINT "business_day_breaks_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."business_evolution_integrations"
    ADD CONSTRAINT "business_evolution_integrations_business_id_key" UNIQUE ("business_id");



ALTER TABLE ONLY "public"."business_evolution_integrations"
    ADD CONSTRAINT "business_evolution_integrations_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."business_landing_gallery"
    ADD CONSTRAINT "business_landing_gallery_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."business_landing_settings"
    ADD CONSTRAINT "business_landing_settings_pkey" PRIMARY KEY ("business_id");



ALTER TABLE ONLY "public"."business_landing_videos"
    ADD CONSTRAINT "business_landing_videos_business_id_slot_key" UNIQUE ("business_id", "slot");



ALTER TABLE ONLY "public"."business_landing_videos"
    ADD CONSTRAINT "business_landing_videos_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."business_locations"
    ADD CONSTRAINT "business_locations_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."business_professional_private"
    ADD CONSTRAINT "business_professional_private_pkey" PRIMARY KEY ("professional_id");



ALTER TABLE ONLY "public"."business_professionals"
    ADD CONSTRAINT "business_professionals_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."business_reviews"
    ADD CONSTRAINT "business_reviews_business_id_user_id_key" UNIQUE ("business_id", "user_id");



ALTER TABLE ONLY "public"."business_reviews"
    ADD CONSTRAINT "business_reviews_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."business_schedule_blocks"
    ADD CONSTRAINT "business_schedule_blocks_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."business_services"
    ADD CONSTRAINT "business_services_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."business_working_days"
    ADD CONSTRAINT "business_working_days_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."businesses"
    ADD CONSTRAINT "businesses_cnpj_key" UNIQUE ("cnpj");



ALTER TABLE ONLY "public"."businesses"
    ADD CONSTRAINT "businesses_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."businesses"
    ADD CONSTRAINT "businesses_slug_key" UNIQUE ("slug");



ALTER TABLE ONLY "public"."global_booking_notification_templates"
    ADD CONSTRAINT "global_booking_notification_templates_event_audience_key" UNIQUE ("event", "audience");



ALTER TABLE ONLY "public"."global_booking_notification_templates"
    ADD CONSTRAINT "global_booking_notification_templates_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."help_articles"
    ADD CONSTRAINT "help_articles_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."help_articles"
    ADD CONSTRAINT "help_articles_slug_key" UNIQUE ("slug");



ALTER TABLE ONLY "public"."manual_patients"
    ADD CONSTRAINT "manual_patients_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."patient_files"
    ADD CONSTRAINT "patient_files_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."patient_notes"
    ADD CONSTRAINT "patient_notes_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."patient_prontuarios"
    ADD CONSTRAINT "patient_prontuarios_business_id_schema_id_patient_phone_key" UNIQUE ("business_id", "schema_id", "patient_phone");



ALTER TABLE ONLY "public"."patient_prontuarios"
    ADD CONSTRAINT "patient_prontuarios_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."professional_invites"
    ADD CONSTRAINT "professional_invites_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."professional_schedules"
    ADD CONSTRAINT "professional_schedules_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."professional_services"
    ADD CONSTRAINT "professional_services_pkey" PRIMARY KEY ("professional_id", "service_id");



ALTER TABLE ONLY "public"."prontuario_evolucao_entries"
    ADD CONSTRAINT "prontuario_evolucao_entries_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."prontuario_file_entries"
    ADD CONSTRAINT "prontuario_file_entries_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."prontuario_module_data"
    ADD CONSTRAINT "prontuario_module_data_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."prontuario_module_data"
    ADD CONSTRAINT "prontuario_module_data_prontuario_id_module_id_key" UNIQUE ("prontuario_id", "module_id");



ALTER TABLE ONLY "public"."prontuario_note_entries"
    ADD CONSTRAINT "prontuario_note_entries_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."prontuario_schema_fields"
    ADD CONSTRAINT "prontuario_schema_fields_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."prontuario_schema_modules"
    ADD CONSTRAINT "prontuario_schema_modules_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."prontuario_schemas"
    ADD CONSTRAINT "prontuario_schemas_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."support_ticket_attachments"
    ADD CONSTRAINT "support_ticket_attachments_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."support_ticket_messages"
    ADD CONSTRAINT "support_ticket_messages_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."support_tickets"
    ADD CONSTRAINT "support_tickets_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."user_person_profiles"
    ADD CONSTRAINT "user_person_profiles_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."user_profiles"
    ADD CONSTRAINT "user_profiles_pkey" PRIMARY KEY ("user_id");



CREATE UNIQUE INDEX "bac_active_connection_unique" ON "public"."business_account_connections" USING "btree" ("invited_email", "business_id") WHERE ("status" <> 'rejected'::"text");



CREATE INDEX "booking_native_notification_logs_business_id_idx" ON "public"."booking_native_notification_logs" USING "btree" ("business_id");



CREATE INDEX "booking_native_notification_logs_created_at_desc_idx" ON "public"."booking_native_notification_logs" USING "btree" ("created_at" DESC);



CREATE INDEX "booking_requests_business_id_idx" ON "public"."booking_requests" USING "btree" ("business_id");



CREATE INDEX "booking_requests_user_id_idx" ON "public"."booking_requests" USING "btree" ("user_id");



CREATE UNIQUE INDEX "business_closed_dates_uid_global" ON "public"."business_closed_dates" USING "btree" ("business_id", "date", COALESCE(("location_id")::"text", ''::"text")) WHERE ("professional_id" IS NULL);



CREATE UNIQUE INDEX "business_closed_dates_uid_prof" ON "public"."business_closed_dates" USING "btree" ("business_id", "date", COALESCE(("location_id")::"text", ''::"text"), "professional_id") WHERE ("professional_id" IS NOT NULL);



CREATE INDEX "business_landing_gallery_business_idx" ON "public"."business_landing_gallery" USING "btree" ("business_id", "sort_order");



CREATE INDEX "business_landing_videos_business_idx" ON "public"."business_landing_videos" USING "btree" ("business_id", "slot");



CREATE UNIQUE INDEX "business_locations_one_main" ON "public"."business_locations" USING "btree" ("business_id") WHERE ("is_main" = true);



CREATE INDEX "business_professional_private_prof_idx" ON "public"."business_professional_private" USING "btree" ("professional_id");



CREATE INDEX "business_schedule_blocks_business_date_idx" ON "public"."business_schedule_blocks" USING "btree" ("business_id", "blocked_date");



CREATE INDEX "businesses_user_id_idx" ON "public"."businesses" USING "btree" ("user_id");



CREATE INDEX "idx_global_booking_notification_templates_event" ON "public"."global_booking_notification_templates" USING "btree" ("event");



CREATE UNIQUE INDEX "manual_patients_business_phone_unique" ON "public"."manual_patients" USING "btree" ("business_id", "patient_phone");



CREATE INDEX "patient_files_business_phone_idx" ON "public"."patient_files" USING "btree" ("business_id", "patient_phone");



CREATE INDEX "patient_notes_business_phone_idx" ON "public"."patient_notes" USING "btree" ("business_id", "patient_phone");



CREATE UNIQUE INDEX "prof_invites_one_pending_per_prof" ON "public"."professional_invites" USING "btree" ("professional_id") WHERE ("status" = 'pending'::"text");



CREATE UNIQUE INDEX "prof_sched_global_unique" ON "public"."professional_schedules" USING "btree" ("professional_id", "day_of_week", "segment_index") WHERE ("location_id" IS NULL);



CREATE UNIQUE INDEX "prof_sched_location_unique" ON "public"."professional_schedules" USING "btree" ("professional_id", "location_id", "day_of_week", "segment_index") WHERE ("location_id" IS NOT NULL);



CREATE INDEX "professionals_linked_user_idx" ON "public"."business_professionals" USING "btree" ("linked_user_id");



CREATE UNIQUE INDEX "professionals_linked_user_unique" ON "public"."business_professionals" USING "btree" ("linked_user_id") WHERE ("linked_user_id" IS NOT NULL);



CREATE UNIQUE INDEX "working_days_global_unique" ON "public"."business_working_days" USING "btree" ("business_id", "day_of_week") WHERE ("location_id" IS NULL);



CREATE UNIQUE INDEX "working_days_location_unique" ON "public"."business_working_days" USING "btree" ("business_id", "location_id", "day_of_week") WHERE ("location_id" IS NOT NULL);



CREATE OR REPLACE TRIGGER "trg_admin_users_updated_at" BEFORE UPDATE ON "public"."admin_users" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "trg_business_landing_settings_updated_at" BEFORE UPDATE ON "public"."business_landing_settings" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "trg_business_professionals_practice_areas_search" BEFORE INSERT OR UPDATE OF "practice_areas" ON "public"."business_professionals" FOR EACH ROW EXECUTE FUNCTION "public"."set_practice_areas_search"();



CREATE OR REPLACE TRIGGER "trg_businesses_practice_areas_search" BEFORE INSERT OR UPDATE OF "practice_areas" ON "public"."businesses" FOR EACH ROW EXECUTE FUNCTION "public"."set_practice_areas_search"();



CREATE OR REPLACE TRIGGER "trg_businesses_updated_at" BEFORE UPDATE ON "public"."businesses" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "trg_evolution_integrations_updated_at" BEFORE UPDATE ON "public"."business_evolution_integrations" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "trg_global_booking_notification_templates_updated_at" BEFORE UPDATE ON "public"."global_booking_notification_templates" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "trg_help_articles_updated_at" BEFORE UPDATE ON "public"."help_articles" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "trg_prontuario_schemas_updated_at" BEFORE UPDATE ON "public"."prontuario_schemas" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "trg_support_tickets_updated_at" BEFORE UPDATE ON "public"."support_tickets" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "trg_user_person_profiles_updated_at" BEFORE UPDATE ON "public"."user_person_profiles" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "trg_user_profiles_updated_at" BEFORE UPDATE ON "public"."user_profiles" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



ALTER TABLE ONLY "public"."admin_audit_logs"
    ADD CONSTRAINT "admin_audit_logs_admin_user_id_fkey" FOREIGN KEY ("admin_user_id") REFERENCES "public"."admin_users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."admin_users"
    ADD CONSTRAINT "admin_users_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."admin_users"
    ADD CONSTRAINT "admin_users_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."booking_data_consents"
    ADD CONSTRAINT "booking_data_consents_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."booking_data_consents"
    ADD CONSTRAINT "booking_data_consents_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."booking_native_notification_logs"
    ADD CONSTRAINT "booking_native_notification_logs_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."booking_requests"
    ADD CONSTRAINT "booking_requests_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."booking_requests"
    ADD CONSTRAINT "booking_requests_location_id_fkey" FOREIGN KEY ("location_id") REFERENCES "public"."business_locations"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."booking_requests"
    ADD CONSTRAINT "booking_requests_person_profile_id_fkey" FOREIGN KEY ("person_profile_id") REFERENCES "public"."user_person_profiles"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."booking_requests"
    ADD CONSTRAINT "booking_requests_professional_id_fkey" FOREIGN KEY ("professional_id") REFERENCES "public"."business_professionals"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."booking_requests"
    ADD CONSTRAINT "booking_requests_service_id_fkey" FOREIGN KEY ("service_id") REFERENCES "public"."business_services"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."booking_requests"
    ADD CONSTRAINT "booking_requests_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."business_account_connections"
    ADD CONSTRAINT "business_account_connections_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."business_account_connections"
    ADD CONSTRAINT "business_account_connections_invited_user_id_fkey" FOREIGN KEY ("invited_user_id") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."business_closed_dates"
    ADD CONSTRAINT "business_closed_dates_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."business_closed_dates"
    ADD CONSTRAINT "business_closed_dates_location_id_fkey" FOREIGN KEY ("location_id") REFERENCES "public"."business_locations"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."business_closed_dates"
    ADD CONSTRAINT "business_closed_dates_professional_id_fkey" FOREIGN KEY ("professional_id") REFERENCES "public"."business_professionals"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."business_day_breaks"
    ADD CONSTRAINT "business_day_breaks_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."business_day_breaks"
    ADD CONSTRAINT "business_day_breaks_location_id_fkey" FOREIGN KEY ("location_id") REFERENCES "public"."business_locations"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."business_evolution_integrations"
    ADD CONSTRAINT "business_evolution_integrations_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."business_landing_gallery"
    ADD CONSTRAINT "business_landing_gallery_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."business_landing_settings"
    ADD CONSTRAINT "business_landing_settings_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."business_landing_videos"
    ADD CONSTRAINT "business_landing_videos_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."business_locations"
    ADD CONSTRAINT "business_locations_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."business_professional_private"
    ADD CONSTRAINT "business_professional_private_professional_id_fkey" FOREIGN KEY ("professional_id") REFERENCES "public"."business_professionals"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."business_professionals"
    ADD CONSTRAINT "business_professionals_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."business_professionals"
    ADD CONSTRAINT "business_professionals_linked_user_id_fkey" FOREIGN KEY ("linked_user_id") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."business_reviews"
    ADD CONSTRAINT "business_reviews_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."business_reviews"
    ADD CONSTRAINT "business_reviews_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."business_schedule_blocks"
    ADD CONSTRAINT "business_schedule_blocks_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."business_schedule_blocks"
    ADD CONSTRAINT "business_schedule_blocks_location_id_fkey" FOREIGN KEY ("location_id") REFERENCES "public"."business_locations"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."business_schedule_blocks"
    ADD CONSTRAINT "business_schedule_blocks_professional_id_fkey" FOREIGN KEY ("professional_id") REFERENCES "public"."business_professionals"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."business_services"
    ADD CONSTRAINT "business_services_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."business_working_days"
    ADD CONSTRAINT "business_working_days_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."business_working_days"
    ADD CONSTRAINT "business_working_days_location_id_fkey" FOREIGN KEY ("location_id") REFERENCES "public"."business_locations"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."businesses"
    ADD CONSTRAINT "businesses_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."help_articles"
    ADD CONSTRAINT "help_articles_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."manual_patients"
    ADD CONSTRAINT "manual_patients_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."patient_files"
    ADD CONSTRAINT "patient_files_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."patient_files"
    ADD CONSTRAINT "patient_files_uploaded_by_fkey" FOREIGN KEY ("uploaded_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."patient_notes"
    ADD CONSTRAINT "patient_notes_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."patient_notes"
    ADD CONSTRAINT "patient_notes_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."patient_prontuarios"
    ADD CONSTRAINT "patient_prontuarios_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."patient_prontuarios"
    ADD CONSTRAINT "patient_prontuarios_schema_id_fkey" FOREIGN KEY ("schema_id") REFERENCES "public"."prontuario_schemas"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."professional_invites"
    ADD CONSTRAINT "professional_invites_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."professional_invites"
    ADD CONSTRAINT "professional_invites_professional_id_fkey" FOREIGN KEY ("professional_id") REFERENCES "public"."business_professionals"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."professional_schedules"
    ADD CONSTRAINT "professional_schedules_location_id_fkey" FOREIGN KEY ("location_id") REFERENCES "public"."business_locations"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."professional_schedules"
    ADD CONSTRAINT "professional_schedules_professional_id_fkey" FOREIGN KEY ("professional_id") REFERENCES "public"."business_professionals"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."professional_services"
    ADD CONSTRAINT "professional_services_professional_id_fkey" FOREIGN KEY ("professional_id") REFERENCES "public"."business_professionals"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."professional_services"
    ADD CONSTRAINT "professional_services_service_id_fkey" FOREIGN KEY ("service_id") REFERENCES "public"."business_services"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."prontuario_evolucao_entries"
    ADD CONSTRAINT "prontuario_evolucao_entries_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "public"."booking_requests"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."prontuario_evolucao_entries"
    ADD CONSTRAINT "prontuario_evolucao_entries_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."prontuario_evolucao_entries"
    ADD CONSTRAINT "prontuario_evolucao_entries_module_id_fkey" FOREIGN KEY ("module_id") REFERENCES "public"."prontuario_schema_modules"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."prontuario_evolucao_entries"
    ADD CONSTRAINT "prontuario_evolucao_entries_prontuario_id_fkey" FOREIGN KEY ("prontuario_id") REFERENCES "public"."patient_prontuarios"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."prontuario_file_entries"
    ADD CONSTRAINT "prontuario_file_entries_module_id_fkey" FOREIGN KEY ("module_id") REFERENCES "public"."prontuario_schema_modules"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."prontuario_file_entries"
    ADD CONSTRAINT "prontuario_file_entries_prontuario_id_fkey" FOREIGN KEY ("prontuario_id") REFERENCES "public"."patient_prontuarios"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."prontuario_file_entries"
    ADD CONSTRAINT "prontuario_file_entries_uploaded_by_fkey" FOREIGN KEY ("uploaded_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."prontuario_module_data"
    ADD CONSTRAINT "prontuario_module_data_module_id_fkey" FOREIGN KEY ("module_id") REFERENCES "public"."prontuario_schema_modules"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."prontuario_module_data"
    ADD CONSTRAINT "prontuario_module_data_prontuario_id_fkey" FOREIGN KEY ("prontuario_id") REFERENCES "public"."patient_prontuarios"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."prontuario_note_entries"
    ADD CONSTRAINT "prontuario_note_entries_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."prontuario_note_entries"
    ADD CONSTRAINT "prontuario_note_entries_module_id_fkey" FOREIGN KEY ("module_id") REFERENCES "public"."prontuario_schema_modules"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."prontuario_note_entries"
    ADD CONSTRAINT "prontuario_note_entries_prontuario_id_fkey" FOREIGN KEY ("prontuario_id") REFERENCES "public"."patient_prontuarios"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."prontuario_schema_fields"
    ADD CONSTRAINT "prontuario_schema_fields_module_id_fkey" FOREIGN KEY ("module_id") REFERENCES "public"."prontuario_schema_modules"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."prontuario_schema_modules"
    ADD CONSTRAINT "prontuario_schema_modules_schema_id_fkey" FOREIGN KEY ("schema_id") REFERENCES "public"."prontuario_schemas"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."prontuario_schemas"
    ADD CONSTRAINT "prontuario_schemas_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."support_ticket_attachments"
    ADD CONSTRAINT "support_ticket_attachments_message_id_fkey" FOREIGN KEY ("message_id") REFERENCES "public"."support_ticket_messages"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."support_ticket_attachments"
    ADD CONSTRAINT "support_ticket_attachments_ticket_id_fkey" FOREIGN KEY ("ticket_id") REFERENCES "public"."support_tickets"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."support_ticket_attachments"
    ADD CONSTRAINT "support_ticket_attachments_uploaded_by_fkey" FOREIGN KEY ("uploaded_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."support_ticket_messages"
    ADD CONSTRAINT "support_ticket_messages_sender_user_id_fkey" FOREIGN KEY ("sender_user_id") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."support_ticket_messages"
    ADD CONSTRAINT "support_ticket_messages_ticket_id_fkey" FOREIGN KEY ("ticket_id") REFERENCES "public"."support_tickets"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."support_tickets"
    ADD CONSTRAINT "support_tickets_assigned_to_fkey" FOREIGN KEY ("assigned_to") REFERENCES "public"."admin_users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."support_tickets"
    ADD CONSTRAINT "support_tickets_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."support_tickets"
    ADD CONSTRAINT "support_tickets_sender_user_id_fkey" FOREIGN KEY ("sender_user_id") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."user_person_profiles"
    ADD CONSTRAINT "user_person_profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."user_profiles"
    ADD CONSTRAINT "user_profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



CREATE POLICY "Admin: full access" ON "public"."support_ticket_attachments" USING ((EXISTS ( SELECT 1
   FROM "public"."admin_users"
  WHERE (("admin_users"."user_id" = "auth"."uid"()) AND ("admin_users"."is_active" = true)))));



CREATE POLICY "Admin: full access" ON "public"."support_ticket_messages" USING ((EXISTS ( SELECT 1
   FROM "public"."admin_users"
  WHERE (("admin_users"."user_id" = "auth"."uid"()) AND ("admin_users"."is_active" = true)))));



CREATE POLICY "Admin: full access" ON "public"."support_tickets" USING ((EXISTS ( SELECT 1
   FROM "public"."admin_users"
  WHERE (("admin_users"."user_id" = "auth"."uid"()) AND ("admin_users"."is_active" = true)))));



CREATE POLICY "Admin: view admin users" ON "public"."admin_users" FOR SELECT USING (("public"."get_my_admin_role"() IS NOT NULL));



CREATE POLICY "Invited user: respond to own pending connection" ON "public"."business_account_connections" FOR UPDATE USING (((("lower"("invited_email") = "lower"(("auth"."jwt"() ->> 'email'::"text"))) OR ("invited_user_id" = "auth"."uid"())) AND ("status" = 'pending'::"text"))) WITH CHECK ((("lower"("invited_email") = "lower"(("auth"."jwt"() ->> 'email'::"text"))) OR ("invited_user_id" = "auth"."uid"())));



CREATE POLICY "Invited user: respond to own pending invite" ON "public"."professional_invites" FOR UPDATE USING ((("lower"("invited_email") = "lower"(("auth"."jwt"() ->> 'email'::"text"))) AND ("status" = 'pending'::"text"))) WITH CHECK (("lower"("invited_email") = "lower"(("auth"."jwt"() ->> 'email'::"text"))));



CREATE POLICY "Invited user: view own connection" ON "public"."business_account_connections" FOR SELECT USING ((("lower"("invited_email") = "lower"(("auth"."jwt"() ->> 'email'::"text"))) OR ("invited_user_id" = "auth"."uid"())));



CREATE POLICY "Invited user: view own invite" ON "public"."professional_invites" FOR SELECT USING (("lower"("invited_email") = "lower"(("auth"."jwt"() ->> 'email'::"text"))));



CREATE POLICY "Linked professional: access own patient evolucao" ON "public"."prontuario_evolucao_entries" USING ((EXISTS ( SELECT 1
   FROM ("public"."patient_prontuarios" "pp"
     JOIN "public"."business_professionals" "bp" ON (("bp"."business_id" = "pp"."business_id")))
  WHERE (("pp"."id" = "prontuario_evolucao_entries"."prontuario_id") AND ("bp"."linked_user_id" = "auth"."uid"()) AND (EXISTS ( SELECT 1
           FROM "public"."booking_requests" "br"
          WHERE (("br"."business_id" = "pp"."business_id") AND ("br"."patient_phone" = "pp"."patient_phone") AND ("br"."professional_id" = "bp"."id"))))))));



CREATE POLICY "Linked professional: access own patient files" ON "public"."prontuario_file_entries" USING ((EXISTS ( SELECT 1
   FROM ("public"."patient_prontuarios" "pp"
     JOIN "public"."business_professionals" "bp" ON (("bp"."business_id" = "pp"."business_id")))
  WHERE (("pp"."id" = "prontuario_file_entries"."prontuario_id") AND ("bp"."linked_user_id" = "auth"."uid"()) AND (EXISTS ( SELECT 1
           FROM "public"."booking_requests" "br"
          WHERE (("br"."business_id" = "pp"."business_id") AND ("br"."patient_phone" = "pp"."patient_phone") AND ("br"."professional_id" = "bp"."id"))))))));



CREATE POLICY "Linked professional: access own patient module data" ON "public"."prontuario_module_data" USING ((EXISTS ( SELECT 1
   FROM ("public"."patient_prontuarios" "pp"
     JOIN "public"."business_professionals" "bp" ON (("bp"."business_id" = "pp"."business_id")))
  WHERE (("pp"."id" = "prontuario_module_data"."prontuario_id") AND ("bp"."linked_user_id" = "auth"."uid"()) AND (EXISTS ( SELECT 1
           FROM "public"."booking_requests" "br"
          WHERE (("br"."business_id" = "pp"."business_id") AND ("br"."patient_phone" = "pp"."patient_phone") AND ("br"."professional_id" = "bp"."id"))))))));



CREATE POLICY "Linked professional: access own patient notes" ON "public"."prontuario_note_entries" USING ((EXISTS ( SELECT 1
   FROM ("public"."patient_prontuarios" "pp"
     JOIN "public"."business_professionals" "bp" ON (("bp"."business_id" = "pp"."business_id")))
  WHERE (("pp"."id" = "prontuario_note_entries"."prontuario_id") AND ("bp"."linked_user_id" = "auth"."uid"()) AND (EXISTS ( SELECT 1
           FROM "public"."booking_requests" "br"
          WHERE (("br"."business_id" = "pp"."business_id") AND ("br"."patient_phone" = "pp"."patient_phone") AND ("br"."professional_id" = "bp"."id"))))))));



CREATE POLICY "Linked professional: access own patient prontuarios" ON "public"."patient_prontuarios" USING ((EXISTS ( SELECT 1
   FROM "public"."business_professionals" "bp"
  WHERE (("bp"."business_id" = "patient_prontuarios"."business_id") AND ("bp"."linked_user_id" = "auth"."uid"()) AND (EXISTS ( SELECT 1
           FROM "public"."booking_requests" "br"
          WHERE (("br"."business_id" = "patient_prontuarios"."business_id") AND ("br"."patient_phone" = "patient_prontuarios"."patient_phone") AND ("br"."professional_id" = "bp"."id"))))))));



CREATE POLICY "Linked professional: access patient files" ON "public"."patient_files" USING ((EXISTS ( SELECT 1
   FROM "public"."business_professionals" "bp"
  WHERE (("bp"."business_id" = "patient_files"."business_id") AND ("bp"."linked_user_id" = "auth"."uid"()) AND (EXISTS ( SELECT 1
           FROM "public"."booking_requests" "br"
          WHERE (("br"."business_id" = "patient_files"."business_id") AND ("br"."patient_phone" = "patient_files"."patient_phone") AND ("br"."professional_id" = "bp"."id"))))))));



CREATE POLICY "Linked professional: access patient notes" ON "public"."patient_notes" USING ((EXISTS ( SELECT 1
   FROM "public"."business_professionals" "bp"
  WHERE (("bp"."business_id" = "patient_notes"."business_id") AND ("bp"."linked_user_id" = "auth"."uid"()) AND (EXISTS ( SELECT 1
           FROM "public"."booking_requests" "br"
          WHERE (("br"."business_id" = "patient_notes"."business_id") AND ("br"."patient_phone" = "patient_notes"."patient_phone") AND ("br"."professional_id" = "bp"."id"))))))));



CREATE POLICY "Linked professional: full schedule blocks within business" ON "public"."business_schedule_blocks" USING ((EXISTS ( SELECT 1
   FROM "public"."business_professionals" "bp"
  WHERE (("bp"."linked_user_id" = "auth"."uid"()) AND ("bp"."business_id" = "business_schedule_blocks"."business_id")))));



CREATE POLICY "Linked professional: insert bookings" ON "public"."booking_requests" FOR INSERT WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."business_professionals"
  WHERE (("business_professionals"."id" = "booking_requests"."professional_id") AND ("business_professionals"."linked_user_id" = "auth"."uid"())))));



CREATE POLICY "Linked professional: manage manual patients" ON "public"."manual_patients" USING ((EXISTS ( SELECT 1
   FROM "public"."business_professionals"
  WHERE (("business_professionals"."business_id" = "manual_patients"."business_id") AND ("business_professionals"."linked_user_id" = "auth"."uid"())))));



CREATE POLICY "Linked professional: manage own schedule" ON "public"."professional_schedules" USING ((EXISTS ( SELECT 1
   FROM "public"."business_professionals"
  WHERE (("business_professionals"."id" = "professional_schedules"."professional_id") AND ("business_professionals"."linked_user_id" = "auth"."uid"())))));



CREATE POLICY "Linked professional: manage own services" ON "public"."professional_services" USING ((EXISTS ( SELECT 1
   FROM "public"."business_professionals"
  WHERE (("business_professionals"."id" = "professional_services"."professional_id") AND ("business_professionals"."linked_user_id" = "auth"."uid"())))));



CREATE POLICY "Linked professional: read business schemas" ON "public"."prontuario_schemas" FOR SELECT USING ((EXISTS ( SELECT 1
   FROM "public"."business_professionals"
  WHERE (("business_professionals"."business_id" = "prontuario_schemas"."business_id") AND ("business_professionals"."linked_user_id" = "auth"."uid"())))));



CREATE POLICY "Linked professional: read patient consents" ON "public"."booking_data_consents" FOR SELECT USING ((EXISTS ( SELECT 1
   FROM "public"."business_professionals" "bp"
  WHERE (("bp"."business_id" = "booking_data_consents"."business_id") AND ("bp"."linked_user_id" = "auth"."uid"()) AND (EXISTS ( SELECT 1
           FROM "public"."booking_requests" "br"
          WHERE (("br"."user_id" = "booking_data_consents"."user_id") AND ("br"."business_id" = "booking_data_consents"."business_id") AND ("br"."professional_id" = "bp"."id"))))))));



CREATE POLICY "Linked professional: read schema fields" ON "public"."prontuario_schema_fields" FOR SELECT USING ((EXISTS ( SELECT 1
   FROM (("public"."prontuario_schema_modules" "psm"
     JOIN "public"."prontuario_schemas" "ps" ON (("ps"."id" = "psm"."schema_id")))
     JOIN "public"."business_professionals" "bp" ON (("bp"."business_id" = "ps"."business_id")))
  WHERE (("psm"."id" = "prontuario_schema_fields"."module_id") AND ("bp"."linked_user_id" = "auth"."uid"())))));



CREATE POLICY "Linked professional: read schema modules" ON "public"."prontuario_schema_modules" FOR SELECT USING ((EXISTS ( SELECT 1
   FROM ("public"."prontuario_schemas" "ps"
     JOIN "public"."business_professionals" "bp" ON (("bp"."business_id" = "ps"."business_id")))
  WHERE (("ps"."id" = "prontuario_schema_modules"."schema_id") AND ("bp"."linked_user_id" = "auth"."uid"())))));



CREATE POLICY "Linked professional: update own professional bookings" ON "public"."booking_requests" FOR UPDATE USING ((EXISTS ( SELECT 1
   FROM "public"."business_professionals"
  WHERE (("business_professionals"."id" = "booking_requests"."professional_id") AND ("business_professionals"."linked_user_id" = "auth"."uid"())))));



CREATE POLICY "Linked professional: view own professional bookings" ON "public"."booking_requests" FOR SELECT USING ((EXISTS ( SELECT 1
   FROM "public"."business_professionals"
  WHERE (("business_professionals"."id" = "booking_requests"."professional_id") AND ("business_professionals"."linked_user_id" = "auth"."uid"())))));



CREATE POLICY "Linked professional: view own row" ON "public"."business_professionals" FOR SELECT USING (("linked_user_id" = "auth"."uid"()));



CREATE POLICY "Owner: full access" ON "public"."booking_requests" USING ((EXISTS ( SELECT 1
   FROM "public"."businesses"
  WHERE (("businesses"."id" = "booking_requests"."business_id") AND ("businesses"."user_id" = "auth"."uid"())))));



CREATE POLICY "Owner: full access" ON "public"."business_account_connections" USING ((EXISTS ( SELECT 1
   FROM "public"."businesses"
  WHERE (("businesses"."id" = "business_account_connections"."business_id") AND ("businesses"."user_id" = "auth"."uid"())))));



CREATE POLICY "Owner: full access" ON "public"."business_closed_dates" USING ((EXISTS ( SELECT 1
   FROM "public"."businesses"
  WHERE (("businesses"."id" = "business_closed_dates"."business_id") AND ("businesses"."user_id" = "auth"."uid"())))));



CREATE POLICY "Owner: full access" ON "public"."business_day_breaks" USING ((EXISTS ( SELECT 1
   FROM "public"."businesses"
  WHERE (("businesses"."id" = "business_day_breaks"."business_id") AND ("businesses"."user_id" = "auth"."uid"())))));



CREATE POLICY "Owner: full access" ON "public"."business_evolution_integrations" USING ((EXISTS ( SELECT 1
   FROM "public"."businesses"
  WHERE (("businesses"."id" = "business_evolution_integrations"."business_id") AND ("businesses"."user_id" = "auth"."uid"())))));



CREATE POLICY "Owner: full access" ON "public"."business_landing_gallery" USING ((EXISTS ( SELECT 1
   FROM "public"."businesses"
  WHERE (("businesses"."id" = "business_landing_gallery"."business_id") AND ("businesses"."user_id" = "auth"."uid"()))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."businesses"
  WHERE (("businesses"."id" = "business_landing_gallery"."business_id") AND ("businesses"."user_id" = "auth"."uid"())))));



CREATE POLICY "Owner: full access" ON "public"."business_landing_settings" USING ((EXISTS ( SELECT 1
   FROM "public"."businesses"
  WHERE (("businesses"."id" = "business_landing_settings"."business_id") AND ("businesses"."user_id" = "auth"."uid"()))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."businesses"
  WHERE (("businesses"."id" = "business_landing_settings"."business_id") AND ("businesses"."user_id" = "auth"."uid"())))));



CREATE POLICY "Owner: full access" ON "public"."business_landing_videos" USING ((EXISTS ( SELECT 1
   FROM "public"."businesses"
  WHERE (("businesses"."id" = "business_landing_videos"."business_id") AND ("businesses"."user_id" = "auth"."uid"()))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."businesses"
  WHERE (("businesses"."id" = "business_landing_videos"."business_id") AND ("businesses"."user_id" = "auth"."uid"())))));



CREATE POLICY "Owner: full access" ON "public"."business_locations" USING ((EXISTS ( SELECT 1
   FROM "public"."businesses"
  WHERE (("businesses"."id" = "business_locations"."business_id") AND ("businesses"."user_id" = "auth"."uid"())))));



CREATE POLICY "Owner: full access" ON "public"."business_professionals" USING ((EXISTS ( SELECT 1
   FROM "public"."businesses"
  WHERE (("businesses"."id" = "business_professionals"."business_id") AND ("businesses"."user_id" = "auth"."uid"())))));



CREATE POLICY "Owner: full access" ON "public"."business_services" USING ((EXISTS ( SELECT 1
   FROM "public"."businesses"
  WHERE (("businesses"."id" = "business_services"."business_id") AND ("businesses"."user_id" = "auth"."uid"())))));



CREATE POLICY "Owner: full access" ON "public"."business_working_days" USING ((EXISTS ( SELECT 1
   FROM "public"."businesses"
  WHERE (("businesses"."id" = "business_working_days"."business_id") AND ("businesses"."user_id" = "auth"."uid"())))));



CREATE POLICY "Owner: full access" ON "public"."businesses" USING (("auth"."uid"() = "user_id")) WITH CHECK (("auth"."uid"() = "user_id"));



CREATE POLICY "Owner: full access" ON "public"."manual_patients" USING ((EXISTS ( SELECT 1
   FROM "public"."businesses"
  WHERE (("businesses"."id" = "manual_patients"."business_id") AND ("businesses"."user_id" = "auth"."uid"())))));



CREATE POLICY "Owner: full access" ON "public"."patient_files" USING ((EXISTS ( SELECT 1
   FROM "public"."businesses"
  WHERE (("businesses"."id" = "patient_files"."business_id") AND ("businesses"."user_id" = "auth"."uid"())))));



CREATE POLICY "Owner: full access" ON "public"."patient_notes" USING ((EXISTS ( SELECT 1
   FROM "public"."businesses"
  WHERE (("businesses"."id" = "patient_notes"."business_id") AND ("businesses"."user_id" = "auth"."uid"())))));



CREATE POLICY "Owner: full access" ON "public"."patient_prontuarios" USING ((EXISTS ( SELECT 1
   FROM "public"."businesses"
  WHERE (("businesses"."id" = "patient_prontuarios"."business_id") AND ("businesses"."user_id" = "auth"."uid"())))));



CREATE POLICY "Owner: full access" ON "public"."professional_invites" USING ((EXISTS ( SELECT 1
   FROM "public"."businesses"
  WHERE (("businesses"."id" = "professional_invites"."business_id") AND ("businesses"."user_id" = "auth"."uid"())))));



CREATE POLICY "Owner: full access" ON "public"."professional_schedules" USING ((EXISTS ( SELECT 1
   FROM ("public"."business_professionals" "bp"
     JOIN "public"."businesses" "b" ON (("b"."id" = "bp"."business_id")))
  WHERE (("bp"."id" = "professional_schedules"."professional_id") AND ("b"."user_id" = "auth"."uid"())))));



CREATE POLICY "Owner: full access" ON "public"."professional_services" USING ((EXISTS ( SELECT 1
   FROM ("public"."business_professionals" "bp"
     JOIN "public"."businesses" "b" ON (("b"."id" = "bp"."business_id")))
  WHERE (("bp"."id" = "professional_services"."professional_id") AND ("b"."user_id" = "auth"."uid"())))));



CREATE POLICY "Owner: full access" ON "public"."prontuario_evolucao_entries" USING ((EXISTS ( SELECT 1
   FROM ("public"."patient_prontuarios" "pp"
     JOIN "public"."businesses" "b" ON (("b"."id" = "pp"."business_id")))
  WHERE (("pp"."id" = "prontuario_evolucao_entries"."prontuario_id") AND ("b"."user_id" = "auth"."uid"())))));



CREATE POLICY "Owner: full access" ON "public"."prontuario_file_entries" USING ((EXISTS ( SELECT 1
   FROM ("public"."patient_prontuarios" "pp"
     JOIN "public"."businesses" "b" ON (("b"."id" = "pp"."business_id")))
  WHERE (("pp"."id" = "prontuario_file_entries"."prontuario_id") AND ("b"."user_id" = "auth"."uid"())))));



CREATE POLICY "Owner: full access" ON "public"."prontuario_module_data" USING ((EXISTS ( SELECT 1
   FROM ("public"."patient_prontuarios" "pp"
     JOIN "public"."businesses" "b" ON (("b"."id" = "pp"."business_id")))
  WHERE (("pp"."id" = "prontuario_module_data"."prontuario_id") AND ("b"."user_id" = "auth"."uid"())))));



CREATE POLICY "Owner: full access" ON "public"."prontuario_note_entries" USING ((EXISTS ( SELECT 1
   FROM ("public"."patient_prontuarios" "pp"
     JOIN "public"."businesses" "b" ON (("b"."id" = "pp"."business_id")))
  WHERE (("pp"."id" = "prontuario_note_entries"."prontuario_id") AND ("b"."user_id" = "auth"."uid"())))));



CREATE POLICY "Owner: full access" ON "public"."prontuario_schema_fields" USING ((EXISTS ( SELECT 1
   FROM (("public"."prontuario_schema_modules" "psm"
     JOIN "public"."prontuario_schemas" "ps" ON (("ps"."id" = "psm"."schema_id")))
     JOIN "public"."businesses" "b" ON (("b"."id" = "ps"."business_id")))
  WHERE (("psm"."id" = "prontuario_schema_fields"."module_id") AND ("b"."user_id" = "auth"."uid"())))));



CREATE POLICY "Owner: full access" ON "public"."prontuario_schema_modules" USING ((EXISTS ( SELECT 1
   FROM ("public"."prontuario_schemas" "ps"
     JOIN "public"."businesses" "b" ON (("b"."id" = "ps"."business_id")))
  WHERE (("ps"."id" = "prontuario_schema_modules"."schema_id") AND ("b"."user_id" = "auth"."uid"())))));



CREATE POLICY "Owner: full access" ON "public"."prontuario_schemas" USING ((EXISTS ( SELECT 1
   FROM "public"."businesses"
  WHERE (("businesses"."id" = "prontuario_schemas"."business_id") AND ("businesses"."user_id" = "auth"."uid"())))));



CREATE POLICY "Owner: full access schedule blocks" ON "public"."business_schedule_blocks" USING ((EXISTS ( SELECT 1
   FROM "public"."businesses"
  WHERE (("businesses"."id" = "business_schedule_blocks"."business_id") AND ("businesses"."user_id" = "auth"."uid"())))));



CREATE POLICY "Owner: manage professional private data" ON "public"."business_professional_private" USING ((EXISTS ( SELECT 1
   FROM ("public"."business_professionals" "bp"
     JOIN "public"."businesses" "b" ON (("b"."id" = "bp"."business_id")))
  WHERE (("bp"."id" = "business_professional_private"."professional_id") AND ("b"."user_id" = "auth"."uid"()))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM ("public"."business_professionals" "bp"
     JOIN "public"."businesses" "b" ON (("b"."id" = "bp"."business_id")))
  WHERE (("bp"."id" = "business_professional_private"."professional_id") AND ("b"."user_id" = "auth"."uid"())))));



CREATE POLICY "Owner: read consents for own business" ON "public"."booking_data_consents" FOR SELECT USING ((EXISTS ( SELECT 1
   FROM "public"."businesses"
  WHERE (("businesses"."id" = "booking_data_consents"."business_id") AND ("businesses"."user_id" = "auth"."uid"())))));



CREATE POLICY "Patient: manage own consents" ON "public"."booking_data_consents" USING (("auth"."uid"() = "user_id")) WITH CHECK (("auth"."uid"() = "user_id"));



CREATE POLICY "Patient: view own bookings" ON "public"."booking_requests" FOR SELECT USING (("auth"."uid"() = "user_id"));



CREATE POLICY "Public: insert booking" ON "public"."booking_requests" FOR INSERT WITH CHECK ((("business_id" IS NOT NULL) AND ("patient_name" <> ''::"text") AND ("patient_phone" <> ''::"text") AND (EXISTS ( SELECT 1
   FROM "public"."businesses"
  WHERE ("businesses"."id" = "booking_requests"."business_id")))));



CREATE POLICY "Public: read active locations" ON "public"."business_locations" FOR SELECT USING (("is_active" = true));



CREATE POLICY "Public: read active professionals" ON "public"."business_professionals" FOR SELECT USING (("is_active" = true));



CREATE POLICY "Public: read active services" ON "public"."business_services" FOR SELECT USING (("is_active" = true));



CREATE POLICY "Public: read businesses" ON "public"."businesses" FOR SELECT USING (true);



CREATE POLICY "Public: read closed dates" ON "public"."business_closed_dates" FOR SELECT USING (true);



CREATE POLICY "Public: read day breaks" ON "public"."business_day_breaks" FOR SELECT USING (true);



CREATE POLICY "Public: read landing gallery" ON "public"."business_landing_gallery" FOR SELECT USING (true);



CREATE POLICY "Public: read landing settings" ON "public"."business_landing_settings" FOR SELECT USING (true);



CREATE POLICY "Public: read landing videos" ON "public"."business_landing_videos" FOR SELECT USING (true);



CREATE POLICY "Public: read professional schedules" ON "public"."professional_schedules" FOR SELECT USING (true);



CREATE POLICY "Public: read professional services" ON "public"."professional_services" FOR SELECT USING (true);



CREATE POLICY "Public: read published articles" ON "public"."help_articles" FOR SELECT USING (("is_published" = true));



CREATE POLICY "Public: read schedule blocks" ON "public"."business_schedule_blocks" FOR SELECT USING (true);



CREATE POLICY "Public: read working days" ON "public"."business_working_days" FOR SELECT USING (true);



CREATE POLICY "Public: view booking slots" ON "public"."booking_requests" FOR SELECT USING (("preferred_time" IS NOT NULL));



CREATE POLICY "User: attachments on own tickets" ON "public"."support_ticket_attachments" USING (("ticket_id" IN ( SELECT "support_tickets"."id"
   FROM "public"."support_tickets"
  WHERE (("support_tickets"."sender_user_id" = "auth"."uid"()) OR ("support_tickets"."business_id" IN ( SELECT "businesses"."id"
           FROM "public"."businesses"
          WHERE ("businesses"."user_id" = "auth"."uid"())))))));



CREATE POLICY "User: messages on own tickets" ON "public"."support_ticket_messages" USING (("ticket_id" IN ( SELECT "support_tickets"."id"
   FROM "public"."support_tickets"
  WHERE (("support_tickets"."sender_user_id" = "auth"."uid"()) OR ("support_tickets"."business_id" IN ( SELECT "businesses"."id"
           FROM "public"."businesses"
          WHERE ("businesses"."user_id" = "auth"."uid"())))))));



CREATE POLICY "User: own person profiles only" ON "public"."user_person_profiles" USING (("auth"."uid"() = "user_id")) WITH CHECK (("auth"."uid"() = "user_id"));



CREATE POLICY "User: own profile only" ON "public"."user_profiles" USING (("auth"."uid"() = "user_id")) WITH CHECK (("auth"."uid"() = "user_id"));



CREATE POLICY "User: own tickets" ON "public"."support_tickets" USING ((("sender_user_id" = "auth"."uid"()) OR ("business_id" IN ( SELECT "businesses"."id"
   FROM "public"."businesses"
  WHERE ("businesses"."user_id" = "auth"."uid"())))));



ALTER TABLE "public"."admin_audit_logs" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."admin_users" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."booking_data_consents" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."booking_native_notification_logs" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."booking_requests" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."business_account_connections" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."business_closed_dates" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."business_day_breaks" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."business_evolution_integrations" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."business_landing_gallery" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."business_landing_settings" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."business_landing_videos" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."business_locations" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."business_professional_private" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."business_professionals" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."business_reviews" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "business_reviews_delete_own" ON "public"."business_reviews" FOR DELETE USING (("auth"."uid"() = "user_id"));



CREATE POLICY "business_reviews_insert_own" ON "public"."business_reviews" FOR INSERT WITH CHECK (("auth"."uid"() = "user_id"));



CREATE POLICY "business_reviews_public_read" ON "public"."business_reviews" FOR SELECT USING (true);



CREATE POLICY "business_reviews_update_own" ON "public"."business_reviews" FOR UPDATE USING (("auth"."uid"() = "user_id")) WITH CHECK (("auth"."uid"() = "user_id"));



ALTER TABLE "public"."business_schedule_blocks" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."business_services" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."business_working_days" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."businesses" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."global_booking_notification_templates" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."help_articles" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."manual_patients" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."patient_files" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."patient_notes" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."patient_prontuarios" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."professional_invites" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."professional_schedules" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."professional_services" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."prontuario_evolucao_entries" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."prontuario_file_entries" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."prontuario_module_data" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."prontuario_note_entries" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."prontuario_schema_fields" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."prontuario_schema_modules" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."prontuario_schemas" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."support_ticket_attachments" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."support_ticket_messages" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."support_tickets" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."user_person_profiles" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."user_profiles" ENABLE ROW LEVEL SECURITY;




ALTER PUBLICATION "supabase_realtime" OWNER TO "postgres";





GRANT USAGE ON SCHEMA "public" TO "postgres";
GRANT USAGE ON SCHEMA "public" TO "anon";
GRANT USAGE ON SCHEMA "public" TO "authenticated";
GRANT USAGE ON SCHEMA "public" TO "service_role";































































































































































GRANT ALL ON FUNCTION "public"."get_my_admin_role"() TO "anon";
GRANT ALL ON FUNCTION "public"."get_my_admin_role"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_my_admin_role"() TO "service_role";



GRANT ALL ON FUNCTION "public"."mark_late_schedules"() TO "anon";
GRANT ALL ON FUNCTION "public"."mark_late_schedules"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."mark_late_schedules"() TO "service_role";



GRANT ALL ON FUNCTION "public"."nearby_businesses"("user_lat" double precision, "user_lon" double precision, "radius_km" double precision) TO "anon";
GRANT ALL ON FUNCTION "public"."nearby_businesses"("user_lat" double precision, "user_lon" double precision, "radius_km" double precision) TO "authenticated";
GRANT ALL ON FUNCTION "public"."nearby_businesses"("user_lat" double precision, "user_lon" double precision, "radius_km" double precision) TO "service_role";



GRANT ALL ON FUNCTION "public"."search_businesses"("q" "text", "max_results" integer) TO "anon";
GRANT ALL ON FUNCTION "public"."search_businesses"("q" "text", "max_results" integer) TO "authenticated";
GRANT ALL ON FUNCTION "public"."search_businesses"("q" "text", "max_results" integer) TO "service_role";



GRANT ALL ON FUNCTION "public"."set_practice_areas_search"() TO "anon";
GRANT ALL ON FUNCTION "public"."set_practice_areas_search"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."set_practice_areas_search"() TO "service_role";



GRANT ALL ON FUNCTION "public"."set_updated_at"() TO "anon";
GRANT ALL ON FUNCTION "public"."set_updated_at"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."set_updated_at"() TO "service_role";


















GRANT ALL ON TABLE "public"."admin_audit_logs" TO "service_role";



GRANT SELECT ON TABLE "public"."admin_users" TO "authenticated";
GRANT ALL ON TABLE "public"."admin_users" TO "service_role";



GRANT ALL ON TABLE "public"."booking_data_consents" TO "anon";
GRANT ALL ON TABLE "public"."booking_data_consents" TO "authenticated";
GRANT ALL ON TABLE "public"."booking_data_consents" TO "service_role";



GRANT ALL ON TABLE "public"."booking_native_notification_logs" TO "service_role";



GRANT ALL ON TABLE "public"."booking_requests" TO "anon";
GRANT ALL ON TABLE "public"."booking_requests" TO "authenticated";
GRANT ALL ON TABLE "public"."booking_requests" TO "service_role";



GRANT ALL ON TABLE "public"."booking_slots_public" TO "anon";
GRANT ALL ON TABLE "public"."booking_slots_public" TO "authenticated";
GRANT ALL ON TABLE "public"."booking_slots_public" TO "service_role";



GRANT ALL ON TABLE "public"."business_account_connections" TO "anon";
GRANT ALL ON TABLE "public"."business_account_connections" TO "authenticated";
GRANT ALL ON TABLE "public"."business_account_connections" TO "service_role";



GRANT ALL ON TABLE "public"."business_closed_dates" TO "anon";
GRANT ALL ON TABLE "public"."business_closed_dates" TO "authenticated";
GRANT ALL ON TABLE "public"."business_closed_dates" TO "service_role";



GRANT ALL ON TABLE "public"."business_day_breaks" TO "anon";
GRANT ALL ON TABLE "public"."business_day_breaks" TO "authenticated";
GRANT ALL ON TABLE "public"."business_day_breaks" TO "service_role";



GRANT ALL ON TABLE "public"."business_evolution_integrations" TO "anon";
GRANT ALL ON TABLE "public"."business_evolution_integrations" TO "authenticated";
GRANT ALL ON TABLE "public"."business_evolution_integrations" TO "service_role";



GRANT ALL ON TABLE "public"."business_landing_gallery" TO "anon";
GRANT ALL ON TABLE "public"."business_landing_gallery" TO "authenticated";
GRANT ALL ON TABLE "public"."business_landing_gallery" TO "service_role";



GRANT ALL ON TABLE "public"."business_landing_settings" TO "anon";
GRANT ALL ON TABLE "public"."business_landing_settings" TO "authenticated";
GRANT ALL ON TABLE "public"."business_landing_settings" TO "service_role";



GRANT ALL ON TABLE "public"."business_landing_videos" TO "anon";
GRANT ALL ON TABLE "public"."business_landing_videos" TO "authenticated";
GRANT ALL ON TABLE "public"."business_landing_videos" TO "service_role";



GRANT ALL ON TABLE "public"."business_locations" TO "anon";
GRANT ALL ON TABLE "public"."business_locations" TO "authenticated";
GRANT ALL ON TABLE "public"."business_locations" TO "service_role";



GRANT ALL ON TABLE "public"."business_professional_private" TO "anon";
GRANT ALL ON TABLE "public"."business_professional_private" TO "authenticated";
GRANT ALL ON TABLE "public"."business_professional_private" TO "service_role";



GRANT ALL ON TABLE "public"."business_professionals" TO "anon";
GRANT ALL ON TABLE "public"."business_professionals" TO "authenticated";
GRANT ALL ON TABLE "public"."business_professionals" TO "service_role";



GRANT ALL ON TABLE "public"."business_reviews" TO "anon";
GRANT ALL ON TABLE "public"."business_reviews" TO "authenticated";
GRANT ALL ON TABLE "public"."business_reviews" TO "service_role";



GRANT ALL ON TABLE "public"."business_schedule_blocks" TO "anon";
GRANT ALL ON TABLE "public"."business_schedule_blocks" TO "authenticated";
GRANT ALL ON TABLE "public"."business_schedule_blocks" TO "service_role";



GRANT ALL ON TABLE "public"."business_services" TO "anon";
GRANT ALL ON TABLE "public"."business_services" TO "authenticated";
GRANT ALL ON TABLE "public"."business_services" TO "service_role";



GRANT ALL ON TABLE "public"."business_working_days" TO "anon";
GRANT ALL ON TABLE "public"."business_working_days" TO "authenticated";
GRANT ALL ON TABLE "public"."business_working_days" TO "service_role";



GRANT ALL ON TABLE "public"."businesses" TO "anon";
GRANT ALL ON TABLE "public"."businesses" TO "authenticated";
GRANT ALL ON TABLE "public"."businesses" TO "service_role";



GRANT ALL ON TABLE "public"."global_booking_notification_templates" TO "service_role";



GRANT ALL ON TABLE "public"."help_articles" TO "anon";
GRANT ALL ON TABLE "public"."help_articles" TO "authenticated";
GRANT ALL ON TABLE "public"."help_articles" TO "service_role";



GRANT ALL ON TABLE "public"."manual_patients" TO "anon";
GRANT ALL ON TABLE "public"."manual_patients" TO "authenticated";
GRANT ALL ON TABLE "public"."manual_patients" TO "service_role";



GRANT ALL ON TABLE "public"."patient_files" TO "anon";
GRANT ALL ON TABLE "public"."patient_files" TO "authenticated";
GRANT ALL ON TABLE "public"."patient_files" TO "service_role";



GRANT ALL ON TABLE "public"."patient_notes" TO "anon";
GRANT ALL ON TABLE "public"."patient_notes" TO "authenticated";
GRANT ALL ON TABLE "public"."patient_notes" TO "service_role";



GRANT ALL ON TABLE "public"."patient_prontuarios" TO "anon";
GRANT ALL ON TABLE "public"."patient_prontuarios" TO "authenticated";
GRANT ALL ON TABLE "public"."patient_prontuarios" TO "service_role";



GRANT ALL ON TABLE "public"."professional_invites" TO "anon";
GRANT ALL ON TABLE "public"."professional_invites" TO "authenticated";
GRANT ALL ON TABLE "public"."professional_invites" TO "service_role";



GRANT ALL ON TABLE "public"."professional_schedules" TO "anon";
GRANT ALL ON TABLE "public"."professional_schedules" TO "authenticated";
GRANT ALL ON TABLE "public"."professional_schedules" TO "service_role";



GRANT ALL ON TABLE "public"."professional_services" TO "anon";
GRANT ALL ON TABLE "public"."professional_services" TO "authenticated";
GRANT ALL ON TABLE "public"."professional_services" TO "service_role";



GRANT ALL ON TABLE "public"."prontuario_evolucao_entries" TO "anon";
GRANT ALL ON TABLE "public"."prontuario_evolucao_entries" TO "authenticated";
GRANT ALL ON TABLE "public"."prontuario_evolucao_entries" TO "service_role";



GRANT ALL ON TABLE "public"."prontuario_file_entries" TO "anon";
GRANT ALL ON TABLE "public"."prontuario_file_entries" TO "authenticated";
GRANT ALL ON TABLE "public"."prontuario_file_entries" TO "service_role";



GRANT ALL ON TABLE "public"."prontuario_module_data" TO "anon";
GRANT ALL ON TABLE "public"."prontuario_module_data" TO "authenticated";
GRANT ALL ON TABLE "public"."prontuario_module_data" TO "service_role";



GRANT ALL ON TABLE "public"."prontuario_note_entries" TO "anon";
GRANT ALL ON TABLE "public"."prontuario_note_entries" TO "authenticated";
GRANT ALL ON TABLE "public"."prontuario_note_entries" TO "service_role";



GRANT ALL ON TABLE "public"."prontuario_schema_fields" TO "anon";
GRANT ALL ON TABLE "public"."prontuario_schema_fields" TO "authenticated";
GRANT ALL ON TABLE "public"."prontuario_schema_fields" TO "service_role";



GRANT ALL ON TABLE "public"."prontuario_schema_modules" TO "anon";
GRANT ALL ON TABLE "public"."prontuario_schema_modules" TO "authenticated";
GRANT ALL ON TABLE "public"."prontuario_schema_modules" TO "service_role";



GRANT ALL ON TABLE "public"."prontuario_schemas" TO "anon";
GRANT ALL ON TABLE "public"."prontuario_schemas" TO "authenticated";
GRANT ALL ON TABLE "public"."prontuario_schemas" TO "service_role";



GRANT ALL ON TABLE "public"."support_ticket_attachments" TO "anon";
GRANT ALL ON TABLE "public"."support_ticket_attachments" TO "authenticated";
GRANT ALL ON TABLE "public"."support_ticket_attachments" TO "service_role";



GRANT ALL ON TABLE "public"."support_ticket_messages" TO "anon";
GRANT ALL ON TABLE "public"."support_ticket_messages" TO "authenticated";
GRANT ALL ON TABLE "public"."support_ticket_messages" TO "service_role";



GRANT ALL ON TABLE "public"."support_tickets" TO "anon";
GRANT ALL ON TABLE "public"."support_tickets" TO "authenticated";
GRANT ALL ON TABLE "public"."support_tickets" TO "service_role";



GRANT ALL ON SEQUENCE "public"."support_tickets_ticket_number_seq" TO "anon";
GRANT ALL ON SEQUENCE "public"."support_tickets_ticket_number_seq" TO "authenticated";
GRANT ALL ON SEQUENCE "public"."support_tickets_ticket_number_seq" TO "service_role";



GRANT ALL ON TABLE "public"."user_person_profiles" TO "anon";
GRANT ALL ON TABLE "public"."user_person_profiles" TO "authenticated";
GRANT ALL ON TABLE "public"."user_person_profiles" TO "service_role";



GRANT ALL ON TABLE "public"."user_profiles" TO "anon";
GRANT ALL ON TABLE "public"."user_profiles" TO "authenticated";
GRANT ALL ON TABLE "public"."user_profiles" TO "service_role";









ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "service_role";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "service_role";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "service_role";
































--
-- Dumped schema changes for auth and storage
--

-- Idempotência: em projetos Supabase remotos, policies de storage podem já
-- existir por padrão. Removemos antes de recriar para evitar SQLSTATE 42710.
DROP POLICY IF EXISTS "Admin: read all support attachments" ON "storage"."objects";
DROP POLICY IF EXISTS "Owner: delete from business-assets" ON "storage"."objects";
DROP POLICY IF EXISTS "Owner: delete patient records" ON "storage"."objects";
DROP POLICY IF EXISTS "Owner: read patient records" ON "storage"."objects";
DROP POLICY IF EXISTS "Owner: update business-assets" ON "storage"."objects";
DROP POLICY IF EXISTS "Owner: upload patient records" ON "storage"."objects";
DROP POLICY IF EXISTS "Owner: upload to own business-assets" ON "storage"."objects";
DROP POLICY IF EXISTS "Public: read business-assets" ON "storage"."objects";
DROP POLICY IF EXISTS "User: read own support attachments" ON "storage"."objects";
DROP POLICY IF EXISTS "User: upload own support attachments" ON "storage"."objects";

CREATE POLICY "Admin: read all support attachments" ON "storage"."objects" FOR SELECT TO "authenticated" USING ((("bucket_id" = 'support-attachments'::"text") AND (EXISTS ( SELECT 1
   FROM "public"."admin_users"
  WHERE (("admin_users"."user_id" = "auth"."uid"()) AND ("admin_users"."is_active" = true))))));



CREATE POLICY "Owner: delete from business-assets" ON "storage"."objects" FOR DELETE TO "authenticated" USING ((("bucket_id" = 'business-assets'::"text") AND ("owner" = "auth"."uid"())));



CREATE POLICY "Owner: delete patient records" ON "storage"."objects" FOR DELETE TO "authenticated" USING ((("bucket_id" = 'patient-records'::"text") AND (EXISTS ( SELECT 1
   FROM "public"."businesses"
  WHERE (("businesses"."user_id" = "auth"."uid"()) AND (("businesses"."id")::"text" = ("string_to_array"("businesses"."name", '/'::"text"))[1]))))));



CREATE POLICY "Owner: read patient records" ON "storage"."objects" FOR SELECT TO "authenticated" USING ((("bucket_id" = 'patient-records'::"text") AND (EXISTS ( SELECT 1
   FROM "public"."businesses"
  WHERE (("businesses"."user_id" = "auth"."uid"()) AND (("businesses"."id")::"text" = ("string_to_array"("businesses"."name", '/'::"text"))[1]))))));



CREATE POLICY "Owner: update business-assets" ON "storage"."objects" FOR UPDATE TO "authenticated" USING ((("bucket_id" = 'business-assets'::"text") AND ("owner" = "auth"."uid"())));



CREATE POLICY "Owner: upload patient records" ON "storage"."objects" FOR INSERT TO "authenticated" WITH CHECK ((("bucket_id" = 'patient-records'::"text") AND (EXISTS ( SELECT 1
   FROM "public"."businesses"
  WHERE (("businesses"."user_id" = "auth"."uid"()) AND (("businesses"."id")::"text" = ("string_to_array"("businesses"."name", '/'::"text"))[1]))))));



CREATE POLICY "Owner: upload to own business-assets" ON "storage"."objects" FOR INSERT TO "authenticated" WITH CHECK ((("bucket_id" = 'business-assets'::"text") AND (("left"("name", 37) = (("auth"."uid"())::"text" || '/'::"text")) OR ((("storage"."foldername"("name"))[1] = ANY (ARRAY['services'::"text", 'professionals'::"text"])) AND (("storage"."foldername"("name"))[2] IN ( SELECT ("businesses"."id")::"text" AS "id"
   FROM "public"."businesses"
  WHERE ("businesses"."user_id" = "auth"."uid"())))))));



CREATE POLICY "Public: read business-assets" ON "storage"."objects" FOR SELECT USING (("bucket_id" = 'business-assets'::"text"));



CREATE POLICY "User: read own support attachments" ON "storage"."objects" FOR SELECT TO "authenticated" USING ((("bucket_id" = 'support-attachments'::"text") AND ("owner" = "auth"."uid"())));



CREATE POLICY "User: upload own support attachments" ON "storage"."objects" FOR INSERT TO "authenticated" WITH CHECK ((("bucket_id" = 'support-attachments'::"text") AND ("left"("name", 37) = (("auth"."uid"())::"text" || '/'::"text"))));



