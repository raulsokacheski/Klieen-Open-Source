-- Backfill setup_completed_at para unidades principais já preenchidas no cadastro.

UPDATE public.business_locations
SET setup_completed_at = COALESCE(setup_completed_at, NOW())
WHERE is_main = true
  AND setup_completed_at IS NULL
  AND name IS NOT NULL
  AND trim(name) <> ''
  AND phone IS NOT NULL
  AND length(regexp_replace(phone, '\D', '', 'g')) > 0
  AND address_street IS NOT NULL
  AND trim(address_street) <> ''
  AND address_number IS NOT NULL
  AND trim(address_number) <> ''
  AND address_city IS NOT NULL
  AND trim(address_city) <> ''
  AND address_state IS NOT NULL
  AND trim(address_state) <> ''
  AND (
    (google_maps_url IS NOT NULL AND trim(google_maps_url) <> '')
    OR (latitude IS NOT NULL AND longitude IS NOT NULL)
  );
