-- Punti col giorno vero (controllo dell'esperienza, 14/12/2026).
-- Ti penso e Ricordi davano punti sul giorno di created_at, e chi è collegato poteva
-- scriverlo: un Ti penso o un ricordo retrodatato a ogni giorno passato (o futuro) era una
-- chiave nuova, punti senza fine e un Ritmo falso. Il client non manda mai created_at:
-- per chi è collegato ora è sempre l'ora del server. Il server (cron, funzioni senza
-- utente, i dati di prova) può ancora scriverlo. moment_date, il giorno del ricordo che si
-- sceglie, resta libero.

create or replace function private.created_at_now()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
begin
  if auth.uid() is not null then
    new.created_at := pg_catalog.now();
  end if;
  return new;
end;
$function$;

revoke all on function private.created_at_now() from public, anon, authenticated;

drop trigger if exists created_at_now on public.shared_messages;
create trigger created_at_now before insert on public.shared_messages
  for each row execute function private.created_at_now();

drop trigger if exists created_at_now on public.moments;
create trigger created_at_now before insert on public.moments
  for each row execute function private.created_at_now();

-- Eventi: un evento annuale creato ieri per domani dava 60 punti, il massimo, ogni giorno.
-- Ora i 60 dell'evento annuale valgono solo se è pianificato da almeno 7 giorni, come i 50
-- degli altri; prima vale la stessa scala (35, 25). Il resto della funzione è identico a
-- 20261014210000_sintonia_event_xp_guard.sql.
create or replace function public.complete_shared_event(target_event_id uuid, target_occurrence_date date)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  uid uuid := auth.uid();
  cid uuid;
  e public.shared_events%rowtype;
  existing public.shared_event_completions%rowtype;
  today_rome date := (current_timestamp at time zone 'Europe/Rome')::date;
  created_rome date;
  lead_days integer;
  awarded integer := 0;
  reason text;
begin
  if uid is null then raise exception 'Authentication required'; end if;
  select p.couple_id into cid from public.profiles p where p.id = uid;
  if cid is null then raise exception 'Profile not linked'; end if;
  select * into e from public.shared_events se where se.id = target_event_id and se.couple_id = cid for update;
  if not found then raise exception 'Event not found'; end if;
  if target_occurrence_date is null or target_occurrence_date > today_rome then raise exception 'Event cannot be completed yet'; end if;
  if e.recurs_yearly then
    if extract(month from target_occurrence_date) <> extract(month from e.event_date)
       or extract(day from target_occurrence_date) <> extract(day from e.event_date) then
      raise exception 'Invalid recurring occurrence';
    end if;
  elsif target_occurrence_date <> e.event_date then
    raise exception 'Invalid occurrence date';
  end if;

  select * into existing from public.shared_event_completions c
   where c.event_id = e.id and c.occurrence_date = target_occurrence_date;
  if found then
    return jsonb_build_object('completed', true, 'already_completed', true,
      'xp_awarded', existing.xp_awarded, 'completed_at', existing.completed_at);
  end if;

  -- The progression lock of private.progression_award, taken before reading
  -- today's completions: two completions of the same couple at the same time
  -- (two events, both partners) run one after the other, so only one of them
  -- can be the day's completion with points. The lock order is unchanged:
  -- event row, then progression lock, then couples row.
  perform pg_advisory_xact_lock(hashtextextended('us:progression:' || cid::text, 0));

  created_rome := (e.created_at at time zone 'Europe/Rome')::date;
  if target_occurrence_date = created_rome then
    reason := 'same_day';
  elsif target_occurrence_date < created_rome then
    reason := 'before_creation';
  elsif exists (
    select 1 from public.shared_event_completions c
     where c.couple_id = cid and c.xp_awarded > 0
       and (c.completed_at at time zone 'Europe/Rome')::date = today_rome
  ) then
    reason := 'daily_limit';
  else
    reason := 'planned';
    lead_days := target_occurrence_date - created_rome;
    awarded := case when e.recurs_yearly and lead_days >= 7 then 60 when lead_days >= 7 then 50 when lead_days >= 2 then 35 else 25 end;
  end if;

  insert into public.shared_event_completions(event_id, couple_id, occurrence_date, completed_by, xp_awarded)
  values (e.id, cid, target_occurrence_date, uid, awarded);
  if awarded > 0 then
    update public.couples set bond_xp = coalesce(bond_xp, 0) + awarded where id = cid;
  end if;
  insert into public.activity(couple_id, actor_id, type, payload)
  values (cid, uid, 'shared_event_completed', jsonb_build_object('event_id', e.id, 'title', e.title,
    'occurrence_date', target_occurrence_date, 'xp', awarded));
  return jsonb_build_object('completed', true, 'already_completed', false, 'xp_awarded', awarded,
    'occurrence_date', target_occurrence_date, 'xp_reason', reason);
end;
$function$;

-- Same grants as supabase/baseline/70_grants.sql (restated, unchanged).
revoke all on function public.complete_shared_event(target_event_id uuid, target_occurrence_date date) from public, anon, authenticated, service_role;
grant all on function public.complete_shared_event(target_event_id uuid, target_occurrence_date date) to authenticated;
grant all on function public.complete_shared_event(target_event_id uuid, target_occurrence_date date) to service_role;
