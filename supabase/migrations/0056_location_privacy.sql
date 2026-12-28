-- Where a business appears on the map (profile form, "Atrašanās vieta kartē"):
--   exact  -- the geocoded address, as before (default)
--   approx -- coordinates rounded to a ~5 km grid cell and the public address
--             cut to the municipality (region_name); the street address is
--             kept only in profile_contacts below
--   hidden -- no coordinates at all: the business and its listings are on no
--             map; public address is the municipality only
-- The rounding/cutting happens in the app before saving, so the exact spot is
-- never in a publicly readable column for approx/hidden profiles.
alter table public.profiles
  add column if not exists location_mode text not null default 'exact'
  check (location_mode in ('exact', 'approx', 'hidden'));

-- The owner's full address when it isn't public (approx/hidden), so the form
-- can still show and edit it. profile_contacts is owner/admin-only (0047);
-- reveal_profile_contact() returns only phone and contact_email.
alter table public.profile_contacts
  add column if not exists street_address text;
