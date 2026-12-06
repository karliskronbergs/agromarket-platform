-- Cleanup: throwaway rows from manually testing reveal_profile_contact()
-- and its rate limit while verifying 0047 against production.
delete from contact_reveals where ip_hash = 'rate-limit-test-hash-fixed' or ip_hash like 'diag-test-%';

-- Masked phone preview (ss.lv style): shown before any click, so it has to
-- be safe to read for every visitor with no rate limit and no auth check --
-- unlike reveal_profile_contact(), which returns the real numbers and is
-- gated for exactly that reason. A couple of leading digits plus the
-- original length isn't enough to be worth scraping, so this is fine to
-- expose broadly; the full number still only ever comes from the
-- rate-limited reveal path.
create or replace function masked_profile_phone(p_profile_id uuid)
returns text
language sql
security definer
set search_path = public
stable
as $$
  select case
    when phone is null or length(trim(phone)) < 3 then null
    else left(phone, 2) || repeat('•', length(phone) - 2)
  end
  from profile_contacts where profile_id = p_profile_id;
$$;

grant execute on function masked_profile_phone(uuid) to anon, authenticated;
