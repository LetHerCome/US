-- US Plus, i limiti sul server (founder, 02/12/2026; piano
-- docs/product/2026-12-02-us-plus.md §8, ramo 1; docs/DECISIONS.md).
--
-- 1. Two switches instead of one, because Android and iPhone will not go on
--    sale the same day:
--    * plus_on_sale_android / plus_on_sale_ios: where the purchase screen
--      shows. Where it is off, the app keeps saying «In arrivo».
--    * plus_quotas_on: the new quotas (and the colours, as decided on
--      29/10/2026) block only when it is on AND Plus is on sale on both, so a
--      person on iPhone never meets a wall they cannot get past.
--    The old single switch plus_on_sale goes away; private.plus_on_sale()
--    keeps its name for the colour functions and now follows the quotas.
--    Turned on by the founder in the SQL Editor, one at a time, e.g.:
--      update public.app_flags set enabled = true, updated_at = now() where key = 'plus_on_sale_android';
-- 2. Gioca: 3 new rounds a day without Plus; with Plus «senza limite», with
--    an invisible cap of 30. The installed app (1.6) draws one token per unit
--    of limit / free_limit, so those keys keep the free three; the server
--    decides on free_available / per_voi_available, and the new keys plus and
--    day_used are for the next app. Error messages unchanged.
-- 3. Play Us: 1 game a day without Plus, 3 with Plus. The unique index that
--    allowed one spent game a day becomes a plain one: only one game can be
--    open at a time (play_us_sessions_one_open), and play_us_invite counts the
--    spent ones against private.play_us_daily_limit, as before.
-- 4. get_plus_v2(): one read with Plus active, who pays, where it is on sale
--    and every quota (used, limit, when it resets). Only the payer reads the
--    details of the subscription.
-- Staging first, with the founder's go-ahead. Re-applying changes nothing.

-- 1. Switches ------------------------------------------------------------------
insert into public.app_flags (key, enabled) values
  ('plus_on_sale_android', false),
  ('plus_on_sale_ios', false),
  ('plus_quotas_on', false)
on conflict (key) do nothing;
delete from public.app_flags where key = 'plus_on_sale';

create or replace function private.plus_sale()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'android', coalesce((select f.enabled from public.app_flags f where f.key = 'plus_on_sale_android'), false),
    'ios', coalesce((select f.enabled from public.app_flags f where f.key = 'plus_on_sale_ios'), false));
$$;
revoke all on function private.plus_sale() from public, anon, authenticated, service_role;

create or replace function private.plus_quotas_on()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select f.enabled from public.app_flags f where f.key = 'plus_quotas_on'), false)
    and (private.plus_sale()->>'android')::boolean
    and (private.plus_sale()->>'ios')::boolean;
$$;
revoke all on function private.plus_quotas_on() from public, anon, authenticated, service_role;

-- The colour functions (colors_free_in_beta, personaggi_forma_e_colori) read
-- this name: colours stay free until the quotas start.
create or replace function private.plus_on_sale()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.plus_quotas_on();
$$;
revoke all on function private.plus_on_sale() from public, anon, authenticated, service_role;

-- 2. Gioca -----------------------------------------------------------------------
create or replace function private.game_v2_week_usage(current_couple uuid, at_time timestamptz)
returns jsonb
language sql
stable
set search_path = ''
as $$
  with lim as (
    select l, (l->>'day')::integer base,
      coalesce(private.couple_has_plus(current_couple, at_time), false) plus
    from (select private.game_v2_week_limits() l) x
  ), d as (
    -- The same Europe/Rome day as la domanda di oggi.
    select private.daily_question_day(at_time) today
  ), day_rounds as (
    select count(*)::integer used
    from public.game_sessions s, d
    where s.couple_id = current_couple and s.engine_version = 2
      and s.started_at >= (d.today::timestamp at time zone 'Europe/Rome')
      and s.started_at < ((d.today + 1)::timestamp at time zone 'Europe/Rome')
  ), wk as (
    select s.id, s.game_family, s.started_at, s.completed_at
    from public.game_sessions s, private.game_v2_week_bounds(at_time) b
    where s.couple_id = current_couple and s.engine_version = 2
      and s.started_at >= b.starts_at and s.started_at < b.ends_at
  ), open_rounds as (
    select count(*)::integer open_count from public.game_sessions s
    where s.couple_id = current_couple and s.engine_version = 2 and s.completed_at is null
  ), u as (
    -- used / limit as the installed app knows them (the free three); the
    -- real count and the cap (30 with Plus) decide availability.
    select least(r.used, lim.base) used, lim.base lim, r.used day_used,
      r.used < (case when lim.plus then 30 else lim.base end) available
    from day_rounds r, lim
  )
  select jsonb_build_object(
    'period', 'day',
    'day', d.today,
    'week_start', private.game_v2_week_start(at_time),
    'resets_on', d.today + 1,
    'used', u.used,
    'limit', u.lim,
    -- Per voi and the other modes share the rounds of the day.
    'per_voi_used', u.used,
    'per_voi_limit', u.lim,
    'free_used', u.used,
    'free_limit', u.lim,
    'per_voi_available', u.available,
    'free_available', u.available,
    'plus', lim.plus,
    'day_used', u.day_used,
    'open_count', o.open_count,
    'open_limit', (lim.l->>'open')::integer,
    -- Latest round of each mode started this week: lets the hub show a
    -- played mode as played instead of inviting an immediate repeat.
    'families', coalesce((
      select jsonb_object_agg(x.game_family, jsonb_build_object('session_id', x.id,
        'completed', x.completed_at is not null))
      from (select distinct on (game_family) id, game_family, completed_at from wk
            order by game_family, started_at desc, id desc) x), '{}'::jsonb)
  ) from d, u, lim, open_rounds o;
$$;
revoke all on function private.game_v2_week_usage(uuid, timestamptz) from public, anon, authenticated, service_role;

-- 3. Play Us -----------------------------------------------------------------------
drop index if exists public.play_us_sessions_one_spent_day;
create index if not exists play_us_sessions_spent_day on public.play_us_sessions (couple_id, day) where spent;

create or replace function private.play_us_daily_limit(p_couple uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select case when coalesce(private.couple_has_plus(p_couple), false) then 3 else 1 end;
$$;
revoke all on function private.play_us_daily_limit(uuid) from public, anon, authenticated, service_role;

-- 4. get_plus_v2 ------------------------------------------------------------------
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
        'limit', case when has_plus then null else private.us_bacheca_limit(cid) end))
  ) || details;
end;
$$;
revoke all on function public.get_plus_v2() from public, anon, authenticated, service_role;
grant execute on function public.get_plus_v2() to authenticated;
