-- Objetivo: histórico de retificações e flags de revisão em registros clínicos
-- Escopo: prontuario_entry_revisions; colunas has_revisions/amended_at
-- RLS: policies para revisions
-- GRANTs: authenticated com RLS

CREATE TYPE public.prontuario_revision_resource_type AS ENUM (
  'note',
  'evolucao',
  'file',
  'module_data',
  'encounter_snapshot'
);

-- ── flags nos registros existentes ───────────────────────────────────────────

ALTER TABLE public.prontuario_note_entries
  ADD COLUMN IF NOT EXISTS has_revisions boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS amended_at timestamptz;

ALTER TABLE public.prontuario_evolucao_entries
  ADD COLUMN IF NOT EXISTS has_revisions boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS amended_at timestamptz;

ALTER TABLE public.prontuario_module_data
  ADD COLUMN IF NOT EXISTS has_revisions boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS amended_at timestamptz;

ALTER TABLE public.prontuario_file_entries
  ADD COLUMN IF NOT EXISTS has_revisions boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS amended_at timestamptz;

ALTER TABLE public.prontuario_encounter_snapshots
  ADD COLUMN IF NOT EXISTS has_revisions boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS amended_at timestamptz;

-- ── tabela de revisões ────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.prontuario_entry_revisions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  resource_type public.prontuario_revision_resource_type NOT NULL,
  resource_id uuid NOT NULL,
  revision_number integer NOT NULL,
  previous_content text,
  new_content text,
  reason text,
  amended_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  amended_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT prontuario_entry_revisions_unique_rev
    UNIQUE (resource_type, resource_id, revision_number)
);

CREATE INDEX IF NOT EXISTS prontuario_entry_revisions_resource_idx
  ON public.prontuario_entry_revisions (resource_type, resource_id);

ALTER TABLE public.prontuario_entry_revisions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owner: full access prontuario revisions"
  ON public.prontuario_entry_revisions
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.businesses b
      WHERE b.id = prontuario_entry_revisions.business_id
        AND b.user_id = auth.uid()
    )
  );

CREATE POLICY "Linked professional: access prontuario revisions"
  ON public.prontuario_entry_revisions
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.business_professionals bp
      WHERE bp.business_id = prontuario_entry_revisions.business_id
        AND bp.linked_user_id = auth.uid()
    )
  );

GRANT SELECT, INSERT ON TABLE public.prontuario_entry_revisions TO authenticated;
GRANT ALL ON TABLE public.prontuario_entry_revisions TO service_role;
