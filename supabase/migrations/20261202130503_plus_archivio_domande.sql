-- US Plus, l'archivio delle domande (founder, 02/12/2026; piano
-- docs/product/2026-12-02-us-plus.md §8, ramo 3; DECISIONS.md).
--
-- * get_question_archive_v1(before, limit): the past days of la domanda di
--   oggi, from the day the couple arrived on US to yesterday (today stays in
--   Oggi), newest first, at most 60 a page. For free: the question and who
--   answered. With Plus: the answers too, and can_answer for the missed ones.
--   Never the partner's answer before one's own (the reveal of Oggi).
-- * Answering (or changing an answer to) a question older than yesterday from
--   the app needs Plus. Today and yesterday stay open to everyone, so an
--   answer finished after midnight still goes. Rows written by the server
--   (no signed-in person) are not checked.
-- * A recovered answer gives no level points: Plus gives more, not more level
--   (as with the extra games of Play Us).
-- Staging first, with the founder's go-ahead. Re-applying changes nothing.

create or replace function private.plus_daily_answer_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  qday date;
begin
  -- Only one's own row in one's own couple: anything else is refused by the
  -- row policies (42501), which run after this trigger.
  if auth.uid() is null or new.user_id is distinct from auth.uid()
     or new.couple_id is distinct from private.current_couple_id() then
    return new;
  end if;
  if tg_op = 'UPDATE' and new.answer is not distinct from old.answer then
    return new;
  end if;
  select dq.question_date into qday from public.daily_questions dq where dq.id = new.question_id;
  if qday is not null and qday < private.daily_question_day(pg_catalog.now()) - 1
     and not coalesce(private.couple_has_plus(new.couple_id), false) then
    raise exception using errcode = 'P0001', message = 'plus required',
      detail = 'feature=archivio;question_date=' || qday::text;
  end if;
  return new;
end;
$$;
revoke all on function private.plus_daily_answer_guard() from public, anon, authenticated, service_role;

drop trigger if exists daily_answers_plus_archive on public.daily_answers;
create trigger daily_answers_plus_archive
  before insert or update of answer on public.daily_answers
  for each row execute function private.plus_daily_answer_guard();

-- The daily points (bilanciamento_v1), skipping a question older than
-- yesterday answered from the app.
CREATE OR REPLACE FUNCTION private.progression_daily_trigger()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  answered integer;
begin
  if auth.uid() is not null and exists (
    select 1 from public.daily_questions dq
    where dq.id = new.question_id and dq.question_date < private.daily_question_day(pg_catalog.now()) - 1
  ) then
    return new;
  end if;
  select count(distinct a.user_id)::integer into answered
    from public.daily_answers a
   where a.couple_id = new.couple_id and a.question_id = new.question_id;
  if answered >= 2 then
    perform private.progression_award(
      new.couple_id, new.user_id, 'daily', new.question_id::text, 15,
      coalesce(new.updated_at, new.created_at, now()), true, true
    );
  end if;
  return new;
end;
$function$;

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
    select dq.id, dq.question_date, dq.question
    from public.daily_questions dq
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
