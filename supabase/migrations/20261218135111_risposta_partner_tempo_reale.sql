-- Bug hunting 18/12/2026: the partner's answer to the question of the day
-- never arrived live. The app listens to daily_answers, but its RLS
-- (daily_answers_read_own) lets each one read only their own row, so Realtime
-- never delivers the partner's: Oggi waited for its 60 s poll, or for the app
-- to come back to the front.
-- * Same road as the looks (20261127093503): a new or changed answer moves
--   public.couple_sync 'daily' for the couple. couple_sync holds no answer,
--   only a revision; both read it, so Realtime delivers it to the partner and
--   the app reads Oggi again through its own rules.
-- * An app without the client part ignores the unknown kind; the client part
--   without this migration simply hears nothing, as before.

alter table public.couple_sync drop constraint if exists couple_sync_kind;
alter table public.couple_sync add constraint couple_sync_kind
  check (kind in ('moments', 'notes', 'events', 'stories', 'calendar', 'looks', 'daily'));

create or replace function private.couple_sync_bump_daily() returns trigger
language plpgsql security definer set search_path = ''
as $fn$
begin
  if new.couple_id is null or not exists (select 1 from public.couples k where k.id = new.couple_id) then
    return null;
  end if;
  insert into public.couple_sync as s (couple_id, kind, revision, changed_at)
  values (new.couple_id, 'daily', 1, pg_catalog.now())
  on conflict (couple_id, kind) do update set
    revision = s.revision + 1,
    changed_at = excluded.changed_at;
  return null;
end;
$fn$;
revoke all on function private.couple_sync_bump_daily() from public, anon, authenticated;

drop trigger if exists daily_answers_couple_sync_insert on public.daily_answers;
create trigger daily_answers_couple_sync_insert
  after insert on public.daily_answers
  for each row execute function private.couple_sync_bump_daily();

drop trigger if exists daily_answers_couple_sync_update on public.daily_answers;
create trigger daily_answers_couple_sync_update
  after update of answer on public.daily_answers
  for each row
  when (old.answer is distinct from new.answer)
  execute function private.couple_sync_bump_daily();
