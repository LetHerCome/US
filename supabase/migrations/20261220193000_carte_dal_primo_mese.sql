-- Le vostre carte dal primo mese su US (grill del recap, 20/12/2026, D5).
--
-- L'album di un anno aveva le caselle «prima di voi» per i mesi prima che la coppia
-- arrivasse su US, e in alto «2 mesi insieme» anche per chi sta insieme dal 2015.
-- Ora get_carte_v1 dà solo i mesi dal primo mese su US e porta started_on (da quando
-- state insieme, come Oggi) e joined_on (da quando siete su US), per l'intestazione
-- «Insieme da N anni · su US da N mesi». Il pacchetto d'oro resta chiuso fino al recap
-- (20261220190000_pacchetto_anno_chiuso).

create or replace function public.get_carte_v1(p_year int default null) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $fn$
declare
  me uuid := auth.uid();
  cid uuid := private.current_couple_id();
  today date := (pg_catalog.now() at time zone 'Europe/Rome')::date;
  first_month date;
  joined date;
  started date;
  my_role text;
  yr int;
  months jsonb;
  gold jsonb;
  gold_on boolean := exists (select 1 from private.feature_launches f where f.feature = 'recap_anno');
begin
  if me is null or cid is null then return null; end if;
  perform private.us_mese_ensure(cid, today);
  select (x.created_at at time zone 'Europe/Rome')::date, x.started_on into joined, started from public.couples x where x.id = cid;
  first_month := pg_catalog.date_trunc('month', joined)::date;
  select p.role into my_role from public.profiles p where p.id = me;
  yr := coalesce(p_year, extract(year from today)::int);
  if yr < extract(year from first_month)::int or yr > extract(year from today)::int then yr := extract(year from today)::int; end if;
  select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
           'month', g.m,
           'state', case
             when today < (pg_catalog.make_date(yr, g.m, 1) + interval '1 month')::date then 'future'
             when x.id is null or pg_catalog.jsonb_array_length(x.cards) = 0 then 'empty'
             when exists (select 1 from public.us_mese_aperti o where o.pack_id = x.id and o.user_id = me) then 'opened'
             else 'closed' end,
           'pack', x.id,
           'count', coalesce(pg_catalog.jsonb_array_length(x.cards), 0),
           'partner_opened', exists (select 1 from public.us_mese_aperti o join public.profiles p on p.id = o.user_id and p.couple_id = cid where o.pack_id = x.id and o.user_id <> me),
           'cover', case when x.id is not null and pg_catalog.jsonb_array_length(x.cards) > 0 and exists (select 1 from public.us_mese_aperti o where o.pack_id = x.id and o.user_id = me)
                     then private.us_mese_card(cid, x.cards -> (pg_catalog.jsonb_array_length(x.cards) - 1), my_role) end
         ) order by g.m)
    into months
    from pg_catalog.generate_series(1, 12) g(m)
    left join public.us_mese_pacchi x on x.couple_id = cid and x.kind = 'mese' and x.period_start = pg_catalog.make_date(yr, g.m, 1)
   -- D5: the album starts with the first month on US, no «prima di voi».
   where pg_catalog.make_date(yr, g.m, 1) >= first_month;
  select pg_catalog.jsonb_build_object(
           'state', case when x.id is null or not gold_on then 'future' when pg_catalog.jsonb_array_length(x.cards) = 0 then 'empty'
                         when exists (select 1 from public.us_mese_aperti o where o.pack_id = x.id and o.user_id = me) then 'opened' else 'closed' end,
           'pack', case when gold_on then x.id end, 'count', case when gold_on then coalesce(pg_catalog.jsonb_array_length(x.cards), 0) else 0 end,
           'partner_opened', gold_on and exists (select 1 from public.us_mese_aperti o join public.profiles p on p.id = o.user_id and p.couple_id = cid where o.pack_id = x.id and o.user_id <> me))
    into gold
    from (select 1) z left join public.us_mese_pacchi x on x.couple_id = cid and x.kind = 'anno' and x.period_start = pg_catalog.make_date(yr, 1, 1);
  return pg_catalog.jsonb_build_object(
    'year', yr, 'today', today, 'first_month', first_month,
    -- For «Insieme da N anni · su US da N mesi»: together since (as Oggi), on US since.
    'started_on', started, 'joined_on', joined,
    'years', (select pg_catalog.jsonb_agg(g.y order by g.y) from pg_catalog.generate_series(extract(year from first_month)::int, extract(year from today)::int) g(y)),
    'partner', exists (select 1 from public.profiles p where p.couple_id = cid and p.id <> me),
    'months', months, 'gold', gold,
    -- The packs I have not opened yet, the latest first (Gioca and the end of an opening point here).
    'waiting', coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('pack', x.id, 'kind', x.kind, 'period_start', x.period_start) order by x.period_start desc, x.kind)
                  from public.us_mese_pacchi x
                 where x.couple_id = cid and pg_catalog.jsonb_array_length(x.cards) > 0 and (x.kind <> 'anno' or gold_on)
                   and not exists (select 1 from public.us_mese_aperti o where o.pack_id = x.id and o.user_id = me)), '[]'::jsonb));
end;
$fn$;
revoke all on function public.get_carte_v1(int) from public, anon;
grant execute on function public.get_carte_v1(int) to authenticated;
