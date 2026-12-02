-- US Plus, le quote nuove (founder, 02/12/2026; piano
-- docs/product/2026-12-02-us-plus.md §8, ramo 2; decisioni 15–17 in
-- docs/DECISIONS.md).
--
-- * Lasciato per te: the text stays free; 10 things a month per person with a
--   photo, a voice note, a video or music (Europe/Rome month); with Plus no
--   limit. A phone cannot date a send into another month: inserts from the
--   app take the server's clock.
-- * Ricordi: 40 photos per couple in total (the cover of each memory and the
--   album photos). The memories Play Us writes do not count. Photos over the
--   limit all stay; deleting one frees a place.
-- * Both block only with private.plus_quotas_on() (Plus on sale on Android
--   and iOS, and plus_quotas_on); before that they are only counted, for the
--   counters of the app. get_plus_v2() reads both.
-- Staging first, with the founder's go-ahead. Re-applying changes nothing.

create or replace function private.plus_quota_limits()
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select jsonb_build_object('lasciato', 10, 'foto', 40);
$$;
revoke all on function private.plus_quota_limits() from public, anon, authenticated, service_role;

-- The first day of the Europe/Rome month of at_time.
create or replace function private.plus_month_start(at_time timestamptz)
returns date
language sql
stable
set search_path = ''
as $$
  select pg_catalog.date_trunc('month', at_time at time zone 'Europe/Rome')::date;
$$;
revoke all on function private.plus_month_start(timestamptz) from public, anon, authenticated, service_role;

-- Lasciato per te with a photo, a voice note, a video or music, sent this month.
create or replace function private.plus_left_media_used(p_user uuid, at_time timestamptz default now())
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer from public.left_for_you l
  where l.sender_id = p_user and l.kind in ('photo', 'audio', 'video', 'music')
    and l.created_at >= (private.plus_month_start(at_time)::timestamp at time zone 'Europe/Rome');
$$;
revoke all on function private.plus_left_media_used(uuid, timestamptz) from public, anon, authenticated, service_role;

-- Photos in Ricordi: covers and album photos, without the memories of Play Us.
create or replace function private.plus_photos_used(p_couple uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select ((select count(*) from public.moments m
           where m.couple_id = p_couple
             and not exists (select 1 from public.play_us_sessions ps where ps.moment_id = m.id))
        + (select count(*) from public.moment_photos mp
           where mp.couple_id = p_couple
             and not exists (select 1 from public.play_us_sessions ps where ps.moment_id = mp.moment_id)))::integer;
$$;
revoke all on function private.plus_photos_used(uuid) from public, anon, authenticated, service_role;

create index if not exists play_us_sessions_moment_idx on public.play_us_sessions (moment_id) where moment_id is not null;

create or replace function private.plus_left_media_quota()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  lim integer := (private.plus_quota_limits()->>'lasciato')::integer;
begin
  if new.kind not in ('photo', 'audio', 'video', 'music') then
    return new;
  end if;
  -- From the app (a signed-in person): the server's clock, never the phone's.
  if auth.uid() is not null then
    new.created_at := pg_catalog.now();
  end if;
  -- A row for another couple is refused by the row policies (42501), which
  -- run after this trigger: no quota answer for it.
  if new.couple_id is distinct from private.current_couple_id() and auth.uid() is not null then
    return new;
  end if;
  if not private.plus_quotas_on() or coalesce(private.couple_has_plus(new.couple_id), false) then
    return new;
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('plus_left_media:' || new.sender_id::text, 0));
  if private.plus_left_media_used(new.sender_id) >= lim then
    raise exception using errcode = 'P0001', message = 'plus quota reached',
      detail = 'quota=lasciato;limit=' || lim || ';resets_on='
        || ((private.plus_month_start(pg_catalog.now()) + interval '1 month')::date)::text;
  end if;
  return new;
end;
$$;
revoke all on function private.plus_left_media_quota() from public, anon, authenticated, service_role;

drop trigger if exists left_for_you_plus_quota on public.left_for_you;
create trigger left_for_you_plus_quota
  before insert on public.left_for_you
  for each row execute function private.plus_left_media_quota();

create or replace function private.plus_photo_quota()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  lim integer := (private.plus_quota_limits()->>'foto')::integer;
  -- moments: the memory itself; moment_photos: the memory it belongs to.
  mid uuid := coalesce((pg_catalog.to_jsonb(new)->>'moment_id')::uuid, new.id);
begin
  if exists (select 1 from public.play_us_sessions ps where ps.moment_id = mid) then
    return new;
  end if;
  -- A row for another couple is refused by the row policies (42501).
  if new.couple_id is distinct from private.current_couple_id() and auth.uid() is not null then
    return new;
  end if;
  if not private.plus_quotas_on() or coalesce(private.couple_has_plus(new.couple_id), false) then
    return new;
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('plus_photos:' || new.couple_id::text, 0));
  if private.plus_photos_used(new.couple_id) >= lim then
    raise exception using errcode = 'P0001', message = 'plus quota reached',
      detail = 'quota=foto;limit=' || lim;
  end if;
  return new;
end;
$$;
revoke all on function private.plus_photo_quota() from public, anon, authenticated, service_role;

drop trigger if exists moments_plus_quota on public.moments;
create trigger moments_plus_quota
  before insert on public.moments
  for each row execute function private.plus_photo_quota();
drop trigger if exists moment_photos_plus_quota on public.moment_photos;
create trigger moment_photos_plus_quota
  before insert on public.moment_photos
  for each row execute function private.plus_photo_quota();

-- get_plus_v2 (plus_limiti_v1) with the two new quotas: Lasciato per te is
-- counted for the caller, the photos for the couple.
create or replace function public.get_plus_v2()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  cid uuid;
  at_time timestamptz := private.game_v2_clock();
  has_plus boolean;
  payer_id uuid;
  payer_name text;
  payer_source text;
  payer_status text;
  payer_expires timestamptz;
  gioca jsonb;
  today date := private.play_us_today();
  pu_used integer;
  board_used integer;
  limits jsonb := private.plus_quota_limits();
  details jsonb := '{}'::jsonb;
begin
  if uid is null then raise exception using errcode = '42501', message = 'authentication required'; end if;
  select p.couple_id into cid from public.profiles p where p.id = uid;
  if cid is null then raise exception using errcode = '42501', message = 'not a couple member'; end if;

  has_plus := coalesce(private.couple_has_plus(cid, at_time), false);
  -- Who pays: the caller first when both do, then the longest entitlement.
  select e.user_id, p.display_name, e.source, e.status, e.expires_at
    into payer_id, payer_name, payer_source, payer_status, payer_expires
  from public.plus_entitlements e
  join public.profiles p on p.id = e.user_id
  where p.couple_id = cid and e.status in ('active', 'grace')
    and (e.expires_at is null or e.expires_at > at_time)
  order by (e.user_id = uid) desc, e.expires_at desc nulls first, p.display_name
  limit 1;
  if payer_id = uid then
    details := jsonb_build_object('source', payer_source, 'status', payer_status, 'expires_at', payer_expires);
  end if;

  gioca := private.game_v2_week_usage(cid, at_time);
  select count(*)::integer into pu_used from public.play_us_sessions s
  where s.couple_id = cid and s.day = today and s.spent;
  select count(*)::integer into board_used from public.us_bacheca_pins b where b.couple_id = cid;

  return jsonb_build_object(
    'active', has_plus,
    'by', payer_name,
    'mine', coalesce(payer_id = uid, false),
    'sale', private.plus_sale(),
    'quotas_on', private.plus_quotas_on(),
    -- limit null: «senza limite» for the app (the server keeps its cap).
    'quotas', jsonb_build_object(
      'gioca', jsonb_build_object('used', (gioca->>'day_used')::integer,
        'limit', case when has_plus then null else (gioca->>'limit')::integer end,
        'resets_on', gioca->>'resets_on'),
      'play_us', jsonb_build_object('used', pu_used, 'limit', private.play_us_daily_limit(cid),
        'resets_on', today + 1),
      'bacheca', jsonb_build_object('used', board_used,
        'limit', case when has_plus then null else private.us_bacheca_limit(cid) end),
      'lasciato', jsonb_build_object('used', private.plus_left_media_used(uid, pg_catalog.now()),
        'limit', case when has_plus then null else (limits->>'lasciato')::integer end,
        'resets_on', (private.plus_month_start(pg_catalog.now()) + interval '1 month')::date),
      'foto', jsonb_build_object('used', private.plus_photos_used(cid),
        'limit', case when has_plus then null else (limits->>'foto')::integer end))
  ) || details;
end;
$$;
revoke all on function public.get_plus_v2() from public, anon, authenticated, service_role;
grant execute on function public.get_plus_v2() to authenticated;
