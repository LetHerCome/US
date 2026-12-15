-- I richiami di US (founder, grill D1–D12 del 14/12/2026, tavola dei testi approvata).
-- US vi ricorda impara quando ciascuno apre l'app e scrive a quell'ora, al massimo una
-- volta al giorno: prima una data vera della coppia (le battute di sempre), poi un
-- richiamo se quel giorno non ha ancora aperto US: «non apri da un po'» (2 giorni),
-- «ricordi fermi» (10 giorni), «mai provato» (una funzione, una volta sola, dopo 7
-- giorni). Chi ignora i richiami ne riceve meno (dopo 3 uno ogni 3 giorni, dopo 7 uno a
-- settimana); un'apertura azzera. Un interruttore, «Consigli di US», spegne i richiami.
--
-- * public.us_app_opens: quando una persona apre l'app (giorno e ora, nient'altro),
--   tenute 60 giorni. Si scrivono solo con public.note_app_open_v1() (una ogni 20
--   minuti al massimo); nessuno le legge dal client.
-- * private.us_usual_hour(user): l'ora di Roma in cui apre più spesso negli ultimi 14
--   giorni, tra le 9 e le 21; con meno di 5 aperture le 18.
-- * public.us_richiami_due_v1(p_hour, p_day): per il lavoro orario (service_role) chi
--   è «dovuto» a quest'ora: chi ha già aperture registrate (le app 1.6 non le mandano:
--   per loro resta us_ricorda_push_due_v1 alle 10 e alle 18), la cui ora è passata e
--   che oggi non ha ancora avuto il suo avviso di US vi ricorda. Una riga a persona.
-- * public.us_richiami_log: i richiami mandati, per il ritmo e per «una volta sola».
-- * app_flags 'richiami' (acceso): se in prova danno fastidio si spengono tutti con
--     update public.app_flags set enabled = false, updated_at = now() where key = 'richiami';
--   le date vere di US vi ricorda restano come prima.
-- Prima staging, col via del founder. Riapplicarla non cambia niente.

insert into public.app_flags (key, enabled) values ('richiami', true) on conflict (key) do nothing;

-- ---------------------------------------------------------------- le aperture
create table if not exists public.us_app_opens (
  user_id uuid not null references public.profiles(id) on delete cascade,
  opened_at timestamptz not null default pg_catalog.now()
);
create index if not exists us_app_opens_user_idx on public.us_app_opens (user_id, opened_at desc);
alter table public.us_app_opens enable row level security;
revoke all on table public.us_app_opens from public, anon, authenticated;
grant all on table public.us_app_opens to service_role;
comment on table public.us_app_opens is 'I richiami di US (14/12/2026): when each person opened the app (only the time), kept 60 days, written by note_app_open_v1; read by the server only, to learn the hour of US vi ricorda.';

create or replace function public.note_app_open_v1() returns boolean
language plpgsql volatile security definer set search_path = ''
as $fn$
declare
  me uuid := auth.uid();
begin
  if me is null or not exists (select 1 from public.profiles p where p.id = me) then return false; end if;
  if exists (select 1 from public.us_app_opens o where o.user_id = me and o.opened_at > pg_catalog.now() - interval '20 minutes') then
    return false;
  end if;
  insert into public.us_app_opens (user_id) values (me);
  delete from public.us_app_opens o where o.user_id = me and o.opened_at < pg_catalog.now() - interval '60 days';
  return true;
end;
$fn$;
revoke all on function public.note_app_open_v1() from public, anon;
grant execute on function public.note_app_open_v1() to authenticated;

-- ---------------------------------------------------------------- i richiami mandati
create table if not exists public.us_richiami_log (
  user_id uuid not null references public.profiles(id) on delete cascade,
  day date not null,
  kind text not null,
  sent_at timestamptz not null default pg_catalog.now(),
  primary key (user_id, day),
  constraint us_richiami_log_kind check (kind in ('non_apri', 'ricordi_fermi', 'mai_trovami', 'mai_capsula', 'mai_play_us', 'mai_lasciato'))
);
alter table public.us_richiami_log enable row level security;
revoke all on table public.us_richiami_log from public, anon, authenticated;
grant all on table public.us_richiami_log to service_role;

-- ---------------------------------------------------------------- l'interruttore
alter table public.notification_preferences add column if not exists consigli boolean not null default true;

-- Same two functions as 20261202114552_giro_problemi_server, plus the consigli key.
create or replace function public.get_notification_preferences()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  uid uuid := auth.uid();
  prefs public.notification_preferences%rowtype;
begin
  if uid is null then raise exception 'Authentication required'; end if;
  select * into prefs from public.notification_preferences where user_id = uid;
  if not found then
    insert into public.notification_preferences(user_id) values(uid)
    on conflict(user_id) do nothing;
    select * into prefs from public.notification_preferences where user_id = uid;
  end if;
  return pg_catalog.jsonb_build_object(
    'think', prefs.think,
    'today', prefs.today,
    'bond', prefs.bond,
    'relationship', prefs.relationship,
    'left_for_you', prefs.left_for_you,
    'games', prefs.games,
    'lavagna', prefs.lavagna,
    'ricorda', prefs.ricorda,
    'consigli', prefs.consigli
  );
end;
$function$;
revoke all on function public.get_notification_preferences() from public, anon;
grant execute on function public.get_notification_preferences() to authenticated, service_role;

create or replace function public.set_notification_preference(target_key text, target_value boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  uid uuid := auth.uid();
  prefs public.notification_preferences%rowtype;
begin
  if uid is null then raise exception 'Authentication required'; end if;
  if target_key not in ('think', 'today', 'bond', 'relationship', 'left_for_you', 'games', 'lavagna', 'ricorda', 'consigli') then
    raise exception 'Invalid preference';
  end if;
  insert into public.notification_preferences(user_id) values(uid)
  on conflict(user_id) do nothing;
  if target_key = 'think' then
    update public.notification_preferences set think = target_value, updated_at = pg_catalog.now() where user_id = uid;
  elsif target_key = 'today' then
    update public.notification_preferences set today = target_value, updated_at = pg_catalog.now() where user_id = uid;
  elsif target_key = 'bond' then
    update public.notification_preferences set bond = target_value, updated_at = pg_catalog.now() where user_id = uid;
  elsif target_key = 'relationship' then
    update public.notification_preferences set relationship = target_value, updated_at = pg_catalog.now() where user_id = uid;
  elsif target_key = 'left_for_you' then
    update public.notification_preferences set left_for_you = target_value, updated_at = pg_catalog.now() where user_id = uid;
  elsif target_key = 'lavagna' then
    update public.notification_preferences set lavagna = target_value, updated_at = pg_catalog.now() where user_id = uid;
  elsif target_key = 'ricorda' then
    update public.notification_preferences set ricorda = target_value, updated_at = pg_catalog.now() where user_id = uid;
  elsif target_key = 'consigli' then
    update public.notification_preferences set consigli = target_value, updated_at = pg_catalog.now() where user_id = uid;
  else
    update public.notification_preferences set games = target_value, updated_at = pg_catalog.now() where user_id = uid;
  end if;
  select * into prefs from public.notification_preferences where user_id = uid;
  return pg_catalog.jsonb_build_object(
    'think', prefs.think,
    'today', prefs.today,
    'bond', prefs.bond,
    'relationship', prefs.relationship,
    'left_for_you', prefs.left_for_you,
    'games', prefs.games,
    'lavagna', prefs.lavagna,
    'ricorda', prefs.ricorda,
    'consigli', prefs.consigli
  );
end;
$function$;
revoke all on function public.set_notification_preference(text, boolean) from public, anon;
grant execute on function public.set_notification_preference(text, boolean) to authenticated, service_role;

-- ---------------------------------------------------------------- l'ora solita
create or replace function private.us_usual_hour(p_user uuid) returns int
language sql stable security definer set search_path = ''
as $fn$
  select case
    when (select pg_catalog.count(*) from public.us_app_opens o where o.user_id = p_user and o.opened_at > pg_catalog.now() - interval '14 days') < 5 then 18
    else greatest(9, least(21, (
      select h.hour from (
        select pg_catalog.date_part('hour', o.opened_at at time zone 'Europe/Rome')::int as hour, pg_catalog.count(*) as n
          from public.us_app_opens o
         where o.user_id = p_user and o.opened_at > pg_catalog.now() - interval '14 days'
         group by 1
      ) h order by h.n desc, h.hour desc limit 1)))
  end
$fn$;
revoke all on function private.us_usual_hour(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------- chi è dovuto
-- One row per person at most: {user_id, couple_id, day, type, vars}. type is one of the
-- dated lines of us_ricorda_push_due_v1 (same vars) or richiamo_non_apri /
-- richiamo_ricordi / richiamo_mai (vars below). p_hour, p_day are for the tests and for
-- trying it by hand; the worker leaves them null (now in Rome).
create or replace function public.us_richiami_due_v1(p_hour int default null, p_day date default null)
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $fn$
declare
  today date := coalesce(p_day, (pg_catalog.now() at time zone 'Europe/Rome')::date);
  hour int := coalesce(p_hour, pg_catalog.date_part('hour', pg_catalog.now() at time zone 'Europe/Rome')::int);
  day_start timestamptz := (today::timestamp at time zone 'Europe/Rome');
  p record;
  partner record;
  q record;
  last_open timestamptz;
  streak int;
  last_sent timestamptz;
  out jsonb := '[]'::jsonb;
  row_type text;
  row_vars jsonb;
  b record;
  m record;
  what text;
begin
  if hour < 9 or hour > 21 then return out; end if;
  if not coalesce((select f.enabled from public.app_flags f where f.key = 'richiami'), false) then return out; end if;
  -- 60 days, also for whoever stopped opening US
  delete from public.us_app_opens o where o.opened_at < pg_catalog.now() - interval '60 days';
  for p in
    select pr.id as user_id, pr.couple_id, pr.created_at
      from public.profiles pr
     where pr.couple_id is not null
       and (select pg_catalog.count(*) from public.profiles o where o.couple_id = pr.couple_id) = 2
       and exists (select 1 from public.us_app_opens o where o.user_id = pr.id)
       and coalesce((select np.ricorda from public.notification_preferences np where np.user_id = pr.id), true)
       and not exists (select 1 from public.us_battute_mute mu where mu.user_id = pr.id and mu.kind = '*')
       and not exists (select 1 from public.push_event_log l where l.dedupe_key = 'us-ricorda:' || pr.id::text || ':' || today::text)
       and private.us_usual_hour(pr.id) <= hour
  loop
    row_type := null;
    row_vars := null;
    -- 1. a dated line of the day (the planner runs as the first open of the app would)
    perform private.us_ricorda_plan_couple(p.couple_id, today);
    select bt.kind, bt.vars, bt.ref_key into b
      from public.us_battute bt
     where bt.recipient_id = p.user_id and bt.day = today and bt.seen_at is null
       and not exists (select 1 from public.us_battute_mute mu where mu.user_id = p.user_id and mu.kind = bt.kind)
       and ((bt.kind = 'compleanno' and bt.vars->>'days' in ('7', '0'))
            or (bt.kind = 'anniversario' and bt.vars->>'days' = '7')
            or bt.kind = 'un_anno_fa')
     order by case when bt.kind = 'compleanno' then 0 when bt.kind = 'anniversario' then 1 else 2 end, bt.ref_key
     limit 1;
    if found then
      row_type := case
        when b.kind = 'compleanno' and b.vars->>'days' = '7' then 'ricorda_birthday_week'
        when b.kind = 'compleanno' then 'ricorda_birthday'
        when b.kind = 'anniversario' then 'ricorda_anniversary_week'
        else 'ricorda_year_ago' end;
      row_vars := case
        when b.kind = 'compleanno' then pg_catalog.jsonb_build_object('name', b.vars->>'name')
        when b.kind = 'anniversario' then pg_catalog.jsonb_build_object('years', b.vars->'years')
        else pg_catalog.jsonb_build_object('source', b.vars->>'source', 'place', b.vars->>'place', 'title', b.vars->>'title') end;
    end if;

    -- 2. a richiamo: only with Consigli di US on and if US was not opened today
    if row_type is null
       and coalesce((select np.consigli from public.notification_preferences np where np.user_id = p.user_id), true)
       and not exists (select 1 from public.us_app_opens o where o.user_id = p.user_id and o.opened_at >= day_start) then
      select pg_catalog.max(o.opened_at) into last_open from public.us_app_opens o where o.user_id = p.user_id;
      -- ignored ones since the last open: the rhythm slows down
      select pg_catalog.count(*)::int, pg_catalog.max(l.sent_at) into streak, last_sent
        from public.us_richiami_log l where l.user_id = p.user_id and l.sent_at > coalesce(last_open, '-infinity'::timestamptz);
      if not ((streak >= 7 and last_sent > pg_catalog.now() - interval '7 days')
           or (streak >= 3 and last_sent > pg_catalog.now() - interval '3 days')) then
        select pr.id, pr.display_name into partner from public.profiles pr where pr.couple_id = p.couple_id and pr.id <> p.user_id limit 1;

        -- non apri da un po': two days without opening
        if last_open < pg_catalog.now() - interval '2 days' then
          select dq.id, dq.question, t.question_en into q
            from public.daily_questions dq left join public.daily_question_templates t on t.id = dq.template_id
           where dq.question_date = today limit 1;
          what := case
            when q.id is not null
             and exists (select 1 from public.daily_answers a where a.question_id = q.id and a.user_id = partner.id)
             and not exists (select 1 from public.daily_answers a where a.question_id = q.id and a.user_id = p.user_id) then 'risposta'
            when exists (select 1 from public.moments mo where mo.couple_id = p.couple_id and mo.created_by = partner.id and mo.created_at > last_open) then 'foto'
            when exists (select 1 from public.couple_notes n where n.couple_id = p.couple_id and n.created_by = partner.id and n.created_at > last_open) then 'postit'
            else 'domanda' end;
          row_type := 'richiamo_non_apri';
          row_vars := pg_catalog.jsonb_build_object('kind', 'non_apri', 'name', partner.display_name, 'what', what,
            'days', pg_catalog.floor(extract(epoch from (pg_catalog.now() - last_open)) / 86400)::int,
            'question', case when what = 'domanda' then q.question else null end,
            'question_en', case when what = 'domanda' then q.question_en else null end);
        end if;

        -- ricordi fermi: no memory of the couple for 10 days (once every 10 days)
        if row_type is null
           and not exists (select 1 from public.us_richiami_log l where l.user_id = p.user_id and l.kind = 'ricordi_fermi' and l.sent_at > pg_catalog.now() - interval '10 days') then
          select mo.moment_date, mo.place_label, mo.created_at into m
            from public.moments mo where mo.couple_id = p.couple_id order by mo.created_at desc limit 1;
          if found and m.created_at < pg_catalog.now() - interval '10 days' then
            row_type := 'richiamo_ricordi';
            row_vars := pg_catalog.jsonb_build_object('kind', 'ricordi_fermi', 'name', partner.display_name,
              'date', m.moment_date, 'place', m.place_label,
              'days', pg_catalog.floor(extract(epoch from (pg_catalog.now() - m.created_at)) / 86400)::int);
          end if;
        end if;

        -- mai provato: after 7 days, one feature never used, each once
        if row_type is null and p.created_at < pg_catalog.now() - interval '7 days' then
          what := case
            when not exists (select 1 from public.push_event_log l where l.sender_id = p.user_id and l.event_type = 'touch')
             and not exists (select 1 from public.us_richiami_log l where l.user_id = p.user_id and l.kind = 'mai_trovami') then 'trovami'
            when not exists (select 1 from public.left_for_you f where f.sender_id = p.user_id and f.opens_at is not null)
             and not exists (select 1 from public.us_richiami_log l where l.user_id = p.user_id and l.kind = 'mai_capsula') then 'capsula'
            when not exists (select 1 from public.play_us_moves mv where mv.user_id = p.user_id)
             and not exists (select 1 from public.us_richiami_log l where l.user_id = p.user_id and l.kind = 'mai_play_us') then 'play_us'
            when not exists (select 1 from public.left_for_you f where f.sender_id = p.user_id)
             and not exists (select 1 from public.us_richiami_log l where l.user_id = p.user_id and l.kind = 'mai_lasciato') then 'lasciato'
            else null end;
          if what is not null then
            row_type := 'richiamo_mai';
            row_vars := pg_catalog.jsonb_build_object('kind', 'mai_' || what, 'name', partner.display_name, 'what', what);
          end if;
        end if;
      end if;
    end if;

    if row_type is not null then
      out := out || pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object(
        'user_id', p.user_id, 'couple_id', p.couple_id, 'day', today, 'type', row_type, 'vars', row_vars));
    end if;
  end loop;
  return out;
end;
$fn$;
revoke all on function public.us_richiami_due_v1(int, date) from public, anon, authenticated, service_role;
grant execute on function public.us_richiami_due_v1(int, date) to service_role;

-- ---------------------------------------------------------------- l'export
-- Same function as 20261202114552_giro_problemi_server, plus the opens and the richiami.
-- Both tables go with the profile (on delete cascade) when the account is deleted.
create or replace function public.s32_export_user_data(p_user uuid) returns jsonb
language plpgsql stable security definer set search_path = ''
as $fn$
declare cid uuid; prof jsonb; cpl jsonb; media text[];
  strip constant text[] := array['couple_id','recipient_id','owner_id','user_id','sender_id','created_by','author_id','profile_id'];
begin
  if p_user is null then raise exception using errcode = '22023', message = 'user_required'; end if;
  if not exists (select 1 from auth.users u where u.id = p_user) then
    raise exception using errcode = 'P0002', message = 'user_not_found';
  end if;
  select p.couple_id, pg_catalog.jsonb_build_object('display_name', p.display_name, 'role', p.role, 'created_at', p.created_at)
    into cid, prof from public.profiles p where p.id = p_user;
  select pg_catalog.jsonb_build_object('name', c.name, 'started_on', c.started_on, 'created_at', c.created_at)
    into cpl from public.couples c where c.id = cid;

  select coalesce(pg_catalog.array_agg(distinct p order by p), '{}') into media from (
    select m.storage_path p from public.moments m where m.couple_id = cid and m.created_by = p_user
    union all select m.thumbnail_path from public.moments m where m.couple_id = cid and m.created_by = p_user
    union all select mp.storage_path from public.moment_photos mp where mp.couple_id = cid and mp.created_by = p_user
    union all select l.media_path from public.left_for_you l where l.couple_id = cid and l.sender_id = p_user
    union all select s.media_path from public.stories s where s.couple_id = cid and s.author_id = p_user
    union all select pr.avatar_path from public.profiles pr where pr.id = p_user
    union all select pm.payload->>'path' from public.play_us_moves pm where pm.couple_id = cid and pm.user_id = p_user
  ) x where p is not null and p <> '' and pg_catalog.starts_with(p, cid::text || '/');

  return pg_catalog.jsonb_build_object(
    'schema_version', 1,
    'user_id', p_user,
    'profile', prof,
    'couple', cpl,
    'personal', pg_catalog.jsonb_build_object(
      'daily_answers', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
          'question_date', q.question_date, 'question', q.question, 'answer', a.answer, 'created_at', a.created_at) order by a.created_at), '[]')
        from public.daily_answers a left join public.daily_questions q on q.id = a.question_id where a.user_id = p_user),
      'moods', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(x) - strip order by x.created_at), '[]') from public.moods x where x.user_id = p_user),
      'quiz_responses', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(x) - strip order by x.created_at), '[]') from public.quiz_responses x where x.user_id = p_user),
      'partner_knowledge_attempts', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(x) - strip order by x.completed_at), '[]') from public.partner_knowledge_attempts x where x.user_id = p_user),
      'personal_calendar', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(x) - strip order by x.created_at), '[]') from public.calendar_entries x where x.entry_type = 'personal' and x.owner_id = p_user),
      'location', (select pg_catalog.to_jsonb(x) - strip from public.couple_locations x where x.user_id = p_user),
      'notification_preferences', (select pg_catalog.to_jsonb(x) - strip from public.notification_preferences x where x.user_id = p_user),
      'battery', (select pg_catalog.to_jsonb(x) - strip from public.couple_batteries x where x.user_id = p_user),
      'member_status', (select pg_catalog.to_jsonb(x) - strip from public.member_status x where x.user_id = p_user),
      -- US vi ricorda (25/11): the kinds of lines this person asked not to hear again.
      'battute_mute', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(x) - strip order by x.muted_at, x.kind), '[]') from public.us_battute_mute x where x.user_id = p_user),
      -- I richiami di US (14/12): when this person opened US (60 days) and the richiami they got.
      'app_opens', (select coalesce(pg_catalog.jsonb_agg(x.opened_at order by x.opened_at), '[]') from public.us_app_opens x where x.user_id = p_user),
      'richiami', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(x) - strip order by x.sent_at), '[]') from public.us_richiami_log x where x.user_id = p_user)
    ),
    'created', pg_catalog.jsonb_build_object(
      'moments', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(x) - strip order by x.created_at), '[]') from public.moments x where x.couple_id = cid and x.created_by = p_user),
      'moment_photos', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(x) - strip order by x.created_at), '[]') from public.moment_photos x where x.couple_id = cid and x.created_by = p_user),
      'messages_sent', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(x) - strip order by x.created_at), '[]') from public.shared_messages x where x.couple_id = cid and x.sender_id = p_user),
      'left_for_you_sent', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(x) - strip order by x.created_at), '[]') from public.left_for_you x where x.couple_id = cid and x.sender_id = p_user),
      'stories', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(x) - strip order by x.created_at), '[]') from public.stories x where x.couple_id = cid and x.author_id = p_user),
      'shared_calendar', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(x) - strip order by x.created_at), '[]') from public.calendar_entries x where x.couple_id = cid and x.entry_type = 'shared' and x.created_by = p_user),
      'events', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(x) - strip order by x.created_at), '[]') from public.shared_events x where x.couple_id = cid and x.created_by = p_user),
      'wishes', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(x) - strip - 'lived_proposed_by' order by x.created_at), '[]') from public.bucket_items x where x.couple_id = cid and x.created_by = p_user),
      'couple_notes', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(x) - strip - 'updated_by' order by x.created_at), '[]') from public.couple_notes x where x.couple_id = cid and (x.created_by = p_user or x.updated_by = p_user)),
      'lavagna_strokes', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(x) - strip order by x.created_at, x.id), '[]') from public.lavagna_strokes x where x.couple_id = cid and x.author_id = p_user),
      'weekly_challenge_photos', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
          'week_start', c.week_start, 'challenge', c.short_title, 'moment_id', x.moment_id, 'photo_id', x.photo_id, 'created_at', x.created_at) order by x.created_at), '[]')
        from public.couple_weekly_challenge_photos x join public.couple_weekly_challenges c on c.id = x.challenge_id where x.couple_id = cid and x.user_id = p_user),
      -- Bacheca (27/11): the post-its this person wrote on the couple's things.
      'bacheca_notes', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(x) - strip order by x.created_at, x.id), '[]') from public.us_bacheca_notes x where x.couple_id = cid and x.author_id = p_user),
      -- Play Us (28/11): this person's moves (answers, photo/retouch/voice paths, gesture, score, forfeit).
      'play_us_moves', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(x) - strip order by x.created_at, x.session_id, x.step, x.kind, x.slot), '[]') from public.play_us_moves x where x.couple_id = cid and x.user_id = p_user)
    ),
    'media', pg_catalog.to_jsonb(media)
  );
end;
$fn$;
revoke all on function public.s32_export_user_data(uuid) from public, anon, authenticated;
grant execute on function public.s32_export_user_data(uuid) to service_role;
