-- Bug hunting 18/12/2026: a Play Us game already counted as the day's one
-- (spent, from step 4) that nobody came back to was closed by the tidy-up as
-- «abandoned» without play_us_finish: no memory, no points, the day used up,
-- and the end sheet said «Quello che avete fatto è salvato». play_us_abandon
-- (the explicit way out) already finished a spent game; the tidy-up now does
-- the same. Otherwise identical to 20261128090123_play_us_v1.sql.
-- Games closed this way before this migration stay as they are.
create or replace function private.play_us_tidy(p_couple uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  gone record;
begin
  update public.play_us_sessions set status = 'expired', updated_at = pg_catalog.now()
   where couple_id = p_couple and status = 'invited' and invite_expires_at <= pg_catalog.now();
  for gone in
    update public.play_us_sessions set status = 'abandoned', updated_at = pg_catalog.now()
     where couple_id = p_couple and status = 'playing'
       and step_started_at + pg_catalog.make_interval(secs => private.play_us_step_seconds(step) + 120) <= pg_catalog.now()
    returning id, spent
  loop
    if gone.spent then perform private.play_us_finish(gone.id); end if;
  end loop;
end;
$$;
revoke all on function private.play_us_tidy(uuid) from public, anon, authenticated;
