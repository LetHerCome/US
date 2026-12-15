-- Le feste: cappello, stemma, effetto (founder, 02/12/2026; tavola «Buon anno
-- nuovo», sezione «Le feste», approvata: «Approvo tutto per il resto»,
-- https://claude.ai/artifact/CWwWQ4VDUiJ6JPHXwjAuvf). Needs
-- 20261202153759_natale_stagioni and 20261202153806_guardaroba_natale.
--
-- 1. Two seasons more (private.content_seasons, Europe/Rome, every year):
--    capodanno (31 December – 6 January: the crest and the Fuochi) and
--    capodanno_guardaroba (27 December – 6 January: the hat).
-- 2. Il cappellino di Capodanno («Mezzanotte»: blue-night cone, gold stars,
--    fringe and a tinsel pompom) in the wardrobe for everyone in its season,
--    like the Natale pair; the nightly job takes it off afterwards.
-- 3. Gli stemmi con l'anno, earned by the couple once and kept for ever:
--      natale_<year>    finishing a round of la scheda «Natale» in its season
--                       (the year of that December);
--      capodanno_<year> both answering the question of the day on a day
--                       between 31 December and 6 January (the year of that January).
--    Each person sees the unlock moment once (private.couple_crest_views).
-- 4. The effects come with the crest and last to 6 January: Lucine on the US
--    symbol (Natale) and Fuochi on Oggi (Capodanno). public.get_feste_v1 says
--    which crests the couple has and which effects are on now.
-- Free for everyone, never Plus (decision 9 of the tavola).

do $feste_preflight$
declare r record; body text; src text;
begin
  if pg_catalog.to_regclass('private.content_seasons') is null then
    raise exception using errcode = 'P0001', message = 'feste: run 20261202153759_natale_stagioni first';
  end if;
  for r in select * from (values
    ('private.character_unlocks(uuid)', '59962a9629cf4c7d48b78d6609f9c09b'),
    ('public.set_my_character_look(text,text)', '1b4c5fdd2bc096bbcbad2c352b94654f'),
    ('private.character_season_tidy()', '4dae831d3ce6c1608b6e7d40d9645920')
  ) v(sig, audited) loop
    select p.prosrc, pg_catalog.md5(pg_catalog.replace(p.prosrc, E'\r', '')) into src, body
    from pg_catalog.pg_proc p where p.oid = pg_catalog.to_regprocedure(r.sig);
    -- A re-apply finds this file's own bodies, which name capodanno.
    if body is null or (body <> r.audited and pg_catalog.strpos(src, 'capodanno') = 0) then
      raise exception using errcode = 'P0001', message = 'feste: ' || r.sig || ' is not the audited version',
        detail = coalesce(body, 'missing');
    end if;
  end loop;
end;
$feste_preflight$;

-- ---------------------------------------------------------------- 1. seasons
insert into private.content_seasons (key, starts_on, ends_on, note) values
  ('capodanno', '12-31', '01-06', 'Lo stemma di Capodanno e i Fuochi su Oggi.'),
  ('capodanno_guardaroba', '12-27', '01-06', 'Il cappellino di Capodanno nel guardaroba.')
on conflict (key) do nothing;

-- ---------------------------------------------------------------- 2. il cappellino di Capodanno
alter table public.profiles drop constraint if exists profiles_character_head_check;
alter table public.profiles add constraint profiles_character_head_check
  check (character_head in ('cappello', 'fiocco', 'cuffie', 'corona', 'coroncina', 'festa', 'cento', 'natale', 'capodanno'));

create or replace function private.character_unlocks(p_couple uuid)
returns text[]
language sql
stable
security definer
set search_path = ''
as $$
  with c as (
    select private.progression_level(coalesce(bond_xp, 0)) as level_no, created_at from public.couples where id = p_couple
  ), bylevel(item, need) as (
    values ('occhiali', 2), ('cappello', 4), ('fiocco', 7), ('sciarpina', 9), ('sole', 12),
           ('gala', 14), ('cuffie', 17), ('coroncina', 20), ('corona', 25)
  )
  select coalesce(array_agg(item order by item), '{}'::text[]) from (
    select b.item from bylevel b, c where c.level_no >= b.need
    union all
    select 'macchinetta' where exists (select 1 from public.moments m where m.couple_id = p_couple)
    union all
    select 'cento' from c where c.created_at <= now() - interval '100 days'
    union all
    select 'festa' from c where c.created_at <= now() - interval '365 days'
    union all
    select x.item from (values ('natale'), ('sciarpa_natale')) x(item), c
     where private.season_open('natale_guardaroba', now())
    union all
    select 'capodanno' from c where private.season_open('capodanno_guardaroba', now())
  ) u;
$$;
revoke all on function private.character_unlocks(uuid) from public, anon, authenticated, service_role;

create or replace function public.set_my_character_look(p_head text, p_face text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  me public.profiles;
  unlocked text[];
begin
  select * into me from public.profiles where id = auth.uid();
  if me.id is null then raise exception 'not signed in'; end if;
  if me.couple_id is null then raise exception 'no couple'; end if;
  if p_head is not null and p_head not in ('cappello', 'fiocco', 'cuffie', 'corona', 'coroncina', 'festa', 'cento', 'natale', 'capodanno') then
    raise exception 'invalid head';
  end if;
  if p_face is not null and p_face not in ('occhiali', 'sole', 'sciarpina', 'gala', 'macchinetta', 'sciarpa_natale') then
    raise exception 'invalid face';
  end if;
  unlocked := private.character_unlocks(me.couple_id);
  if p_head is not null and not (p_head = any(unlocked)) then raise exception 'locked'; end if;
  if p_face is not null and not (p_face = any(unlocked)) then raise exception 'locked'; end if;
  update public.profiles set character_head = p_head, character_face = p_face where id = me.id;
  return jsonb_build_object('head', p_head, 'face', p_face, 'unlocked', to_jsonb(unlocked));
end;
$$;
revoke all on function public.set_my_character_look(text, text) from public, anon, authenticated, service_role;
grant execute on function public.set_my_character_look(text, text) to authenticated;

-- Takes off whoever still wears a seasonal accessory out of its season (the
-- Natale pair, the Capodanno hat). The other place of the outfit stays.
create or replace function private.character_season_tidy()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare n integer;
  natale_off boolean := not private.season_open('natale_guardaroba', now());
  capodanno_off boolean := not private.season_open('capodanno_guardaroba', now());
begin
  update public.profiles
     set character_head = case when (natale_off and character_head = 'natale') or (capodanno_off and character_head = 'capodanno') then null else character_head end,
         character_face = case when natale_off and character_face = 'sciarpa_natale' then null else character_face end
   where (natale_off and (character_head = 'natale' or character_face = 'sciarpa_natale'))
      or (capodanno_off and character_head = 'capodanno');
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke all on function private.character_season_tidy() from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------- 3. gli stemmi
create table if not exists private.couple_crests (
  couple_id uuid not null references public.couples(id) on delete cascade,
  feast text not null check (feast in ('natale', 'capodanno')),
  year integer not null check (year between 2026 and 2100),
  earned_at timestamptz not null default now(),
  primary key (couple_id, feast, year)
);
alter table private.couple_crests enable row level security;
revoke all on table private.couple_crests from public, anon, authenticated;
comment on table private.couple_crests is 'Le feste (02/12/2026): the crests with the year a couple earned (natale: a round of la scheda Natale in its season; capodanno: both answered the question of the day between 31/12 and 6/01). Kept for ever.';

create table if not exists private.couple_crest_views (
  couple_id uuid not null,
  feast text not null,
  year integer not null,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  seen_at timestamptz not null default now(),
  primary key (couple_id, feast, year, profile_id),
  foreign key (couple_id, feast, year) references private.couple_crests(couple_id, feast, year) on delete cascade
);
alter table private.couple_crest_views enable row level security;
revoke all on table private.couple_crest_views from public, anon, authenticated;
create index if not exists couple_crest_views_profile_idx on private.couple_crest_views(profile_id);

-- The year a crest of that feast carries for a Rome day: Natale is the year of
-- its December, Capodanno the year of its January.
create or replace function private.crest_year(p_feast text, p_day date)
returns integer
language sql
immutable
set search_path = ''
as $$
  select case
    when p_feast = 'natale' then pg_catalog.date_part('year', p_day)::integer - (pg_catalog.date_part('month', p_day) <= 6)::integer
    else pg_catalog.date_part('year', p_day)::integer + (pg_catalog.date_part('month', p_day) = 12)::integer
  end;
$$;
revoke all on function private.crest_year(text, date) from public, anon, authenticated, service_role;

create or replace function private.crest_award(p_couple uuid, p_feast text, p_day date, p_at timestamptz)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into private.couple_crests (couple_id, feast, year, earned_at)
  values (p_couple, p_feast, private.crest_year(p_feast, p_day), p_at)
  on conflict do nothing;
$$;
revoke all on function private.crest_award(uuid, text, date, timestamptz) from public, anon, authenticated, service_role;

-- Natale: a round of la scheda «Natale» finished inside its season.
create or replace function private.crest_game_trigger()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.completed_at is null and new.completed_at is not null and new.game_family = 'natale'
     and private.season_open('natale', new.completed_at) then
    perform private.crest_award(new.couple_id, 'natale', (new.completed_at at time zone 'Europe/Rome')::date, new.completed_at);
  end if;
  return new;
end;
$$;
revoke all on function private.crest_game_trigger() from public, anon, authenticated, service_role;
drop trigger if exists crest_natale_game on public.game_sessions;
create trigger crest_natale_game after update of completed_at on public.game_sessions
  for each row execute function private.crest_game_trigger();

-- Capodanno: the second answer of the couple to a question of the day between 31/12 and 6/01.
create or replace function private.crest_daily_trigger()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare d date;
begin
  select q.question_date into d from public.daily_questions q where q.id = new.question_id;
  if d is null or not private.season_open('capodanno', (d + time '12:00') at time zone 'Europe/Rome') then return new; end if;
  if (select pg_catalog.count(distinct a.user_id) from public.daily_answers a
       where a.question_id = new.question_id and a.couple_id = new.couple_id) >= 2 then
    perform private.crest_award(new.couple_id, 'capodanno', d, pg_catalog.now());
  end if;
  return new;
end;
$$;
revoke all on function private.crest_daily_trigger() from public, anon, authenticated, service_role;
drop trigger if exists crest_capodanno_daily on public.daily_answers;
create trigger crest_capodanno_daily after insert on public.daily_answers
  for each row execute function private.crest_daily_trigger();

-- ---------------------------------------------------------------- 4. what the app reads
-- The couple's crests (newest first, with whether I have seen the moment) and
-- the effects on now: Lucine with this season's Natale crest, Fuochi with this
-- season's Capodanno crest, each only inside its season.
create or replace function public.get_feste_v1()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  cid uuid;
  today date := (pg_catalog.now() at time zone 'Europe/Rome')::date;
begin
  if uid is null then raise exception using errcode = '42501', message = 'authentication required'; end if;
  select p.couple_id into cid from public.profiles p where p.id = uid;
  if cid is null then
    return pg_catalog.jsonb_build_object('crests', '[]'::jsonb, 'effects', pg_catalog.jsonb_build_object('lucine', false, 'fuochi', false));
  end if;
  return pg_catalog.jsonb_build_object(
    'crests', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
               'id', c.feast || '_' || c.year, 'feast', c.feast, 'year', c.year, 'earned_at', c.earned_at,
               'seen', exists (select 1 from private.couple_crest_views v
                                where v.couple_id = c.couple_id and v.feast = c.feast and v.year = c.year and v.profile_id = uid))
             order by c.earned_at desc, c.feast)
        from private.couple_crests c where c.couple_id = cid), '[]'::jsonb),
    'effects', pg_catalog.jsonb_build_object(
      'lucine', private.season_open('natale', pg_catalog.now()) and exists (
        select 1 from private.couple_crests c where c.couple_id = cid and c.feast = 'natale' and c.year = private.crest_year('natale', today)),
      'fuochi', private.season_open('capodanno', pg_catalog.now()) and exists (
        select 1 from private.couple_crests c where c.couple_id = cid and c.feast = 'capodanno' and c.year = private.crest_year('capodanno', today))),
    'until', case when private.season_open('natale', pg_catalog.now()) then
      pg_catalog.make_date(private.crest_year('capodanno', today), 1, 6) end);
end;
$$;
revoke all on function public.get_feste_v1() from public, anon;
grant execute on function public.get_feste_v1() to authenticated;

-- I have seen the moment of that crest (idempotent; only a crest of my couple).
create or replace function public.see_crest_v1(p_crest text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  cid uuid;
  f text := pg_catalog.split_part(coalesce(p_crest, ''), '_', 1);
  y integer;
begin
  if uid is null then raise exception using errcode = '42501', message = 'authentication required'; end if;
  if coalesce(p_crest, '') !~ '^(natale|capodanno)_[0-9]{4}$' then raise exception using errcode = '22023', message = 'invalid crest'; end if;
  y := pg_catalog.split_part(p_crest, '_', 2)::integer;
  select p.couple_id into cid from public.profiles p where p.id = uid;
  if cid is null or not exists (select 1 from private.couple_crests c where c.couple_id = cid and c.feast = f and c.year = y) then
    return false;
  end if;
  insert into private.couple_crest_views (couple_id, feast, year, profile_id) values (cid, f, y, uid)
  on conflict do nothing;
  return true;
end;
$$;
revoke all on function public.see_crest_v1(text) from public, anon;
grant execute on function public.see_crest_v1(text) to authenticated;
