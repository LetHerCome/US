-- Ricordi: Preferiti al posto della Bacheca (founder, 07/12/2026, tavola
-- approvata «preferiti approvati»). The board kept by US becomes «I vostri
-- preferiti»: the couple chooses them, US no longer pins anything by itself.
--
-- * private.us_bacheca_plan and private.us_bacheca_add do nothing from now
--   on: get_bacheca_v1() and the evening push (us_ricorda_push_due_v1) still
--   call the planner, but no new thing is pinned automatically, so the
--   «ricorda_bacheca» push and the bubble «Vi ho appeso…» stay quiet.
-- * Nothing is lost: what hangs today stays a favourite (the same rows of
--   us_bacheca_pins), the post-its (us_bacheca_notes) stay with their thing.
-- * public.bacheca_preferito_v1(p_ref, p_on): the heart on a memory. Either
--   partner puts a thing among the favourites (a memory, a kept letter, a
--   kept answer of the couple) or takes it away (any favourite, a milestone
--   too). Who chose it is pinned_by (the caller). 12 for free, with US Plus
--   no practical limit (private.us_bacheca_limit, unchanged): at the limit
--   'full', and the app says «Ne avete già 12».
-- Staging first, with the founder's go-ahead. Re-applying changes nothing.

-- ---------------------------------------------------------------- US stops pinning
create or replace function private.us_bacheca_plan(p_couple uuid, p_day date) returns void
language plpgsql volatile security definer set search_path = ''
as $fn$
begin
  -- I preferiti li sceglie la coppia (07/12/2026): nothing is planned any more.
  return;
end;
$fn$;
revoke all on function private.us_bacheca_plan(uuid, date) from public, anon, authenticated;

create or replace function private.us_bacheca_add(p_couple uuid, p_ref text, p_source text, p_source_id uuid, p_reason text, p_vars jsonb, p_date date)
returns boolean
language plpgsql volatile security definer set search_path = ''
as $fn$
begin
  -- US never pins by itself any more (07/12/2026).
  return false;
end;
$fn$;
revoke all on function private.us_bacheca_add(uuid, text, text, uuid, text, jsonb, date) from public, anon, authenticated;

-- ---------------------------------------------------------------- the heart
-- p_on true: among the favourites ('added', 'already', 'full', 'no');
-- p_on false: taken away ('removed', 'none'). Always with how many there are,
-- the limit and whether the couple has Plus, for the toast «8 su 12».
create or replace function public.bacheca_preferito_v1(p_ref text, p_on boolean) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $fn$
declare
  me uuid := auth.uid();
  cid uuid := private.current_couple_id();
  ref text := pg_catalog.lower(pg_catalog.btrim(coalesce(p_ref, '')));
  t record;
  st text;
  lim int;
  total int;
begin
  if me is null or cid is null or p_on is null or ref = '' then return pg_catalog.jsonb_build_object('status', 'no'); end if;
  -- One couple's favourites change one at a time (as bacheca_pin_v1).
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('us_bacheca:' || cid::text, 0));
  lim := private.us_bacheca_limit(cid);
  if p_on then
    select * into t from private.us_bacheca_thing(cid, ref);
    if t.source is null or t.source not in ('moment', 'conserva', 'keepsake') then
      st := 'no';
    elsif exists (select 1 from public.us_bacheca_pins x where x.couple_id = cid and x.ref_key = ref) then
      st := 'already';
    elsif (select pg_catalog.count(*) from public.us_bacheca_pins x where x.couple_id = cid) >= lim then
      st := 'full';
    else
      delete from public.us_bacheca_bans b where b.couple_id = cid and b.ref_key = ref;
      insert into public.us_bacheca_pins (couple_id, source, source_id, ref_key, reason, item_date, pinned_by, fixed)
      values (cid, t.source, t.source_id, ref, 'scelta', t.item_date, me, true)
      on conflict do nothing;
      st := case when found then 'added' else 'already' end;
    end if;
  else
    delete from public.us_bacheca_pins x where x.couple_id = cid and x.ref_key = ref;
    st := case when found then 'removed' else 'none' end;
  end if;
  select pg_catalog.count(*)::int into total from public.us_bacheca_pins x where x.couple_id = cid;
  return pg_catalog.jsonb_build_object('status', st, 'count', total, 'limit', lim, 'plus', coalesce(private.couple_has_plus(cid), false));
end;
$fn$;
revoke all on function public.bacheca_preferito_v1(text, boolean) from public, anon;
grant execute on function public.bacheca_preferito_v1(text, boolean) to authenticated;

comment on table public.us_bacheca_pins is 'I vostri preferiti (07/12/2026, prima la bacheca del 25/11/2026): the things the couple chose, a reference and who chose it (pinned_by); the content is read live.';
comment on function public.bacheca_preferito_v1(text, boolean) is 'I vostri preferiti (07/12/2026): the heart on a memory, put or taken away by either partner; 12 for free, no practical limit with US Plus.';
