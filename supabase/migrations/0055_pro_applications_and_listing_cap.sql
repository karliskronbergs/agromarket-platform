-- Pro applications, the free-plan listing cap, and a real "hidden" marker.
--
-- 1. Pro applications: a business applies from its dashboard
--    (pro_requested_at + optional shop URL and note); an admin approves in
--    /admin/pro, which sets is_pro, pro_since and pro_until (6 free months).
--    pro_until is informational: Pro does not switch off by itself.
-- 2. Free profiles may have at most 4 live listings (pending, or active and
--    not expired). Pro profiles and admins are unlimited. Enforced here so
--    the cap holds whatever client writes the row.
-- 3. listings.hidden_at: set when the owner hides a listing ("Paslēpt"), so
--    a hidden listing is never shown as "no longer active" to the public.

-- 1. Pro applications -------------------------------------------------------

alter table profiles
  add column if not exists pro_requested_at timestamptz,
  add column if not exists pro_request_shop_url text,
  add column if not exists pro_request_note text,
  add column if not exists pro_since timestamptz,
  add column if not exists pro_until timestamptz;

-- Only admins may set Pro itself and its dates (the owner may write the
-- request columns). Same function as 0050, with the new columns added.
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
    new.pro_since := old.pro_since;
    new.pro_until := old.pro_until;
  end if;
  return new;
end;
$$;

-- 3. Hidden marker ----------------------------------------------------------

alter table listings add column if not exists hidden_at timestamptz;

-- Listings already past expiry can't be told apart (hidden or just
-- expired), so treat them all as hidden: none of them gets the public
-- "no longer active" page. Only expiries from now on do.
update listings set hidden_at = expires_at
where status = 'active' and expires_at <= now() and hidden_at is null;

-- 2. Free-plan listing cap --------------------------------------------------

create or replace function public.listing_is_live(p_status listing_status, p_expires_at timestamptz)
returns boolean
language sql
stable
as $$
  select p_status = 'pending' or (p_status = 'active' and p_expires_at > now())
$$;

create or replace function public.enforce_free_listing_cap()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  free_cap constant int := 4;  -- keep in sync with FREE_LISTING_CAP (src/lib/plan.ts)
  live_count int;
begin
  -- Admins, the service role (imports, cron renewals) and Pro are unlimited.
  if auth.uid() is null or is_admin(auth.uid()) then
    return new;
  end if;
  if exists (select 1 from profiles p where p.id = new.profile_id and p.is_pro) then
    return new;
  end if;
  -- Only a change that makes a listing live counts against the cap.
  if not listing_is_live(new.status, new.expires_at) then
    return new;
  end if;
  if tg_op = 'UPDATE' and listing_is_live(old.status, old.expires_at) then
    return new;
  end if;

  select count(*) into live_count
  from listings l
  where l.profile_id = new.profile_id
    and l.id <> new.id
    and listing_is_live(l.status, l.expires_at);

  if live_count >= free_cap then
    raise exception 'listing_limit_reached' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists listings_enforce_free_cap on listings;
create trigger listings_enforce_free_cap
  before insert or update of status, expires_at on listings
  for each row execute function public.enforce_free_listing_cap();

-- updated_at (0053/0054) ignores the new bookkeeping columns.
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
    'search_place',
    'pro_requested_at',
    'pro_request_shop_url',
    'pro_request_note',
    'pro_since',
    'pro_until',
    'hidden_at'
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
