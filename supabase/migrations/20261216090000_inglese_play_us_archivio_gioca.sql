-- 1.7.1 (founder, 15/12/2026): «molti testi che dovrebbero essere in inglese sono in
-- italiano, soprattutto le domande, i quiz e Play Us». The English is already in the
-- catalog (game_v2_catalog.question_text_en / options_en, daily_question_templates
-- .question_en); these functions did not hand it over.
--
-- 1. Play Us: the accepted game keeps, next to each Italian question, its English
--    (q_en, o_en) when the catalog has it with the same number of options. The two
--    phones may be in two languages: each shows its own (play-us.js). Only the
--    items change; the choice of questions, the order and the rest are as in
--    20261202153759_natale_stagioni.sql.
-- 2. The archive of the questions (US Plus): the question in the caller's
--    language, as get_or_create_daily_question does.
-- 3. Gioca: a quiz saved before a fix of its Italian (a new catalog version) kept
--    its English away; the English of the same prompt is served whatever the
--    version, when the options still match. As in
--    20261014230000_us_1_0_locale_content_en.sql otherwise.

-- 1. Play Us ---------------------------------------------------------------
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
  select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('id', c.id, 'q', c.question_text, 'o', c.options)
           || case when c.question_text_en is not null and pg_catalog.strpos(c.question_text_en, '{') = 0
                    and pg_catalog.jsonb_array_length(coalesce(c.options_en, '[]'::jsonb)) = pg_catalog.jsonb_array_length(c.options)
                   then pg_catalog.jsonb_build_object('q_en', c.question_text_en, 'o_en', c.options_en) else '{}'::jsonb end) into quick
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
  select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('id', c.id, 'q', c.question_text, 'o', c.options)
           || case when c.question_text_en is not null and pg_catalog.strpos(c.question_text_en, '{') = 0
                    and pg_catalog.jsonb_array_length(coalesce(c.options_en, '[]'::jsonb)) = pg_catalog.jsonb_array_length(c.options)
                   then pg_catalog.jsonb_build_object('q_en', c.question_text_en, 'o_en', c.options_en) else '{}'::jsonb end) into know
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

-- 2. The archive of the questions ---------------------------------------------
create or replace function public.get_question_archive_v1(p_before date default null, p_limit integer default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  cid uuid;
  first_day date;
  today date := private.daily_question_day(pg_catalog.now());
  lim integer := least(greatest(coalesce(p_limit, 30), 1), 60);
  has_plus boolean;
  english boolean := private.us_caller_locale() = 'en';
  items jsonb;
  n integer;
  last_day date;
begin
  if uid is null then raise exception using errcode = '42501', message = 'authentication required'; end if;
  select p.couple_id into cid from public.profiles p where p.id = uid;
  if cid is null then raise exception using errcode = '42501', message = 'not a couple member'; end if;
  select private.daily_question_day(c.created_at) into first_day from public.couples c where c.id = cid;
  has_plus := coalesce(private.couple_has_plus(cid), false);

  with days as (
    select dq.id, dq.question_date,
      coalesce(case when english then t.question_en end, dq.question) as question
    from public.daily_questions dq
    left join public.daily_question_templates t on t.id = dq.template_id
    where dq.question_date < least(coalesce(p_before, today), today)
      and dq.question_date >= first_day
    order by dq.question_date desc
    limit lim
  ), answered as (
    select d.*,
      (select a.answer from public.daily_answers a where a.question_id = d.id and a.couple_id = cid and a.user_id = uid) my_answer,
      (select a.answer from public.daily_answers a where a.question_id = d.id and a.couple_id = cid and a.user_id <> uid
       order by a.created_at limit 1) partner_answer
    from days d
  )
  select coalesce(jsonb_agg(
      jsonb_build_object('date', x.question_date, 'question_id', x.id, 'question', x.question,
        'mine', x.my_answer is not null, 'partner', x.partner_answer is not null,
        'can_answer', has_plus and x.my_answer is null)
      || case when has_plus then jsonb_build_object('my_answer', x.my_answer,
           -- the reveal: the partner's answer only after one's own
           'partner_answer', case when x.my_answer is not null then x.partner_answer end)
         else '{}'::jsonb end
      order by x.question_date desc), '[]'::jsonb),
    count(*)::integer, min(x.question_date)
    into items, n, last_day
  from answered x;

  return jsonb_build_object('plus', has_plus, 'items', items,
    'next_before', case when n = lim then last_day end);
end;
$$;
revoke all on function public.get_question_archive_v1(date, integer) from public, anon, authenticated, service_role;
grant execute on function public.get_question_archive_v1(date, integer) to authenticated;

-- 3. Gioca: the English of the same prompt, whatever its version -----------------
create or replace function private.game_v2_item_en(item public.game_session_items, target_couple uuid)
 returns jsonb
 language sql
 stable
 set search_path to ''
as $function$
  select case
    -- Swipe V1 card.
    when item.source_ref like 'swipe:%' then (
      select jsonb_build_object('question_text', c.question_text_en, 'options', c.options_en)
      from private.game_swipe_v1_catalog c
      where 'swipe:' || c.id = item.source_ref
        and c.question_text_en is not null
        and jsonb_array_length(c.options_en) = jsonb_array_length(item.options))
    -- Curated Game V2 prompt.
    when item.source_type = 'curated' then (
      select jsonb_build_object(
        'question_text', private.game_v2_render(c.question_text_en, item.subject_role, target_couple),
        'options', private.game_v2_render_options(c.options_en, item.subject_role, target_couple),
        'predict_text', case when item.subject_role is not null
          then private.game_v2_render(c.predict_text_en, item.subject_role, target_couple) end)
      from public.game_v2_catalog c
      where c.id = item.source_ref and c.id = item.recipe_id
        and c.question_text_en is not null
        and jsonb_array_length(c.options_en) = jsonb_array_length(item.options)
        and (item.predict_text is null or c.predict_text_en is not null))
    -- Longitudinal resurfacing of an earlier prompt.
    when item.context->>'kind' = 'longitudinal' then (
      select jsonb_build_object(
        'question_text', private.game_v2_fill(r.question_text_en, jsonb_build_object('previous_question', c.question_text_en)),
        'options', item.options,
        'context', jsonb_build_object('kind_label', private.game_v2_fill(r.kind_label_en, jsonb_build_object('when',
          private.game_v2_when_label_en(((item.context->>'previous_played_at')::timestamptz at time zone 'Europe/Rome')::date,
            ((item.context->>'captured_at')::timestamptz at time zone 'Europe/Rome')::date)))))
      from public.game_v2_recipes r
      join public.game_v2_catalog c on c.id = item.source_ref
      where r.id = item.recipe_id and r.version = item.recipe_version and r.adapter = 'longitudinal'
        and c.question_text = item.question_text
        and r.question_text_en is not null and r.kind_label_en is not null and c.question_text_en is not null
        and item.context ? 'previous_played_at' and item.context ? 'captured_at'
        and jsonb_array_length(item.options) = 0)
    -- Context recipe (calendar, Da vivere, Ricordi, Conservati).
    when item.recipe_id is not null and item.context ? 'kind' then (
      select jsonb_build_object(
        'question_text', private.game_v2_fill(r.question_text_en, src.v),
        'options', r.options_en,
        'context', jsonb_strip_nulls(jsonb_build_object('kind_label', private.game_v2_fill(r.kind_label_en, src.v),
          'when', src.v->>'when')))
      from public.game_v2_recipes r
      cross join lateral (select jsonb_build_object('title', item.context->>'title',
        'when', private.game_v2_label_en(item.context->>'when'),
        'date', private.game_v2_label_en(item.context->>'when')) v) src
      where r.id = item.recipe_id and r.version = item.recipe_version and r.adapter = item.context->>'kind'
        and r.question_text_en is not null and r.kind_label_en is not null
        and jsonb_array_length(r.options_en) = jsonb_array_length(item.options)
        and (item.context->>'when' is null or src.v->>'when' is not null))
  end;
$function$;
revoke all on function private.game_v2_item_en(public.game_session_items, uuid) from public, anon, authenticated, service_role;
