-- Guided first-setup wizard (Panel B): dismiss timestamp per business

ALTER TABLE public.businesses
  ADD COLUMN IF NOT EXISTS setup_wizard_dismissed_at timestamptz;

COMMENT ON COLUMN public.businesses.setup_wizard_dismissed_at IS
  'When set, owner dismissed the B-panel setup wizard; cleared when they reopen the guide.';
