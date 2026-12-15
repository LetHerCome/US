-- Noi: gli impegni dal calendario del telefono (founder, tavola approvata il
-- 07/12/2026, opzione A). The commitments of the phone's calendar (where
-- Google Calendar already is) appear in the Noi calendar, for both partners.
-- US only reads: it never writes, moves or deletes anything in the phone.
--
-- * The app reads the next 60 days of the calendars the user chose, at launch
--   and on return to the foreground (at most every 15 minutes), and sends
--   them here replacing all of its own (replace-all per user). Only the event
--   id, the title, start, end, all day and the calendar id: never place,
--   attendees or notes. With «Solo «Impegnato»» the title never leaves the
--   phone: it arrives here as null and the partner reads «Impegnato».
-- * The table is closed to the app (RLS on, no policy, no grant): three
--   SECURITY DEFINER functions are the only way in, each with its own check
--   of who calls and of the couple, as the calendar of Noi.
--     phone_calendar_replace(jsonb)              the caller's rows, replaced
--     phone_calendar_between(date, date)         the couple's rows in a span
--     phone_calendar_clear()                     «Scollega il calendario»
-- * Personal data: user_id cascades from profiles, so deleting the account
--   removes them; leaving the couple (or joining another) removes them too
--   (trigger on profiles.couple_id). The couple's erasure cascades them.
-- * Shape as calendar_entries: a timed commitment has starts_at/ends_at, a
--   whole day start_date/end_date (end included), so the app reuses the same
--   date rules.
-- Re-applying this migration changes nothing.

create table if not exists public.phone_calendar_events (
  user_id uuid not null,
  couple_id uuid not null,
  event_key text not null,
  calendar_key text not null,
  title text,
  is_all_day boolean not null default false,
  starts_at timestamp with time zone,
  ends_at timestamp with time zone,
  start_date date,
  end_date date,
  synced_at timestamp with time zone not null default now(),
  constraint phone_calendar_events_pkey primary key (user_id, event_key),
  constraint phone_calendar_events_user_id_fkey foreign key (user_id) references public.profiles(id) on delete cascade,
  constraint phone_calendar_events_couple_id_fkey foreign key (couple_id) references public.couples(id) on delete cascade,
  constraint phone_calendar_events_event_key check (char_length(event_key) between 1 and 200),
  constraint phone_calendar_events_calendar_key check (char_length(calendar_key) between 1 and 200),
  constraint phone_calendar_events_title check (title is null or char_length(title) between 1 and 200),
  constraint phone_calendar_events_when check (
    (is_all_day and start_date is not null and end_date is not null and starts_at is null and ends_at is null
      and end_date >= start_date and end_date - start_date <= 62)
    or (not is_all_day and starts_at is not null and ends_at is not null and start_date is null and end_date is null
      and ends_at >= starts_at and ends_at - starts_at <= interval '62 days')
  )
);
comment on table public.phone_calendar_events is 'Noi, calendario del telefono (07/12/2026): the next 60 days of the calendars a member chose on the phone, read only. Personal data, seen by the couple through phone_calendar_between().';
create index if not exists phone_calendar_events_couple_id_idx on public.phone_calendar_events (couple_id);

alter table public.phone_calendar_events enable row level security;
revoke all on table public.phone_calendar_events from public, anon, authenticated;
grant all on table public.phone_calendar_events to service_role;

-- (a) The caller's commitments, all replaced by the ones sent. p_events is an
-- array of {key, calendar, title, all_day, start, end} where start/end are
-- ISO instants for a timed commitment and dates (end included) for a whole
-- day. At most 500; only what touches yesterday .. the next 62 days is kept.
-- Returns how many were saved.
create or replace function public.phone_calendar_replace(p_events jsonb)
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  cid uuid;
  first_day date := (pg_catalog.now() at time zone 'Europe/Rome')::date - 1;
  last_day date := (pg_catalog.now() at time zone 'Europe/Rome')::date + 62;
  saved integer;
begin
  select p.couple_id into cid from public.profiles p where p.id = uid;
  if uid is null or cid is null then
    raise exception using errcode = '42501', message = 'authentication required';
  end if;
  if p_events is null or pg_catalog.jsonb_typeof(p_events) <> 'array' then
    raise exception using errcode = '22023', message = 'phone_calendar_invalid';
  end if;
  if pg_catalog.jsonb_array_length(p_events) > 500 then
    raise exception using errcode = '22023', message = 'phone_calendar_too_many';
  end if;
  if exists (select 1 from pg_catalog.jsonb_array_elements(p_events) e where pg_catalog.jsonb_typeof(e) <> 'object') then
    raise exception using errcode = '22023', message = 'phone_calendar_invalid';
  end if;

  -- One sync at a time per person, so two quick ones never mix their rows.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('phone_calendar:' || uid::text, 0));

  delete from public.phone_calendar_events where user_id = uid;

  insert into public.phone_calendar_events as t
    (user_id, couple_id, event_key, calendar_key, title, is_all_day, starts_at, ends_at, start_date, end_date, synced_at)
  select uid, cid, x.event_key, x.calendar_key, x.title, x.all_day,
         case when x.all_day then null else (x.start_text)::timestamptz end,
         case when x.all_day then null else (x.end_text)::timestamptz end,
         case when x.all_day then (x.start_text)::date end,
         case when x.all_day then (x.end_text)::date end,
         pg_catalog.now()
  from (
    select pg_catalog.btrim(e ->> 'key') as event_key,
           pg_catalog.btrim(e ->> 'calendar') as calendar_key,
           nullif(pg_catalog.left(pg_catalog.btrim(coalesce(e ->> 'title', '')), 200), '') as title,
           coalesce((e ->> 'all_day')::boolean, false) as all_day,
           e ->> 'start' as start_text,
           e ->> 'end' as end_text
    from pg_catalog.jsonb_array_elements(p_events) e
  ) x
  -- One CASE, so the shape is checked before any text becomes a date.
  where case
    when pg_catalog.char_length(coalesce(x.event_key, '')) not between 1 and 200
      or pg_catalog.char_length(coalesce(x.calendar_key, '')) not between 1 and 200
      or x.start_text is null or x.end_text is null then false
    when x.all_day then case
      when x.start_text ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' and x.end_text ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then
        (x.end_text)::date >= (x.start_text)::date and (x.end_text)::date - (x.start_text)::date <= 62
          and (x.end_text)::date >= first_day and (x.start_text)::date <= last_day
      else false end
    else case
      when x.start_text ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}' and x.end_text ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}' then
        (x.end_text)::timestamptz >= (x.start_text)::timestamptz
          and (x.end_text)::timestamptz - (x.start_text)::timestamptz <= interval '62 days'
          and (x.end_text)::timestamptz >= first_day::timestamptz and (x.start_text)::timestamptz < (last_day + 1)::timestamptz
      else false end
  end
  on conflict (user_id, event_key) do nothing;

  get diagnostics saved = row_count;
  return saved;
end;
$$;
revoke all on function public.phone_calendar_replace(jsonb) from public, anon;
grant execute on function public.phone_calendar_replace(jsonb) to authenticated;

-- (b) The couple's commitments touching p_from .. p_to (p_to excluded): the
-- caller's own and the partner's, only while both are in the caller's couple.
-- The calendar id never leaves: the partner does not need it.
create or replace function public.phone_calendar_between(p_from date, p_to date)
returns table (
  user_id uuid,
  event_key text,
  title text,
  is_all_day boolean,
  starts_at timestamp with time zone,
  ends_at timestamp with time zone,
  start_date date,
  end_date date
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  cid uuid;
begin
  select p.couple_id into cid from public.profiles p where p.id = uid;
  if uid is null or cid is null then
    raise exception using errcode = '42501', message = 'authentication required';
  end if;
  if p_from is null or p_to is null or p_to <= p_from or p_to - p_from > 400 then
    raise exception using errcode = '22023', message = 'phone_calendar_range';
  end if;
  return query
    select e.user_id, e.event_key, e.title, e.is_all_day, e.starts_at, e.ends_at, e.start_date, e.end_date
    from public.phone_calendar_events e
    join public.profiles owner on owner.id = e.user_id and owner.couple_id = e.couple_id
    where e.couple_id = cid
      and case when e.is_all_day
        then e.start_date < p_to and e.end_date >= p_from
        -- A day on either side: the phone shows them in its own time zone.
        else e.starts_at < (p_to + 1)::timestamptz and e.ends_at >= (p_from - 1)::timestamptz
      end
    order by coalesce(e.starts_at, e.start_date::timestamptz), e.event_key;
end;
$$;
revoke all on function public.phone_calendar_between(date, date) from public, anon;
grant execute on function public.phone_calendar_between(date, date) to authenticated;

-- (c) «Scollega il calendario»: every commitment the caller sent goes.
create or replace function public.phone_calendar_clear()
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  gone integer;
begin
  if uid is null then
    raise exception using errcode = '42501', message = 'authentication required';
  end if;
  delete from public.phone_calendar_events where user_id = uid;
  get diagnostics gone = row_count;
  return gone;
end;
$$;
revoke all on function public.phone_calendar_clear() from public, anon;
grant execute on function public.phone_calendar_clear() to authenticated;

-- Leaving the couple, or moving to another one, takes the commitments away.
create or replace function private.phone_calendar_left_couple()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.phone_calendar_events where user_id = new.id;
  return null;
end;
$$;
revoke all on function private.phone_calendar_left_couple() from public, anon, authenticated;

drop trigger if exists phone_calendar_left_couple on public.profiles;
create trigger phone_calendar_left_couple
  after update of couple_id on public.profiles
  for each row when (old.couple_id is distinct from new.couple_id)
  execute function private.phone_calendar_left_couple();
