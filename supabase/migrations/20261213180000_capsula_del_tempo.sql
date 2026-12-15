-- Capsula del tempo (founder, 13/12/2026: «una cosa che deve aprire il 25 e le
-- arriva il reminder come notifica»; choices: inside Lasciato per te, a sealed
-- envelope with the countdown, at 9 in the morning). STAGING ONLY until the
-- founder decides otherwise: never apply to production without an explicit,
-- separate yes.
--
-- A Lasciato per te with a day (opens_at). The server keeps it at 9:00 in Rome.
-- Until then whoever receives it knows that it is there, from whom and when
-- (left_for_you_capsules), never what: the row is hidden from them, its photo,
-- voice or video too (a capsule- file in left/), it cannot be marked seen nor
-- kept. On the day it is a normal Lasciato per te: the row shows, the push
-- worker says «Oggi puoi aprire la capsula». Unseen rows are never cleaned
-- (cleanup needs seen_at), so a capsule waits as long as it must.

alter table public.left_for_you add column if not exists opens_at timestamptz;

-- The ones still waiting, for her list and for the push worker on the day.
create index if not exists left_for_you_capsule_waiting_idx
  on public.left_for_you (recipient_id, opens_at)
  where opens_at is not null and seen_at is null;

-- ---------------------------------------------------------------- the day
create or replace function private.left_for_you_capsule_day()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  day date;
begin
  if new.opens_at is null then
    return new;
  end if;
  -- The day in Rome, at 9:00: whatever hour the phone sent.
  day := (new.opens_at at time zone 'Europe/Rome')::date;
  new.opens_at := (day + time '09:00') at time zone 'Europe/Rome';
  if new.opens_at <= pg_catalog.now()
     or day > (pg_catalog.now() at time zone 'Europe/Rome')::date + 366 then
    raise exception using errcode = '22023', message = 'capsule_day_invalid';
  end if;
  -- Its photo, voice or video is a capsule- file: the storage policy below
  -- keeps it from her until the day. Any other name would be readable now.
  if new.kind in ('photo', 'audio', 'video')
     and new.media_path !~ '^[^/]+/[^/]+/left/capsule-[^/]+$' then
    raise exception using errcode = '22023', message = 'capsule_media_name';
  end if;
  return new;
end;
$$;
revoke all on function private.left_for_you_capsule_day() from public, anon, authenticated, service_role;

drop trigger if exists left_for_you_capsule_day on public.left_for_you;
create trigger left_for_you_capsule_day
  before insert on public.left_for_you
  for each row execute function private.left_for_you_capsule_day();

-- Not seen and not kept before the day (mark_left_item_seen and
-- conserve_left_for_you are security definer: the guard sits on the rows).
create or replace function private.left_for_you_capsule_sealed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_table_name = 'left_for_you' then
    if new.seen_at is not null and old.seen_at is null
       and old.opens_at is not null and old.opens_at > pg_catalog.now() then
      raise exception using errcode = '42501', message = 'capsule_sealed';
    end if;
    return new;
  end if;
  if exists (select 1 from public.left_for_you l
             where l.id = new.source_item_id and l.opens_at is not null and l.opens_at > pg_catalog.now()) then
    raise exception using errcode = '42501', message = 'capsule_sealed';
  end if;
  return new;
end;
$$;
revoke all on function private.left_for_you_capsule_sealed() from public, anon, authenticated, service_role;

drop trigger if exists left_for_you_capsule_sealed on public.left_for_you;
create trigger left_for_you_capsule_sealed
  before update of seen_at on public.left_for_you
  for each row execute function private.left_for_you_capsule_sealed();

drop trigger if exists conserva_capsule_sealed on public.conserva_contributions;
create trigger conserva_capsule_sealed
  before insert on public.conserva_contributions
  for each row execute function private.left_for_you_capsule_sealed();

-- ---------------------------------------------------------------- who reads
-- The sender always; whoever receives it only from the day (a plain Lasciato
-- per te has no day). Realtime payloads follow the same policy.
alter policy left_for_you_select_participants on public.left_for_you
  using (((couple_id = (select private.current_couple_id()))
    and (((select auth.uid()) = sender_id)
      or (((select auth.uid()) = recipient_id) and (opens_at is null or opens_at <= pg_catalog.now())))));

-- The envelope she sees until the day: when and from whom, never what.
create or replace function public.left_for_you_capsules()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
      'id', l.id, 'sender_id', l.sender_id, 'opens_at', l.opens_at, 'created_at', l.created_at)
    order by l.opens_at, l.created_at), '[]'::jsonb)
  from public.left_for_you l
  where auth.uid() is not null
    and l.couple_id = private.current_couple_id()
    and l.recipient_id = auth.uid()
    and l.seen_at is null
    and l.opens_at is not null
    and l.opens_at > pg_catalog.now();
$$;
revoke all on function public.left_for_you_capsules() from public, anon;
grant execute on function public.left_for_you_capsules() to authenticated;

-- ---------------------------------------------------------------- the media
-- A capsule- file in someone's left/ folder: its owner always; the other one
-- only once a capsule row with that file is theirs to read (the row policy
-- above decides the day). Every other file of the couple: as before.
alter policy us_media_select_same_couple on storage.objects
  using (((bucket_id = 'us-media'::text)
    and ((storage.foldername(name))[1] = (select (private.current_couple_id())::text as current_couple_id))
    and ((name !~ '^[^/]+/[^/]+/left/capsule-')
      or ((storage.foldername(name))[2] = (select (auth.uid())::text as uid))
      or exists (select 1 from public.left_for_you l
                 where l.media_path = objects.name
                   and l.recipient_id = (select auth.uid())
                   and (l.opens_at is null or l.opens_at <= pg_catalog.now())))));
