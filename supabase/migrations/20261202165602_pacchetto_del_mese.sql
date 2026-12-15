-- Il pacchetto del mese (founder, 02/12/2026; tavola «Buon anno nuovo»
-- approvata, https://claude.ai/artifact/CWwWQ4VDUiJ6JPHXwjAuvf, decisione 4).
-- The mechanism only; each pack brings its words and its row in
-- private.content_packs (the first: 20261202165606_contenuti_buon_anno_nuovo).
--
-- 1. private.content_packs: a US Plus pack of the catalog (its theme opens the
--    topics, «annonuovo_…»), its name and the month it is in the spotlight
--    (Europe/Rome dates, both ends included). private.featured_pack(at) is
--    the pack in the spotlight at that instant (the latest that started).
-- 2. La scheda del pacchetto in Gioca: start_game_round accepts 'pacchetto'
--    while a pack is in the spotlight and the couple has US Plus. The round
--    mixes the families like Per voi and takes only that pack's prompts; it
--    spends a round of the day like any game. An open round is resumed
--    whatever the date.
-- 3. public.get_plus_preview_v1 also says which pack is in the spotlight
--    (name, last day, how many questions): Gioca puts it first in the giostra
--    for a couple with Plus and first, «nuovo», in the vetrina for the others.
-- After the month the pack stays: its prompts are mixed in the games of the
-- couples with Plus like every other plus row.
--
-- Preflight: the three functions must be the bodies of 20261202153759_natale_stagioni,
-- or the bodies this migration writes (a re-apply). Anything else aborts before any change.

do $pacchetto_preflight$
declare r record; body text;
begin
  for r in select * from (values
    ('private.game_v2_candidates(uuid,text,timestamp with time zone)', '8943761ab479c48662d8968dd8b92083', 'd127cd11e3fc72bbba106b51e9268606'),
    ('private.game_v2_select_items(uuid,text,timestamp with time zone,integer)', 'd373b453cdf5718c66565eed6ffeb53f', '3b2163c03acaa05dabd1ba1394d73d05'),
    ('public.start_game_round(text,uuid)', '83057afd818734f031cf6324fc1c68bc', 'f75ffb7c49656350c624a031a996ecee'),
    ('public.get_plus_preview_v1()', '0e29279884e009180ff51c2dcab93a2f', '5887dfbe5a7fbd4c5a8964e62cdac170')
  ) v(sig, audited, target) loop
    select pg_catalog.md5(pg_catalog.replace(p.prosrc, E'\r', '')) into body
    from pg_catalog.pg_proc p where p.oid = pg_catalog.to_regprocedure(r.sig);
    if body is null or body not in (r.audited, r.target) then
      raise exception using errcode = 'P0001', message = 'pacchetto: ' || r.sig || ' is not the audited version',
        detail = coalesce(body, 'missing');
    end if;
  end loop;
end;
$pacchetto_preflight$;

-- ---------------------------------------------------------------- 1. the packs
create table if not exists private.content_packs (
  key text primary key check (key ~ '^[a-z]+$'),
  title text not null check (pg_catalog.length(title) between 2 and 40),
  title_en text not null check (pg_catalog.length(title_en) between 2 and 40),
  featured_from date not null,
  featured_until date not null,
  check (featured_until >= featured_from)
);
alter table private.content_packs enable row level security;
revoke all on table private.content_packs from public, anon, authenticated;
comment on table private.content_packs is 'Il pacchetto del mese (02/12/2026): a US Plus pack of the catalog (its theme opens the topics) and the month it is in the spotlight in Gioca, Europe/Rome dates, both ends included.';

create or replace function private.featured_pack(p_at timestamptz)
returns text
language sql
stable
set search_path = ''
as $$
  select p.key
    from private.content_packs p
   where (p_at at time zone 'Europe/Rome')::date between p.featured_from and p.featured_until
   order by p.featured_from desc, p.key
   limit 1;
$$;
revoke all on function private.featured_pack(timestamptz) from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------- 2. la scheda del pacchetto
alter table public.game_sessions drop constraint if exists game_sessions_v2_family_check;
alter table public.game_sessions add constraint game_sessions_v2_family_check check (
  engine_version = 1 or game_family = any (array['per_voi', 'swipe', 'natale', 'pacchetto']::text[]) or game_family = any (private.game_v2_families()));

-- Gioca: 'pacchetto' takes only the prompts of the pack in the spotlight.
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
         or (target_family = 'natale' and c.topic like 'natale\_%')
         or (target_family = 'pacchetto' and pg_catalog.split_part(c.topic, '_', 1) = private.featured_pack(at_time)))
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
  -- La scheda «Natale» and the pack of the month mix the families like Per voi.
  per_voi boolean := target_family in ('per_voi', 'natale', 'pacchetto');
  fam_cap integer := case when target_family in ('per_voi', 'natale', 'pacchetto') then 2 else 5 end;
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
  if target_family is null or not (target_family in ('per_voi', 'natale', 'pacchetto') or target_family = any (private.game_v2_families())) then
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
  -- The pack of the month starts a new round only while it is in the window,
  -- and only for a couple with US Plus (its questions are all plus).
  if target_family = 'pacchetto' then
    if private.featured_pack(at_time) is null then
      raise exception using errcode = 'P0001', message = 'no pack';
    end if;
    if not coalesce(private.couple_has_plus(actor.caller_couple, at_time), false) then
      raise exception using errcode = 'P0001', message = 'plus required';
    end if;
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

-- ---------------------------------------------------------------- 3. the pack in the vetrina
CREATE OR REPLACE FUNCTION public.get_plus_preview_v1()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := auth.uid();
  cid uuid := private.current_couple_id();
  en boolean;
  pk private.content_packs;
begin
  if uid is null then raise exception using errcode = '42501', message = 'authentication required'; end if;
  en := coalesce((select p.locale from public.profiles p where p.id = uid), 'it') like 'en%';
  select * into pk from private.content_packs p where p.key = private.featured_pack(pg_catalog.now());
  return pg_catalog.jsonb_build_object(
    'has_plus', cid is not null and private.couple_has_plus(cid, pg_catalog.now()),
    'items', coalesce((
      select pg_catalog.jsonb_agg(x.item order by x.family, x.topic, x.q)
        from (
          select c.family, c.topic, c.question_text as q,
                 pg_catalog.jsonb_build_object('family', c.family, 'theme', pg_catalog.split_part(c.topic, '_', 1),
                   'q', case when en then coalesce(c.question_text_en, c.question_text) else c.question_text end) as item
            from public.game_v2_catalog c
           where c.active and c.plus
          union all
          select 'swipe', s.topic, s.question_text,
                 pg_catalog.jsonb_build_object('family', 'swipe', 'theme', pg_catalog.split_part(s.topic, '_', 1),
                   'q', case when en then coalesce(s.question_text_en, s.question_text) else s.question_text end)
            from private.game_swipe_v1_catalog s
           where s.active and s.plus
        ) x), '[]'::jsonb),
    'pack', case when pk.key is null then null else pg_catalog.jsonb_build_object(
      'key', pk.key,
      'title', case when en then pk.title_en else pk.title end,
      'until', pk.featured_until,
      'count', (select pg_catalog.count(*) from public.game_v2_catalog c where c.active and c.plus and pg_catalog.split_part(c.topic, '_', 1) = pk.key)
             + (select pg_catalog.count(*) from private.game_swipe_v1_catalog s where s.active and s.plus and pg_catalog.split_part(s.topic, '_', 1) = pk.key))
    end);
end;
$function$;
revoke all on function public.get_plus_preview_v1() from public, anon;
grant execute on function public.get_plus_preview_v1() to authenticated;
