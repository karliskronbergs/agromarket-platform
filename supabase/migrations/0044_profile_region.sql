-- Structured region, captured from Nominatim's addressdetails (the same
-- geocoding call already made on profile save) instead of parsed out of the
-- free-text address -- forward/autocomplete results don't reliably include
-- the novads level at all, so text-parsing the stored address would miss
-- most real profiles. region_code is the stable identifier (Latvia's
-- ISO3166-2 codes, e.g. "LV-026" for Dobeles novads, "LV-JEL" for the
-- independent city of Jelgava); region_name is the human-readable label for
-- display (address.municipality for novadi, address.city for the handful of
-- independent "valstspilsētas" that aren't part of any novads).
alter table profiles
  add column region_name text,
  add column region_code text;

create index profiles_region_code_idx on profiles (region_code) where region_code is not null;
