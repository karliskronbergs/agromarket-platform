-- RLS audit follow-up (see conversation): two gaps where RLS correctly
-- restricted *which row* a user could touch, but not *which column* --
-- the same class of issue 0007/0010 already fixed for profiles.verified/
-- status and listings.status.

-- 1. messages: messages_update_participant (0001_init.sql) lets *either*
-- participant in a conversation update a message row, with no column
-- restriction -- the app only ever does `.update({ read_at })` scoped to
-- `.neq('sender_id', user.id)` (dashboard/messages/actions.ts), but nothing
-- in the database enforced that. A participant could otherwise rewrite the
-- other person's message body directly via the API. Table-level UPDATE
-- came from a blanket grant (0002_grants.sql), so narrowing it means
-- replacing that grant with an explicit column allow-list, not a trigger --
-- messages.insert still needs conversation_id/sender_id/body (unaffected,
-- this only touches UPDATE).
revoke update on public.messages from authenticated, anon;
grant update (read_at) on public.messages to authenticated, anon;

-- 2. profiles.view_count / profiles.listing_view_count / listings.view_count
-- / listings.created_at: no trigger protects these, so an owner could
-- inflate their own popularity ranking (used for map/catalog sort) or
-- backdate a listing via a direct PATCH. Unlike #1, the legitimate writer
-- here is a SECURITY DEFINER function (log_profile_view / log_listing_view)
-- running as its owner, not the authenticated role directly -- a column
-- grant can't tell "the function updated this" apart from "the owning user
-- updated this" since both ultimately run as the same role from Postgres's
-- point of view. So this uses the same before-update-trigger pattern as
-- verified/status/admin_badge, gated by a transaction-local flag the
-- increment functions set just for the one UPDATE they intend.
create or replace function protect_profile_view_columns()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- current_setting(..., true) returns NULL (not 'off') when the flag was
  -- never set this session -- coalesce it so the comparison below is never
  -- NULL itself, which `if not (...)` would otherwise treat as "don't
  -- reset" (false), i.e. backwards from what's intended. auth.uid() is
  -- null is exempted same as 0012's admin-column trigger: a raw SQL-editor
  -- session already has full DB credentials, a stronger trust boundary
  -- than this app-level check.
  if auth.uid() is not null
     and not (is_admin(auth.uid()) or coalesce(current_setting('app.allow_view_count_update', true), 'off') = 'on') then
    new.view_count := old.view_count;
    new.listing_view_count := old.listing_view_count;
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_protect_view_columns on profiles;
create trigger profiles_protect_view_columns
  before update on profiles
  for each row execute function protect_profile_view_columns();

create or replace function protect_listing_view_columns()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null
     and not (is_admin(auth.uid()) or coalesce(current_setting('app.allow_view_count_update', true), 'off') = 'on') then
    new.view_count := old.view_count;
    new.created_at := old.created_at;
  end if;
  return new;
end;
$$;

drop trigger if exists listings_protect_view_columns on listings;
create trigger listings_protect_view_columns
  before update on listings
  for each row execute function protect_listing_view_columns();

-- Re-point the existing increment functions through the flag so the
-- triggers above don't also block their own legitimate update.
create or replace function log_profile_view(p_profile_id uuid, p_viewer_key text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if exists (
    select 1 from profile_views
    where profile_id = p_profile_id
      and viewer_key = p_viewer_key
      and viewed_at > now() - interval '24 hours'
  ) then
    return;
  end if;

  insert into profile_views (profile_id, viewer_key) values (p_profile_id, p_viewer_key);
  perform set_config('app.allow_view_count_update', 'on', true);
  update profiles set view_count = view_count + 1 where id = p_profile_id;
  perform set_config('app.allow_view_count_update', 'off', true);
end;
$$;

create or replace function log_listing_view(p_listing_id uuid, p_viewer_key text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_profile_id uuid;
begin
  if exists (
    select 1 from listing_views
    where listing_id = p_listing_id
      and viewer_key = p_viewer_key
      and viewed_at > now() - interval '24 hours'
  ) then
    return;
  end if;

  insert into listing_views (listing_id, viewer_key) values (p_listing_id, p_viewer_key);
  perform set_config('app.allow_view_count_update', 'on', true);
  update listings set view_count = view_count + 1 where id = p_listing_id;

  select profile_id into v_profile_id from listings where id = p_listing_id;
  if v_profile_id is not null then
    update profiles set listing_view_count = listing_view_count + 1 where id = v_profile_id;
  end if;
  perform set_config('app.allow_view_count_update', 'off', true);
end;
$$;
