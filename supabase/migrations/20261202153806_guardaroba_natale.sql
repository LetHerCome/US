-- Il guardaroba di Natale (founder, 02/12/2026; tavola «Natale in US»
-- approvata, https://claude.ai/artifact/XectEy4dwQ2H62JAPRYPy4). Needs
-- 20261202153759_natale_stagioni (private.season_open).
--
-- Two accessories for everyone, free, in the season «natale_guardaroba»
-- (20 December – 6 January, Europe/Rome, every year):
--   * natale: the Christmas hat on the head (the tip falls to the side, white
--     pompom: version A of the tavola);
--   * sciarpa_natale: the knitted Christmas scarf at the neck.
-- The person chooses them in the wardrobe; nothing is put on by itself. When
-- the season ends they come off by themselves: a daily job takes them off
-- whoever still wears them (the rest of the outfit stays), and the app stops
-- drawing them the same day.

do $guardaroba_natale_preflight$
declare r record; body text; src text;
begin
  if pg_catalog.to_regprocedure('private.season_open(text,timestamp with time zone)') is null then
    raise exception using errcode = 'P0001', message = 'guardaroba natale: run 20261202153759_natale_stagioni first';
  end if;
  for r in select * from (values
    ('private.character_unlocks(uuid)', '5144634b0ce2d48d364fe397b7d199ca'),
    ('public.set_my_character_look(text,text)', '0b5d9f79ed5683b73be9a199459b014a')
  ) v(sig, audited) loop
    select p.prosrc, pg_catalog.md5(pg_catalog.replace(p.prosrc, E'\r', '')) into src, body
    from pg_catalog.pg_proc p where p.oid = pg_catalog.to_regprocedure(r.sig);
    -- A re-apply finds this file's own bodies, which name sciarpa_natale.
    if body is null or (body <> r.audited and pg_catalog.strpos(src, 'sciarpa_natale') = 0) then
      raise exception using errcode = 'P0001', message = 'guardaroba natale: ' || r.sig || ' is not the audited version',
        detail = coalesce(body, 'missing');
    end if;
  end loop;
end;
$guardaroba_natale_preflight$;

-- ---------------------------------------------------------------- the two new ids
alter table public.profiles drop constraint if exists profiles_character_head_check;
alter table public.profiles add constraint profiles_character_head_check
  check (character_head in ('cappello', 'fiocco', 'cuffie', 'corona', 'coroncina', 'festa', 'cento', 'natale'));
alter table public.profiles drop constraint if exists profiles_character_face_check;
alter table public.profiles add constraint profiles_character_face_check
  check (character_face in ('occhiali', 'sole', 'sciarpina', 'gala', 'macchinetta', 'sciarpa_natale'));

-- ---------------------------------------------------------------- what is unlocked
-- The ladder and the real moments as before; the Natale pair in its season.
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
  ) u;
$$;
revoke all on function private.character_unlocks(uuid) from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------- dressing my character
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
  if p_head is not null and p_head not in ('cappello', 'fiocco', 'cuffie', 'corona', 'coroncina', 'festa', 'cento', 'natale') then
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

-- ---------------------------------------------------------------- off when the season ends
-- Takes the Natale pair off whoever still wears it out of its season. The
-- other place of the outfit stays. Returns how many profiles changed.
create or replace function private.character_season_tidy()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare n integer;
begin
  if private.season_open('natale_guardaroba', now()) then return 0; end if;
  update public.profiles
     set character_head = case when character_head = 'natale' then null else character_head end,
         character_face = case when character_face = 'sciarpa_natale' then null else character_face end
   where character_head = 'natale' or character_face = 'sciarpa_natale';
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke all on function private.character_season_tidy() from public, anon, authenticated, service_role;

-- Every night at 00:05 in Rome in winter (23:05 UTC). A plain SQL job: no
-- Edge Function, no secret, so it runs on staging too. cron.schedule with the
-- same name updates the job in place, so re-running converges.
do $guardaroba_natale_cron$
begin
  if pg_catalog.to_regclass('cron.job') is null then
    raise notice 'guardaroba natale: pg_cron missing, nothing scheduled';
    return;
  end if;
  if exists (select 1 from cron.job where jobname = 'us-character-season-tidy' and username is distinct from current_user) then
    raise exception using errcode = 'P0001', message = 'guardaroba natale: us-character-season-tidy is owned by another role';
  end if;
  perform cron.schedule('us-character-season-tidy', '5 23 * * *', $cron$ select private.character_season_tidy(); $cron$);
end;
$guardaroba_natale_cron$;
