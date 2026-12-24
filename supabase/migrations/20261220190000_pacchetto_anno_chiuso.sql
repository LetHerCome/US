-- Il pacchetto d'oro 2026 resta chiuso (grill del recap, 20/12/2026, D11 e D4).
--
-- Dal 31/12 private.us_mese_ensure creava il pacchetto «anno» e l'app di oggi lo
-- aprirebbe con le sole 10 carte, bruciando la sorpresa del recap stile Wrapped che
-- esce a gennaio. Ora il pacchetto «anno» non si crea e non si offre finché in
-- private.feature_launches non c'è 'recap_anno': lo mette la versione col recap,
-- e le carte si scelgono allora sull'anno intero (1/01–1/01).
-- D4: una coppia su US da meno di 30 giorni al 31/12 non ha il pacchetto di
-- quell'anno, il suo primo recap è gennaio.
-- Ridefinisce solo private.us_mese_ensure e public.get_carte_v1 (dalla migrazione
-- 20261127202326_il_vostro_mese); i pacchetti dei mesi non cambiano.

create or replace function private.us_mese_ensure(p_couple uuid, p_today date) returns void
language plpgsql volatile security definer set search_path = ''
as $fn$
declare
  first_month date;
  last_month date;
  m date;
  y int;
  joined date;
  -- Off until the version with the recap (D11): the app of today would open it with the cards alone.
  gold_on boolean := exists (select 1 from private.feature_launches f where f.feature = 'recap_anno');
begin
  if p_couple is null or p_today is null then return; end if;
  select (x.created_at at time zone 'Europe/Rome')::date into joined from public.couples x where x.id = p_couple;
  if joined is null then return; end if;
  first_month := pg_catalog.date_trunc('month', joined)::date;
  last_month := (pg_catalog.date_trunc('month', p_today) - interval '1 month')::date;
  first_month := greatest(first_month, (pg_catalog.date_trunc('month', p_today) - interval '24 months')::date);
  -- Nothing missing: no lock, no work.
  if not exists (
      select 1 from pg_catalog.generate_series(first_month, last_month, interval '1 month') g(d)
       where not exists (select 1 from public.us_mese_pacchi x where x.couple_id = p_couple and x.kind = 'mese' and x.period_start = g.d::date))
     and not exists (
      select 1 from pg_catalog.generate_series(extract(year from first_month)::int, extract(year from p_today)::int) g(yy)
       where gold_on and p_today >= pg_catalog.make_date(g.yy, 12, 31) and joined <= pg_catalog.make_date(g.yy, 12, 31) - 30
         and not exists (select 1 from public.us_mese_pacchi x where x.couple_id = p_couple and x.kind = 'anno' and x.period_start = pg_catalog.make_date(g.yy, 1, 1))) then
    return;
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('us_mese:' || p_couple::text));
  for m in select g.d::date from pg_catalog.generate_series(first_month, last_month, interval '1 month') g(d) loop
    if not exists (select 1 from public.us_mese_pacchi x where x.couple_id = p_couple and x.kind = 'mese' and x.period_start = m) then
      insert into public.us_mese_pacchi (couple_id, kind, period_start, cards)
      values (p_couple, 'mese', m, private.us_mese_build(p_couple, m, (m + interval '1 month')::date))
      on conflict (couple_id, kind, period_start) do nothing;
    end if;
  end loop;
  for y in select g.yy from pg_catalog.generate_series(extract(year from first_month)::int, extract(year from p_today)::int) g(yy) loop
    -- Less than 30 days on US by 31 December (D4): no pack that year, the first recap is January.
    if gold_on and p_today >= pg_catalog.make_date(y, 12, 31) and joined <= pg_catalog.make_date(y, 12, 31) - 30
       and not exists (select 1 from public.us_mese_pacchi x where x.couple_id = p_couple and x.kind = 'anno' and x.period_start = pg_catalog.make_date(y, 1, 1)) then
      insert into public.us_mese_pacchi (couple_id, kind, period_start, cards)
      values (p_couple, 'anno', pg_catalog.make_date(y, 1, 1), private.us_mese_build(p_couple, pg_catalog.make_date(y, 1, 1), pg_catalog.make_date(y + 1, 1, 1)))
      on conflict (couple_id, kind, period_start) do nothing;
    end if;
  end loop;
end;
$fn$;
revoke all on function private.us_mese_ensure(uuid, date) from public, anon, authenticated;

create or replace function public.get_carte_v1(p_year int default null) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $fn$
declare
  me uuid := auth.uid();
  cid uuid := private.current_couple_id();
  today date := (pg_catalog.now() at time zone 'Europe/Rome')::date;
  first_month date;
  my_role text;
  yr int;
  months jsonb;
  gold jsonb;
  gold_on boolean := exists (select 1 from private.feature_launches f where f.feature = 'recap_anno');
begin
  if me is null or cid is null then return null; end if;
  perform private.us_mese_ensure(cid, today);
  select pg_catalog.date_trunc('month', (x.created_at at time zone 'Europe/Rome'))::date into first_month from public.couples x where x.id = cid;
  select p.role into my_role from public.profiles p where p.id = me;
  yr := coalesce(p_year, extract(year from today)::int);
  if yr < extract(year from first_month)::int or yr > extract(year from today)::int then yr := extract(year from today)::int; end if;
  select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
           'month', g.m,
           'state', case
             when pg_catalog.make_date(yr, g.m, 1) < first_month then 'before'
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
    left join public.us_mese_pacchi x on x.couple_id = cid and x.kind = 'mese' and x.period_start = pg_catalog.make_date(yr, g.m, 1);
  select pg_catalog.jsonb_build_object(
           'state', case when x.id is null or not gold_on then 'future' when pg_catalog.jsonb_array_length(x.cards) = 0 then 'empty'
                         when exists (select 1 from public.us_mese_aperti o where o.pack_id = x.id and o.user_id = me) then 'opened' else 'closed' end,
           'pack', case when gold_on then x.id end, 'count', case when gold_on then coalesce(pg_catalog.jsonb_array_length(x.cards), 0) else 0 end,
           'partner_opened', gold_on and exists (select 1 from public.us_mese_aperti o join public.profiles p on p.id = o.user_id and p.couple_id = cid where o.pack_id = x.id and o.user_id <> me))
    into gold
    from (select 1) z left join public.us_mese_pacchi x on x.couple_id = cid and x.kind = 'anno' and x.period_start = pg_catalog.make_date(yr, 1, 1);
  return pg_catalog.jsonb_build_object(
    'year', yr, 'today', today, 'first_month', first_month,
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
