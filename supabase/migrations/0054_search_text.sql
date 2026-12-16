-- Diacritics-insensitive search: lower-cased, accent-free copies of the
-- searchable text, so "seklas" finds "Sēklas" and "kekava" finds "Ķekava".
-- Generated columns: Postgres keeps them up to date on every write.
-- Read by src/lib/search.ts (which falls back to plain ilike on the original
-- columns until this has run).

create extension if not exists unaccent with schema extensions;

-- unaccent() is only STABLE (its dictionary could change); generated columns
-- need IMMUTABLE. The dictionary is fixed here, so the wrapper is safe.
create or replace function public.fold_text(t text)
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select lower(extensions.unaccent('extensions.unaccent'::regdictionary, coalesce(t, '')))
$$;

alter table listings
  add column if not exists search_title text
    generated always as (public.fold_text(title || ' ' || coalesce(manufacturer, '') || ' ' || coalesce(model, ''))) stored,
  add column if not exists search_body text
    generated always as (public.fold_text(description)) stored;

alter table profiles
  add column if not exists search_name text
    generated always as (public.fold_text(business_name)) stored,
  add column if not exists search_place text
    generated always as (public.fold_text(coalesce(address, '') || ' ' || coalesce(region_name, ''))) stored,
  add column if not exists search_body text
    generated always as (public.fold_text(description)) stored;

-- updated_at (0053) must ignore these derived columns.
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
declare
  ignored text[] := array[
    'updated_at',
    'view_count',
    'listing_view_count',
    'expires_at',
    'expiry_notified_at',
    'verification_requested_at',
    'search_title',
    'search_body',
    'search_name',
    'search_place'
  ];
begin
  -- An explicit bump (the listing_images trigger) stands.
  if new.updated_at is distinct from old.updated_at then
    return new;
  end if;
  if (to_jsonb(new) - ignored) is distinct from (to_jsonb(old) - ignored) then
    new.updated_at := now();
  else
    new.updated_at := old.updated_at;
  end if;
  return new;
end;
$$;
