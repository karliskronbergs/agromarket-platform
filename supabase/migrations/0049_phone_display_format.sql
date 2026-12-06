-- Phones are stored however the seller typed them (mostly bare local
-- digits like "28890372"), but should always display with a country code.
-- One formatter used by both masked_profile_phone() and
-- reveal_profile_contact(), so the masked preview and the revealed number
-- can never disagree on format. The country code comes from
-- profiles.country (LV/LT/EE, default LV) unless the stored number already
-- carries one.
create or replace function display_phone(p_phone text, p_country text)
returns text
language plpgsql
immutable
as $$
declare
  v text := regexp_replace(coalesce(p_phone, ''), '[^0-9+]', '', 'g');
  v_default_cc text := case p_country when 'LT' then '370' when 'EE' then '372' else '371' end;
  v_cc text;
  v_national text;
begin
  if v = '' then
    return null;
  end if;

  if left(v, 2) = '00' then
    v := '+' || substr(v, 3);
  end if;

  if left(v, 1) = '+' then
    if substr(v, 2, 3) in ('371', '370', '372') then
      v_cc := substr(v, 2, 3);
      v_national := substr(v, 5);
    else
      -- Some other country: already has its code, show as typed.
      return v;
    end if;
  elsif left(v, 3) = v_default_cc and length(v) >= 10 then
    -- Country code typed without the leading + (e.g. "37128890372").
    v_cc := v_default_cc;
    v_national := substr(v, 4);
  else
    v_cc := v_default_cc;
    v_national := v;
  end if;

  v_national := regexp_replace(v_national, '[^0-9]', '', 'g');
  if length(v_national) = 8 then
    return '+' || v_cc || ' ' || left(v_national, 4) || ' ' || right(v_national, 4);
  end if;
  return '+' || v_cc || ' ' || v_national;
end;
$$;

-- "+371 2889 0372" -> "+371 28•• ••••": country code and the first two
-- national digits stay visible, every other digit becomes a bullet.
create or replace function masked_profile_phone(p_profile_id uuid)
returns text
language plpgsql
security definer
set search_path = public
stable
as $$
declare
  v_display text;
  v_keep int;
begin
  select display_phone(pc.phone, p.country)
  into v_display
  from profile_contacts pc
  join profiles p on p.id = pc.profile_id
  where pc.profile_id = p_profile_id;

  if v_display is null or length(regexp_replace(v_display, '[^0-9]', '', 'g')) < 5 then
    return null;
  end if;

  v_keep := position(' ' in v_display);
  v_keep := case when v_keep > 0 then v_keep + 2 else 4 end;
  return left(v_display, v_keep) || regexp_replace(substr(v_display, v_keep + 1), '[0-9]', '•', 'g');
end;
$$;

grant execute on function masked_profile_phone(uuid) to anon, authenticated;

-- Same rate limit/logging as 0047, only the returned phone is now formatted.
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
    select display_phone(pc.phone, p.country), pc.contact_email
    from profile_contacts pc
    join profiles p on p.id = pc.profile_id
    where pc.profile_id = p_profile_id;
end;
$$;
