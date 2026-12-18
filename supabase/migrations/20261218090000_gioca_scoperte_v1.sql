-- Gioca: quante domande avete scoperto (founder, 18/12/2026: «ogni volta che rigioco le
-- domande sono sempre differenti, però dobbiamo specificarlo, se no una persona pensa che
-- sta giocando sempre allo stesso Scopritevi»; chosen: «quante ne avete viste»).
--
-- get_game_discovery_v1(): one read-only count per game of the caller's couple, never a
-- question or an answer text:
--   families.<family>: { seen, total } for the curated questions of each question game
--     (game_v2_catalog, active, in season, the US Plus ones only with US Plus);
--   swipe: { seen, total } for «Questo o quello» (private.game_swipe_v1_catalog).
-- seen counts only the questions of that set that a round of yours has drawn (finished or
-- not), so it is never above total. Same-couple only (private.m11a_actor: the caller's
-- profile decides the couple, never a parameter). SECURITY DEFINER with an empty
-- search_path; executable by authenticated only. No table or row changes.

create or replace function public.get_game_discovery_v1()
 returns jsonb
 language plpgsql
 stable
 security definer
 set search_path to ''
as $function$
declare
  actor record;
  at_time timestamptz := private.game_v2_clock();
  has_plus boolean;
  per_family jsonb;
  swipe jsonb;
begin
  select * into actor from private.m11a_actor();
  has_plus := coalesce(private.couple_has_plus(actor.caller_couple, at_time), false);

  with offered as (
    select c.id, c.family
    from public.game_v2_catalog c
    where c.active and (not coalesce(c.plus, false) or has_plus)
      and private.content_in_season(c.topic, at_time)
  ), drawn as (
    select distinct i.source_ref
    from public.game_sessions s
    join public.game_session_items i on i.session_id = s.id
    where s.couple_id = actor.caller_couple and i.source_ref is not null
  )
  select coalesce(jsonb_object_agg(f.family, jsonb_build_object('seen', f.seen, 'total', f.total)), '{}'::jsonb)
  into per_family
  from (
    select o.family, count(*)::int as total, count(d.source_ref)::int as seen
    from offered o left join drawn d on d.source_ref = o.id
    group by o.family
  ) f;

  select jsonb_build_object('seen', count(d.source_ref)::int, 'total', count(*)::int)
  into swipe
  from private.game_swipe_v1_catalog c
  left join (
    select distinct i.source_ref
    from public.game_sessions s
    join public.game_session_items i on i.session_id = s.id
    where s.couple_id = actor.caller_couple and i.source_ref like 'swipe:%'
  ) d on d.source_ref = 'swipe:' || c.id
  where c.active and (not coalesce(c.plus, false) or has_plus);

  return jsonb_build_object('families', per_family, 'swipe', swipe);
end;
$function$;

revoke all on function public.get_game_discovery_v1() from public, anon, authenticated, service_role;
grant execute on function public.get_game_discovery_v1() to authenticated;
