-- Pro profiles + importing a business's web-shop products as listings
-- (first user: zalajuseklas.lv, a WooCommerce shop).
--
-- profiles.is_pro: switches on the Pro features (shop import/sync, the
-- Pro profile page). Free for now and set by an admin; a paid plan later
-- only needs billing on top of this flag.
--
-- listings.external_*: where an imported listing came from. A re-import
-- matches on (profile_id, external_source, external_id) and updates the
-- existing listing instead of creating a duplicate. external_url is the
-- product's page in the shop ("Pirkt e-veikalā" button).
--
-- listings.description_edited: set once someone edits an imported
-- listing's description on lauks24.lv; a later sync then leaves the
-- description alone (price/stock still update).

alter table profiles add column if not exists is_pro boolean not null default false;

alter table listings
  add column if not exists external_source text,
  add column if not exists external_id text,
  add column if not exists external_url text,
  add column if not exists description_edited boolean not null default false;

create unique index if not exists listings_external_unique
  on listings (profile_id, external_source, external_id)
  where external_id is not null;

-- Only admins may set is_pro (same pattern as verified/status/admin_badge,
-- see 0012_fix_admin_column_triggers.sql).
create or replace function protect_profile_admin_columns()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null and not is_admin(auth.uid()) then
    new.verified := old.verified;
    new.status := old.status;
    new.admin_badge := old.admin_badge;
    new.is_pro := old.is_pro;
  end if;
  return new;
end;
$$;

-- The import columns are written by the admin import only. An owner
-- editing their listing must not be able to point the "Pirkt e-veikalā"
-- button at an arbitrary URL.
create or replace function protect_listing_import_columns()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null and not is_admin(auth.uid()) then
    if tg_op = 'INSERT' then
      new.external_source := null;
      new.external_id := null;
      new.external_url := null;
    else
      new.external_source := old.external_source;
      new.external_id := old.external_id;
      new.external_url := old.external_url;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists listings_protect_import_columns on listings;
create trigger listings_protect_import_columns
  before insert or update on listings
  for each row execute function protect_listing_import_columns();

-- Admins create the imported listings on the business's profile, which
-- the owner-only insert policy (0001_init.sql) doesn't allow.
drop policy if exists "listings_insert_admin" on listings;
create policy "listings_insert_admin" on listings
  for insert with check (is_admin(auth.uid()));
