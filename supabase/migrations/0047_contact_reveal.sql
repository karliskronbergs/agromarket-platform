-- Click-to-reveal contact info (ss.lv style): phone/email must not exist
-- anywhere in a page's HTML or RSC payload until someone explicitly
-- requests them, and the public anon key must not be able to read them
-- directly either. Leaving phone/contact_email as plain columns on
-- profiles doesn't achieve that second part no matter what the UI does --
-- profiles_select_public lets anon read every column of any active
-- profile straight off the REST API
-- (https://.../rest/v1/profiles?select=phone,contact_email), bypassing any
-- page-level gate entirely. Moving them to their own table fixes this at
-- the one layer that actually matters: there is no SELECT policy here for
-- anyone but the owner or an admin, so the default-deny applies regardless
-- of what's readable elsewhere.
create table profile_contacts (
  profile_id uuid primary key references profiles (id) on delete cascade,
  phone text,
  contact_email text
);
alter table profile_contacts enable row level security;

create policy "profile_contacts_owner_or_admin" on profile_contacts
  for all
  using (
    is_admin(auth.uid())
    or exists (select 1 from profiles p where p.id = profile_id and p.user_id = auth.uid())
  )
  with check (
    is_admin(auth.uid())
    or exists (select 1 from profiles p where p.id = profile_id and p.user_id = auth.uid())
  );

-- The owner edits their own row directly via the Supabase client (same as
-- any other dashboard field), so authenticated needs the base table grant;
-- RLS above still restricts it to their own row.
grant select, insert, update, delete on public.profile_contacts to authenticated;

insert into profile_contacts (profile_id, phone, contact_email)
select id, phone, contact_email from profiles
where phone is not null or contact_email is not null;

alter table profiles drop column phone;
alter table profiles drop column contact_email;

-- Reveal log: rate-limits reveal_profile_contact() below and gives sellers
-- a "contacts viewed N times" stat later. No grant at all for anon/
-- authenticated -- every read/write goes through the security-definer
-- function, which runs as its owner regardless of the caller's own grants
-- (same pattern as log_profile_view/log_listing_view).
create table contact_reveals (
  id bigint generated always as identity primary key,
  profile_id uuid not null references profiles (id) on delete cascade,
  ip_hash text not null,
  created_at timestamptz not null default now()
);
alter table contact_reveals enable row level security;
create index contact_reveals_ip_hash_created_idx on contact_reveals (ip_hash, created_at);
create index contact_reveals_profile_id_idx on contact_reveals (profile_id);

create policy "contact_reveals_select_admin" on contact_reveals
  for select using (is_admin(auth.uid()));

-- Rate-limited per IP across ALL profiles, not per (IP, profile) -- the
-- actual threat is one scraper harvesting many different sellers' contacts
-- quickly, not one visitor re-revealing the same seller. 20/hour is a
-- starting point, easy to retune since it's just a constant here.
create or replace function reveal_profile_contact(p_profile_id uuid, p_ip_hash text)
returns table (phone text, contact_email text)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count int;
begin
  select count(*) into v_count
  from contact_reveals
  where ip_hash = p_ip_hash and created_at > now() - interval '1 hour';

  if v_count >= 20 then
    raise exception 'rate_limited';
  end if;

  insert into contact_reveals (profile_id, ip_hash) values (p_profile_id, p_ip_hash);

  return query
    select pc.phone, pc.contact_email from profile_contacts pc where pc.profile_id = p_profile_id;
end;
$$;

grant execute on function reveal_profile_contact(uuid, text) to anon, authenticated;
