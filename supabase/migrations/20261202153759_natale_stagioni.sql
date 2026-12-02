-- Natale (founder, 02/12/2026; tavola «Natale in US» approvata,
-- https://claude.ai/artifact/XectEy4dwQ2H62JAPRYPy4). The mechanisms only; the
-- words come with 20261202153802_contenuti_natale.
--
-- 1. Seasons. private.content_seasons says when a theme lives (month-day,
--    Europe/Rome, the window may cross the new year) and comes back every
--    year. A catalog row whose topic opens with a theme that has a season
--    («natale_…») reaches Gioca, Questo o quello and Play Us only inside it
--    (private.content_in_season); every other row is unchanged. Natale:
--    1 December – 6 January. «natale_guardaroba» is the wardrobe's window,
--    read by 20261202153806_guardaroba_natale.
-- 2. La scheda «Natale» in Gioca: start_game_round accepts 'natale' in its
--    season. The round mixes the families like Per voi and takes only the
--    catalog's Natale prompts; it spends a round of the day like any game.
-- 3. Domanda di oggi fissata a un giorno: private.daily_question_pins maps a
--    day of the year (MM-DD) to a template, which materialize_daily_question
--    takes before the weekly rotation. The pinned templates stay inactive, so
--    the rotation never picks them on another day.
--
-- Preflight: the six functions must be the audited bodies, or the bodies this
-- migration writes (a re-apply). Anything else aborts before any change.

do $natale_preflight$
declare r record; body text;
begin
  for r in select * from (values
    ('private.game_v2_candidates(uuid,text,timestamp with time zone)', 'a6ce0564d58ddd2caa1e5ac74b92ba04', '8943761ab479c48662d8968dd8b92083'),
    ('private.game_v2_select_items(uuid,text,timestamp with time zone,integer)', 'ebcd093a7119123559634ad1d6d80200', 'd373b453cdf5718c66565eed6ffeb53f'),
    ('public.start_game_round(text,uuid)', '60b096ee1a0ada7e51a8766865207c99', '83057afd818734f031cf6324fc1c68bc'),
    ('public.start_swipe_round(uuid)', '3eeee19d8ae10f350c912ac870fb8acb', 'ff5b768af033a47428c81c4cf5ce407e'),
    ('public.play_us_answer(uuid,boolean)', 'f158d123c77a27eabd11e6a17c2b1b42', 'aade058a79f01e0bf9edd1ca29326d19'),
    ('private.materialize_daily_question(date)', '1143ae96b5ef681304f23c12e57c2621', 'e379ff06fe216be11b4b696ef0e70840')
  ) v(sig, audited, target) loop
    select pg_catalog.md5(pg_catalog.replace(p.prosrc, E'\r', '')) into body
    from pg_catalog.pg_proc p where p.oid = pg_catalog.to_regprocedure(r.sig);
    if body is null or body not in (r.audited, r.target) then
      raise exception using errcode = 'P0001', message = 'natale: ' || r.sig || ' is not the audited version',
        detail = coalesce(body, 'missing');
    end if;
  end loop;
end;
$natale_preflight$;

-- ---------------------------------------------------------------- 1. seasons
create table if not exists private.content_seasons (
  key text primary key check (key ~ '^[a-z_]+$'),
  starts_on text not null check (starts_on ~ '^(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$'),
  ends_on text not null check (ends_on ~ '^(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$'),
  note text not null
);
alter table private.content_seasons enable row level security;
revoke all on table private.content_seasons from public, anon, authenticated;
comment on table private.content_seasons is 'Natale (02/12/2026): when a theme of the catalog, or a seasonal accessory, lives. Month-day in Europe/Rome, both ends included; ends_on before starts_on crosses the new year. Back every year.';
insert into private.content_seasons (key, starts_on, ends_on, note) values
  ('natale', '12-01', '01-06', 'Le domande di Natale (Gioca, Questo o quello, Play Us) e la scheda «Natale» in Gioca.'),
  ('natale_guardaroba', '12-20', '01-06', 'Il cappello e la sciarpa di Natale nel guardaroba.')
on conflict (key) do nothing;

-- Whether a season is open at that instant. A key without a season is always open.
create or replace function private.season_open(p_key text, p_at timestamptz)
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce((
    select case when s.starts_on <= s.ends_on then d.md between s.starts_on and s.ends_on
                else d.md >= s.starts_on or d.md <= s.ends_on end
      from private.content_seasons s,
           (select pg_catalog.to_char(p_at at time zone 'Europe/Rome', 'MM-DD') as md) d
     where s.key = p_key), true);
$$;
revoke all on function private.season_open(text, timestamptz) from public, anon, authenticated, service_role;

-- A catalog row lives in the season of its theme (the first part of its topic).
create or replace function private.content_in_season(p_topic text, p_at timestamptz)
returns boolean
language sql
stable
set search_path = ''
as $$
  select private.season_open(pg_catalog.split_part(coalesce(p_topic, ''), '_', 1), p_at);
$$;
revoke all on function private.content_in_season(text, timestamptz) from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------- 3. pinned questions of the day
create table if not exists private.daily_question_pins (
  day text primary key check (day ~ '^(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$'),
  template_id text not null references public.daily_question_templates(id)
);
alter table private.daily_question_pins enable row level security;
revoke all on table private.daily_question_pins from public, anon, authenticated;
comment on table private.daily_question_pins is 'Natale (02/12/2026): the question of the day pinned to a day of the year (MM-DD), every year. The template stays inactive so the weekly rotation never takes it.';

-- ---------------------------------------------------------------- 2. la scheda «Natale»
alter table public.game_sessions drop constraint if exists game_sessions_v2_family_check;
alter table public.game_sessions add constraint game_sessions_v2_family_check check (
  engine_version = 1 or game_family = any (array['per_voi', 'swipe', 'natale']::text[]) or game_family = any (private.game_v2_families()));

-- Gioca, the five families and Per voi: the season rule, and 'natale' takes
-- only the Natale prompts of the catalog.
CREATE OR REPLACE FUNCTION private.game_v2_candidates(target_couple uuid, target_family text, at_time timestamp with time zone)
 RETURNS SETOF private.game_v2_candidate
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select ('catalog:' || c.id), private.game_v2_merged_family(c.family), c.mechanic, c.answer_kind, c.question_text, c.predict_text,
    c.options, c.depth, c.topic, 'curated', c.id, c.id, c.version, null::uuid, null::integer,
    '{}'::jsonb, c.cooldown_class, 50 + 3 * (c.depth - 1), null::integer, null::boolean, null::timestamptz
  from public.game_v2_catalog c
  where c.active and c.source_type = 'curated'
    and (target_family = 'per_voi' or c.family = any (private.game_v2_family_pool(target_family))
         or (target_family = 'natale' and c.topic like 'natale\_%'))
    and private.content_in_season(c.topic, at_time)
    and (not c.plus or (select private.couple_has_plus(target_couple)))
  union all
  -- Couple-authored questions (weekly and M11A library). Unplayed ones are
  -- the most authentic content available and rank first.
  select ('custom:' || q.id::text), fam.family,
    case when fam.family = 'quanto_mi_conosci' then 'prediction' else 'reciprocal' end,
    q.answer_kind, q.question_text,
    case when fam.family = 'quanto_mi_conosci' then q.question_text end,
    q.options, 2::smallint, ('custom_' || replace(q.id::text, '-', '_')), 'couple_custom', q.id::text,
    null::text, null::integer, q.id, q.version,
    jsonb_build_object('author_role', q.author_role, 'origin', q.origin),
    'custom',
    case when played.at is not null then 35 when q.origin = 'weekly' then 95 else 85 end,
    null::integer, null::boolean, null::timestamptz
  from public.couple_questions q
  cross join lateral (select private.game_v2_merged_family(case when target_family = 'per_voi' then q.families[1] else target_family end) as family) fam
  left join lateral (select max(s.started_at) as at from public.game_session_items i
    join public.game_sessions s on s.id = i.session_id where i.source_question_id = q.id) played on true
  where q.couple_id = target_couple and q.archived_at is null
    and (target_family = 'per_voi' or q.families && private.game_v2_family_pool(target_family))
    and (fam.family <> 'quanto_mi_conosci' or q.answer_kind = 'choice')
  union all
  select * from private.game_v2_context_candidates(target_couple, target_family, at_time);
$function$;

CREATE OR REPLACE FUNCTION private.game_v2_select_items(target_couple uuid, target_family text, at_time timestamp with time zone, round_ordinal integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare
  picked jsonb := '[]'::jsonb; keys text[] := '{}'; fams text[] := '{}'; topics text[] := '{}';
  sources text[] := '{}'; n_custom integer := 0; n_context integer := 0; n_pred integer := 0;
  n_deep integer := 0; n_light integer := 0;
  pass integer; seed integer; r private.game_v2_candidate;
  -- La scheda «Natale» mixes the families like Per voi.
  per_voi boolean := target_family in ('per_voi', 'natale');
  fam_cap integer := case when target_family in ('per_voi', 'natale') then 2 else 5 end;
begin
  for pass in 0..3 loop
    for seed in 1..3 loop
      exit when jsonb_array_length(picked) >= 5;
      continue when pass > 0 and seed > 1;
      continue when pass = 0 and not per_voi and seed < 3;
      for r in
        select * from private.game_v2_scored_candidates(target_couple, target_family, at_time, round_ordinal) c
        where (pass >= 2 or not c.cooled)
          and (pass <> 0 or (seed = 1 and c.source_type = 'couple_custom' and c.base_score >= 85)
                          or (seed = 2 and c.mechanic = 'prediction')
                          or (seed = 3 and c.depth = 1))
        order by case when pass >= 2 then c.last_played end asc nulls first, c.score desc, c.candidate_key
      loop
        exit when jsonb_array_length(picked) >= 5;
        continue when r.candidate_key = any (keys);
        continue when r.source_type <> 'curated' and (r.source_type || ':' || r.source_ref) = any (sources);
        continue when per_voi and r.mechanic = 'prediction' and n_pred >= 2;
        continue when per_voi and r.source_type = 'couple_custom' and n_custom >= 2;
        continue when r.source_type not in ('curated', 'couple_custom') and n_context >= case when per_voi then 2 else 3 end;
        if pass < 3 then
          continue when r.topic = any (topics);
          continue when (select count(*) from unnest(fams) f where f = r.family) >= fam_cap;
          continue when r.depth = 3 and n_deep >= 2;
          continue when r.depth = 1 and n_light >= 2;
        end if;
        picked := picked || jsonb_build_array(to_jsonb(r));
        keys := keys || r.candidate_key; fams := fams || r.family; topics := topics || r.topic;
        sources := sources || (r.source_type || ':' || r.source_ref);
        n_custom := n_custom + (r.source_type = 'couple_custom')::integer;
        n_context := n_context + (r.source_type not in ('curated', 'couple_custom'))::integer;
        n_pred := n_pred + (r.mechanic = 'prediction')::integer;
        n_deep := n_deep + (r.depth = 3)::integer;
        n_light := n_light + (r.depth = 1)::integer;
        exit when pass = 0;
      end loop;
    end loop;
  end loop;
  -- Lighter opening, meaningful middle, strongest later.
  return coalesce((select jsonb_agg(e order by (e->>'depth')::integer, (e->>'score')::integer, e->>'candidate_key')
    from jsonb_array_elements(picked) e), '[]'::jsonb);
end;
$function$;

CREATE OR REPLACE FUNCTION public.start_game_round(target_family text, request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare actor record; sid uuid; existing_family text; at_time timestamptz := private.game_v2_clock();
  ordinal integer; heavy text; items jsonb; e jsonb; pos integer := 0; subject text;
  sources text[]; source_kind text; usage jsonb;
begin
  select * into actor from private.m11a_actor_locked();
  if request_id is null then raise exception using errcode = '22023', message = 'request id required'; end if;
  if target_family is null or not (target_family in ('per_voi', 'natale') or target_family = any (private.game_v2_families())) then
    raise exception using errcode = '22023', message = 'invalid family';
  end if;

  -- Replay of an earlier request: always the original round, whatever the
  -- allowance or the week is now.
  select s.id, s.game_family into sid, existing_family from public.game_sessions s
    where s.couple_id = actor.caller_couple and s.started_by_role = actor.caller_role
      and s.create_request_id = start_game_round.request_id;
  if sid is not null then
    if existing_family is distinct from target_family then
      raise exception using errcode = '22023', message = 'request already used';
    end if;
    return private.m11a_session_state(sid, actor.caller_couple, actor.caller_role) || jsonb_build_object('resumed', true);
  end if;

  perform pg_advisory_xact_lock(hashtextextended('game_v2_round:' || actor.caller_couple::text || ':' || target_family, 0));
  select s.id into sid from public.game_sessions s
    where s.couple_id = actor.caller_couple and s.started_by_role = actor.caller_role
      and s.create_request_id = start_game_round.request_id and s.game_family = target_family;
  if sid is not null then
    return private.m11a_session_state(sid, actor.caller_couple, actor.caller_role) || jsonb_build_object('resumed', true);
  end if;
  -- An open round of the same mode (from this week or an earlier one) is
  -- resumed and spends nothing.
  select s.id into sid from public.game_sessions s
    where s.couple_id = actor.caller_couple and s.engine_version = 2 and s.game_family = target_family
      and s.completed_at is null;
  if sid is not null then
    return private.m11a_session_state(sid, actor.caller_couple, actor.caller_role) || jsonb_build_object('resumed', true);
  end if;

  -- La scheda «Natale» starts a new round only in its season (an open one
  -- is resumed above whatever the date).
  if target_family = 'natale' and not private.season_open('natale', at_time) then
    raise exception using errcode = 'P0001', message = 'out of season';
  end if;

  -- Weekly budget. Taken after the per-mode lock on every path, so the lock
  -- order is fixed; usage is read again under it (READ COMMITTED: a new
  -- snapshot per statement sees a concurrent start that just committed).
  perform pg_advisory_xact_lock(hashtextextended('game_v2_budget:' || actor.caller_couple::text, 0));
  usage := private.game_v2_week_usage(actor.caller_couple, at_time);
  if target_family = 'per_voi' and not (usage->>'per_voi_available')::boolean then
    raise exception using errcode = 'P0001', message = 'weekly per voi played',
      detail = 'resets_on=' || (usage->>'resets_on');
  end if;
  if target_family <> 'per_voi' and not (usage->>'free_available')::boolean then
    raise exception using errcode = 'P0001', message = 'weekly allowance exhausted',
      detail = 'resets_on=' || (usage->>'resets_on');
  end if;
  if (usage->>'open_count')::integer >= (usage->>'open_limit')::integer then
    raise exception using errcode = 'P0001', message = 'too many open rounds';
  end if;

  select count(*) into ordinal from public.game_sessions s
    where s.couple_id = actor.caller_couple and s.engine_version = 2;
  select case when count(*) % 2 = 0 then 'beatrice' else 'francesco' end into heavy
    from public.game_sessions s
    where s.couple_id = actor.caller_couple and s.engine_version = 2 and s.subject_heavy_role is not null;

  items := private.game_v2_select_items(actor.caller_couple, target_family, at_time, ordinal);
  if jsonb_array_length(items) < 5 then
    raise exception using errcode = 'P0001', message = 'not enough content';
  end if;
  items := private.game_v2_assign_subjects(actor.caller_couple, items, heavy);
  select array_agg(distinct x->>'source_type' order by x->>'source_type') into sources from jsonb_array_elements(items) x;
  source_kind := case when sources = array['curated'] then 'curated'
    when sources = array['couple_custom'] then 'couple_custom' else 'mixed' end;

  -- started_at follows the server clock: it is what the weekly usage counts.
  insert into public.game_sessions(couple_id, game_family, content_source, started_by_role, create_request_id,
    engine_version, subject_heavy_role, started_at)
  values (actor.caller_couple, target_family, source_kind, actor.caller_role, start_game_round.request_id, 2,
    case when exists (select 1 from jsonb_array_elements(items) x where x->>'mechanic' = 'prediction') then heavy end,
    at_time)
  returning id into sid;

  for e in select value from jsonb_array_elements(items) loop
    pos := pos + 1;
    subject := e->>'subject_role';
    insert into public.game_session_items(session_id, position, source_question_id, source_version,
      question_text, answer_kind, options, mechanic, subject_role, predict_text, family, source_type,
      source_ref, recipe_id, recipe_version, topic, perspective, depth, fingerprint, context)
    values (sid, pos, (e->>'source_question_id')::uuid, (e->>'source_version')::integer,
      private.game_v2_render(e->>'question_text', subject, actor.caller_couple), e->>'answer_kind',
      private.game_v2_render_options(e->'options', subject, actor.caller_couple), e->>'mechanic', subject,
      case when subject is not null then private.game_v2_render(e->>'predict_text', subject, actor.caller_couple) end,
      e->>'family', e->>'source_type', e->>'source_ref', e->>'recipe_id', (e->>'recipe_version')::integer,
      e->>'topic', coalesce('subject:' || subject, 'mutual'), (e->>'depth')::smallint, e->>'candidate_key',
      coalesce(e->'context', '{}'::jsonb));
  end loop;
  insert into public.game_session_sides(session_id, actor_role) values (sid, 'francesco'), (sid, 'beatrice');
  return private.m11a_session_state(sid, actor.caller_couple, actor.caller_role) || jsonb_build_object('resumed', false);
end;
$function$;

-- Questo o quello: the season rule.
CREATE OR REPLACE FUNCTION public.start_swipe_round(request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  actor record;
  sid uuid;
  existing_family text;
  at_time timestamptz := private.game_v2_clock();
  usage jsonb;
  ordinal integer;
  cards jsonb;
  card jsonb;
  pos integer := 0;
begin
  select * into actor from private.m11a_actor_locked();

  if request_id is null then
    raise exception using errcode = '22023', message = 'request id required';
  end if;

  -- Idempotent replay wins even if the weekly allowance is now spent.
  select s.id, s.game_family into sid, existing_family
  from public.game_sessions s
  where s.couple_id = actor.caller_couple
    and s.started_by_role = actor.caller_role
    and s.create_request_id = start_swipe_round.request_id;

  if sid is not null then
    if existing_family is distinct from 'swipe' then
      raise exception using errcode = '22023', message = 'request already used';
    end if;
    return private.m11a_session_state(sid, actor.caller_couple, actor.caller_role)
      || jsonb_build_object('resumed', true);
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended('game_v2_round:' || actor.caller_couple::text || ':swipe', 0)
  );

  -- One canonical open Swipe round for the couple.
  select s.id into sid
  from public.game_sessions s
  where s.couple_id = actor.caller_couple
    and s.engine_version = 2
    and s.game_family = 'swipe'
    and s.completed_at is null;

  if sid is not null then
    return private.m11a_session_state(sid, actor.caller_couple, actor.caller_role)
      || jsonb_build_object('resumed', true);
  end if;

  -- Swipe spends one of the same two weekly free-choice moments as the
  -- existing six modes. Resuming an older open Swipe spends nothing.
  perform pg_advisory_xact_lock(
    hashtextextended('game_v2_budget:' || actor.caller_couple::text, 0)
  );
  usage := private.game_v2_week_usage(actor.caller_couple, at_time);

  if not (usage->>'free_available')::boolean then
    raise exception using errcode = 'P0001', message = 'weekly allowance exhausted',
      detail = 'resets_on=' || (usage->>'resets_on');
  end if;

  if (usage->>'open_count')::integer >= (usage->>'open_limit')::integer then
    raise exception using errcode = 'P0001', message = 'too many open rounds';
  end if;

  select count(*)::integer into ordinal
  from public.game_sessions s
  where s.couple_id = actor.caller_couple and s.engine_version = 2;

  -- Prefer cards this couple has never seen, then the least-recently played.
  -- md5 gives a deterministic shuffle inside each recency bucket.
  select coalesce(jsonb_agg(to_jsonb(picked) - 'last_played' - 'sort_key' order by picked.pick_order), '[]'::jsonb)
  into cards
  from (
    select ranked.*, row_number() over (
      order by ranked.last_played asc nulls first, ranked.sort_key
    ) as pick_order
    from (
      select c.id, c.version, c.question_text, c.options, c.topic,
        (
          select max(s.started_at)
          from public.game_session_items i
          join public.game_sessions s on s.id = i.session_id
          where s.couple_id = actor.caller_couple
            and i.fingerprint = ('swipe:' || c.id || ':v' || c.version::text)
        ) as last_played,
        md5(
          c.id || ':' || actor.caller_couple::text || ':' ||
          private.game_v2_week_start(at_time)::text || ':' || ordinal::text
        ) as sort_key
      from private.game_swipe_v1_catalog c
      where c.active
        and (not c.plus or (select private.couple_has_plus(actor.caller_couple)))
        and private.content_in_season(c.topic, at_time)
    ) ranked
    order by ranked.last_played asc nulls first, ranked.sort_key
    limit 8
  ) picked;

  if jsonb_array_length(cards) <> 8 then
    raise exception using errcode = 'P0001', message = 'not enough swipe content';
  end if;

  insert into public.game_sessions (
    couple_id, game_family, content_source, started_by_role, create_request_id,
    engine_version, started_at
  )
  values (
    actor.caller_couple, 'swipe', 'curated', actor.caller_role,
    start_swipe_round.request_id, 2, at_time
  )
  returning id into sid;

  for card in select value from jsonb_array_elements(cards) loop
    pos := pos + 1;
    insert into public.game_session_items (
      session_id, position, source_question_id, source_version,
      question_text, answer_kind, options, mechanic, subject_role, predict_text,
      family, source_type, source_ref, recipe_id, recipe_version, topic,
      perspective, depth, fingerprint, context
    )
    values (
      sid, pos, null, (card->>'version')::integer,
      card->>'question_text', 'choice', card->'options', 'reciprocal', null, null,
      null, 'curated', 'swipe:' || (card->>'id'), null, null, card->>'topic',
      'mutual', 1, 'swipe:' || (card->>'id') || ':v' || (card->>'version'),
      jsonb_build_object('swipe_v1', true)
    );
  end loop;

  insert into public.game_session_sides(session_id, actor_role)
  values (sid, 'francesco'), (sid, 'beatrice');

  return private.m11a_session_state(sid, actor.caller_couple, actor.caller_role)
    || jsonb_build_object('resumed', false);
end;
$function$;

-- Play Us: the season rule.
create or replace function public.play_us_answer(p_session uuid, p_accept boolean)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  cid uuid := private.current_couple_id();
  s public.play_us_sessions%rowtype;
  quick jsonb;
  know jsonb;
begin
  if uid is null or cid is null then raise exception using errcode = '42501', message = 'authentication required'; end if;
  perform private.play_us_tidy(cid);
  select * into s from public.play_us_sessions where id = p_session and couple_id = cid for update;
  if s.id is null then raise exception using errcode = '42501', message = 'not your game'; end if;
  if s.invited_by = uid then raise exception using errcode = '22023', message = 'own invite'; end if;
  if s.status <> 'invited' then raise exception using errcode = '22023', message = 'invite closed'; end if;
  if not coalesce(p_accept, false) then
    update public.play_us_sessions set status = 'declined', updated_at = pg_catalog.now() where id = s.id;
    return private.play_us_state(s.id);
  end if;
  select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('id', c.id, 'q', c.question_text, 'o', c.options)) into quick
    from (select c.* from public.game_v2_catalog c
           where c.active and c.mechanic = 'reciprocal' and c.answer_kind = 'choice'
             and (not c.plus or (select private.couple_has_plus(cid)))
             and private.content_in_season(c.topic, pg_catalog.now())
             and pg_catalog.strpos(c.options::text, '{') = 0
             and pg_catalog.jsonb_array_length(c.options) between 2 and 4
             and pg_catalog.char_length(c.question_text) <= 70 and pg_catalog.strpos(c.question_text, '{') = 0
             and not exists (select 1 from public.play_us_sessions o, pg_catalog.jsonb_array_elements(o.items) e
                              where o.couple_id = cid and o.created_at > pg_catalog.now() - interval '14 days' and e->>'id' = c.id)
           order by pg_catalog.random() limit 3) c;
  select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('id', c.id, 'q', c.question_text, 'o', c.options)) into know
    from (select c.* from public.game_v2_catalog c
           where c.active and c.mechanic = 'prediction' and c.answer_kind = 'choice'
             and (not c.plus or (select private.couple_has_plus(cid)))
             and private.content_in_season(c.topic, pg_catalog.now())
             and pg_catalog.strpos(c.options::text, '{') = 0
             and pg_catalog.jsonb_array_length(c.options) between 2 and 4
             and pg_catalog.char_length(c.question_text) <= 80 and pg_catalog.strpos(c.question_text, '{') = 0
             and not exists (select 1 from public.play_us_sessions o, pg_catalog.jsonb_array_elements(o.items) e
                              where o.couple_id = cid and o.created_at > pg_catalog.now() - interval '14 days' and e->>'id' = c.id)
           order by pg_catalog.random() limit 2) c;
  if coalesce(pg_catalog.jsonb_array_length(quick), 0) < 3 or coalesce(pg_catalog.jsonb_array_length(know), 0) < 2 then
    raise exception using errcode = '22023', message = 'not enough content';
  end if;
  update public.play_us_sessions
     set status = 'playing', step = 1, step_started_at = pg_catalog.now() + interval '4 seconds',
         items = quick || know, updated_at = pg_catalog.now()
   where id = s.id;
  return private.play_us_state(s.id);
end;
$$;
revoke all on function public.play_us_answer(uuid, boolean) from public, anon;
grant execute on function public.play_us_answer(uuid, boolean) to authenticated;

-- The question of the day: a pinned day first.
CREATE OR REPLACE FUNCTION private.materialize_daily_question(target_date date)
 RETURNS daily_questions
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  existing public.daily_questions%rowtype;
  chosen public.daily_question_templates%rowtype;
  slot smallint;
begin
  if target_date is null then
    raise exception using errcode = '22004', message = 'daily_question_date_required';
  end if;

  select * into existing from public.daily_questions as q where q.question_date = target_date;
  if found then
    return existing;
  end if;

  -- One global key: selection reads the history, so materializations are
  -- serialized with each other (they are rare: at most one per day).
  perform pg_advisory_xact_lock(hashtextextended('us:daily_question:materialize', 0));

  select * into existing from public.daily_questions as q where q.question_date = target_date;
  if found then
    return existing;
  end if;

  -- A question pinned to this day of the year (Natale, Capodanno) comes first.
  select t.* into chosen
    from private.daily_question_pins as p
    join public.daily_question_templates as t on t.id = p.template_id
   where p.day = to_char(target_date, 'MM-DD');
  if found then
    insert into public.daily_questions (question_date, question, template_id)
    values (target_date, chosen.question, chosen.id)
    on conflict (question_date) do nothing;
    select * into existing from public.daily_questions as q where q.question_date = target_date;
    return existing;
  end if;

  slot := extract(isodow from target_date)::smallint;

  select t.* into chosen
    from public.daily_question_templates as t
    left join lateral (
      select max(q.question_date) as last_used
        from public.daily_questions as q
       where q.template_id = t.id
          or lower(btrim(q.question)) = lower(btrim(t.question))
    ) as usage on true
   where t.active
     and t.weekday_slot = slot
   order by usage.last_used asc nulls first, t.sequence asc, t.id asc
   limit 1;

  if not found then
    raise exception using
      errcode = 'P0002',
      message = 'daily_question_template_bank_empty',
      detail = format('no active daily_question_templates row for ISO weekday %s (%s)', slot, target_date);
  end if;

  insert into public.daily_questions (question_date, question, template_id)
  values (target_date, chosen.question, chosen.id)
  on conflict (question_date) do nothing;

  select * into existing from public.daily_questions as q where q.question_date = target_date;
  if not found then
    raise exception using errcode = 'P0001', message = 'daily_question_materialization_failed';
  end if;
  return existing;
end;
$function$;
