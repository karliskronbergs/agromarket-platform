-- Real "last changed" dates for listings and profiles, used as <lastmod> in
-- the sitemap so search engines know which pages changed.
--
-- updated_at moves only when something a visitor can see changes: view
-- counters, expiry bookkeeping (renewals, reminder emails) and the
-- verification request timestamp are ignored, or every page view would
-- look like an edit.

alter table listings add column if not exists updated_at timestamptz;
alter table profiles add column if not exists updated_at timestamptz;

update listings set updated_at = created_at where updated_at is null;
update profiles set updated_at = created_at where updated_at is null;

alter table listings alter column updated_at set default now();
alter table listings alter column updated_at set not null;
alter table profiles alter column updated_at set default now();
alter table profiles alter column updated_at set not null;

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
    'verification_requested_at'
  ];
begin
  -- An explicit bump (the listing_images trigger below) stands.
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

drop trigger if exists listings_touch_updated_at on listings;
create trigger listings_touch_updated_at
  before update on listings
  for each row execute function public.touch_updated_at();

drop trigger if exists profiles_touch_updated_at on profiles;
create trigger profiles_touch_updated_at
  before update on profiles
  for each row execute function public.touch_updated_at();

-- Changing a listing's photos changes its page too.
create or replace function public.touch_listing_from_images()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update listings set updated_at = now()
  where id = coalesce(new.listing_id, old.listing_id);
  return null;
end;
$$;

drop trigger if exists listing_images_touch_listing on listing_images;
create trigger listing_images_touch_listing
  after insert or update or delete on listing_images
  for each row execute function public.touch_listing_from_images();
