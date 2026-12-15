-- Giro dei problemi del 02/12/2026 (docs/audit/2026-12-02-giro-problemi.md),
-- solo la parte server dei punti 4, 21, 22, 23 e 25.
--
-- 4. Play Us non si può più barare:
--    * private.play_us_state nasconde a chi chiama il contenuto delle mosse
--      del partner nel passo in corso (risposte, indovinelli, foto, ritocchi,
--      vocale, gesto, punteggio): la riga resta, con payload {}, così il client
--      sa ancora SE l'altro ha risposto. «done» e «ready» restano interi. Al
--      passo dopo (o a partita finita) si vede tutto.
--      Domande lampo (passo 1, tre domande da 12 s): la risposta dell'altro alla
--      domanda k si vede appena hai risposto anche tu, oppure quando la domanda
--      è chiusa (step_started_at + 12·k + 11 s); da quel momento il server non
--      accetta più risposte a quella domanda.
--    * play_us_moves: ognuno legge con select (e quindi con Realtime) solo le
--      proprie mosse. La tabella resta nella publication: il client vi è
--      iscritto nello stesso canale di play_us_sessions, e togliere la tabella
--      farebbe fallire l'iscrizione dell'intero canale. Ogni mossa scritta
--      tocca play_us_sessions.updated_at, così l'altro telefono riceve lo
--      stesso un evento e rilegge lo stato da play_us_today.
--    * score del labirinto: una volta sola (do nothing) e al massimo 3000
--      (45 s a 5,2 caselle/s = 234 cuori da 10, più 4 «Ti penso» da 20 e le
--      nuvolette prese in 12 s di potere: sopra 3000 non si arriva giocando).
-- 21. apri_pacchetto_v1: i +20 solo se il pacchetto del mese ha carte.
-- 22. play_us_invite: al massimo 6 inviti all'ora per coppia
--     (errcode 22023, messaggio 'too many invites').
-- 23. get_notification_preferences / set_notification_preference con
--     search_path vuoto e nomi qualificati.
-- 25. s32_export_user_data: anche i post-it della bacheca scritti dalla
--     persona, le sue mosse di Play Us (coi percorsi di foto e vocale tra i
--     media), i suoi silenziamenti di «US vi ricorda». La preferenza ricorda
--     c'è già (notification_preferences esce intera).
-- Prima staging, col via del founder. Riapplicarla non cambia niente.

-- ---------------------------------------------------------------- 4. Play Us
drop policy if exists play_us_moves_select_same_couple on public.play_us_moves;
drop policy if exists play_us_moves_select_own on public.play_us_moves;
create policy play_us_moves_select_own on public.play_us_moves as permissive for select to authenticated
  using (user_id = (select auth.uid()) and couple_id = (select private.current_couple_id()));

-- Same as 20261128090123_play_us_v1, with the partner's moves of the step in
-- course shown without their content.
create or replace function private.play_us_state(p_session uuid)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select case when s.id is null then null else pg_catalog.jsonb_build_object(
    'id', s.id, 'couple_id', s.couple_id, 'day', s.day, 'invited_by', s.invited_by, 'status', s.status,
    'step', s.step, 'step_started_at', s.step_started_at, 'step_seconds', private.play_us_step_seconds(s.step),
    'spent', s.spent, 'seed', s.seed, 'items', s.items, 'result', s.result, 'moment_id', s.moment_id,
    'invite_expires_at', s.invite_expires_at, 'created_at', s.created_at,
    'moves', coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('user_id', m.user_id, 'step', m.step, 'kind', m.kind, 'slot', m.slot,
                         'payload', case
                           when s.status = 'playing' and m.step = s.step and m.user_id is distinct from auth.uid()
                                and m.kind not in ('done', 'ready')
                                and not (m.kind = 'answer' and (
                                  exists (select 1 from public.play_us_moves o
                                           where o.session_id = s.id and o.user_id = auth.uid() and o.step = m.step and o.kind = 'answer' and o.slot = m.slot)
                                  or pg_catalog.now() >= s.step_started_at + pg_catalog.make_interval(secs => m.slot * 12 + 11)))
                           then '{}'::jsonb else m.payload end,
                         'at', m.created_at) order by m.created_at)
                       from public.play_us_moves m where m.session_id = s.id), '[]'::jsonb),
    'server_now', pg_catalog.now()) end
  from public.play_us_sessions s where s.id = p_session
$$;
revoke all on function private.play_us_state(uuid) from public, anon, authenticated;

-- Same as 20261128125827_ritocchi_testi, plus: an answer only while its
-- question is open, the score once and at most 3000, and every move touches
-- the session (the partner's phone hears it on play_us_sessions).
create or replace function public.play_us_move(p_session uuid, p_step integer, p_kind text, p_slot integer, p_payload jsonb)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  cid uuid := private.current_couple_id();
  s public.play_us_sessions%rowtype;
  v_payload jsonb := coalesce(p_payload, '{}'::jsonb);
  v_slot integer := coalesce(p_slot, 0);
  n integer;
  prefix text;
  v_path text;
  pegni text[] := array['Mi devi un caffè', 'Stasera il film lo scelgo io', 'Un vocale della buonanotte', 'Una foto di te al risveglio', 'Un massaggio di dieci minuti', 'La prossima pizza la offri tu'];
  note_id uuid;
  written integer;
begin
  if uid is null or cid is null then raise exception using errcode = '42501', message = 'authentication required'; end if;
  select * into s from public.play_us_sessions ps where ps.id = p_session and ps.couple_id = cid;
  if s.id is null then raise exception using errcode = '42501', message = 'not your game'; end if;
  if p_kind = 'pegno' then
    if s.status <> 'done' or p_step <> 8 then raise exception using errcode = '22023', message = 'not now'; end if;
    if (s.result->>'winner') is distinct from uid::text then raise exception using errcode = '42501', message = 'only the winner'; end if;
    if not coalesce(v_payload->>'text' = any (pegni), false) then raise exception using errcode = '22023', message = 'pegno invalid'; end if;
    if exists (select 1 from public.play_us_moves pm where pm.session_id = s.id and pm.kind = 'pegno') then
      return private.play_us_state(s.id);
    end if;
    note_id := gen_random_uuid();
    insert into public.couple_notes (id, couple_id, title, body, created_by, updated_by, color)
    values (note_id, cid, 'Pegno di Play Us', v_payload->>'text', uid, uid, 'pink');
    insert into public.play_us_moves as pm (session_id, couple_id, user_id, step, kind, slot, payload)
    values (s.id, cid, uid, 8, 'pegno', 0, pg_catalog.jsonb_build_object('text', v_payload->>'text', 'note_id', note_id));
    update public.play_us_sessions set updated_at = pg_catalog.now() where id = s.id;
    return private.play_us_state(s.id);
  end if;
  if s.status <> 'playing' or s.step <> p_step then raise exception using errcode = '22023', message = 'not this step'; end if;
  if pg_catalog.now() < s.step_started_at - interval '1 second'
     or pg_catalog.now() > s.step_started_at + pg_catalog.make_interval(secs => private.play_us_step_seconds(s.step) + 3) then
    raise exception using errcode = '22023', message = 'time is up';
  end if;
  if not ((p_step = 1 and p_kind in ('answer', 'done')) or (p_step = 2 and p_kind in ('photo', 'done'))
       or (p_step = 3 and p_kind in ('edit', 'done')) or (p_step = 4 and p_kind in ('guess', 'done'))
       or (p_step = 5 and p_kind in ('voice', 'gesture', 'done')) or (p_step = 6 and p_kind in ('score', 'done'))
       or (p_step = 7 and p_kind = 'ready')) then
    raise exception using errcode = '22023', message = 'kind invalid';
  end if;
  prefix := cid::text || '/' || uid::text || '/play-us/' || s.id::text || '/';
  if p_kind = 'answer' then
    if v_slot not between 0 and 2 then raise exception using errcode = '22023', message = 'slot invalid'; end if;
    -- Question k is open 12·k .. 12·k + 11 s after the step starts (10 s on
    -- screen, 1 s for the network); after that its answers are shown.
    if pg_catalog.now() >= s.step_started_at + pg_catalog.make_interval(secs => v_slot * 12 + 11) then
      raise exception using errcode = '22023', message = 'time is up';
    end if;
    n := pg_catalog.jsonb_array_length(s.items->v_slot->'o');
    if pg_catalog.jsonb_typeof(v_payload->'i') is distinct from 'number' or (v_payload->>'i')::integer not between 0 and n - 1 then
      raise exception using errcode = '22023', message = 'answer invalid';
    end if;
    v_payload := pg_catalog.jsonb_build_object('i', (v_payload->>'i')::integer);
  elsif p_kind = 'guess' then
    if v_slot not between 0 and 1 then raise exception using errcode = '22023', message = 'slot invalid'; end if;
    n := pg_catalog.jsonb_array_length(s.items->(3 + v_slot)->'o');
    if pg_catalog.jsonb_typeof(v_payload->'self') is distinct from 'number' or pg_catalog.jsonb_typeof(v_payload->'guess') is distinct from 'number'
       or (v_payload->>'self')::integer not between 0 and n - 1 or (v_payload->>'guess')::integer not between 0 and n - 1 then
      raise exception using errcode = '22023', message = 'guess invalid';
    end if;
    v_payload := pg_catalog.jsonb_build_object('self', (v_payload->>'self')::integer, 'guess', (v_payload->>'guess')::integer);
  elsif p_kind in ('photo', 'edit', 'voice') then
    v_path := v_payload->>'path';
    if p_kind = 'photo' and coalesce((v_payload->>'skipped')::boolean, false) then
      v_payload := '{"skipped": true}'::jsonb;
    elsif v_path is null or pg_catalog.left(v_path, pg_catalog.length(prefix)) <> prefix
          or v_path !~ '^[0-9a-z/_.-]+$' or pg_catalog.strpos(v_path, '..') > 0 or pg_catalog.length(v_path) > 300 then
      raise exception using errcode = '22023', message = 'path invalid';
    else
      v_payload := pg_catalog.jsonb_build_object('path', v_path);
    end if;
  elsif p_kind = 'gesture' then
    if not coalesce(v_payload->>'g' = any (array['abbraccio', 'bacio', 'cuore']), false) then raise exception using errcode = '22023', message = 'gesture invalid'; end if;
    v_payload := pg_catalog.jsonb_build_object('g', v_payload->>'g');
  elsif p_kind = 'score' then
    if pg_catalog.jsonb_typeof(v_payload->'score') is distinct from 'number' or (v_payload->>'score')::numeric not between 0 and 3000 then
      raise exception using errcode = '22023', message = 'score invalid';
    end if;
    v_payload := pg_catalog.jsonb_build_object('score', (v_payload->>'score')::integer);
  else
    v_payload := '{}'::jsonb;
    v_slot := 0;
  end if;
  if p_kind in ('answer', 'guess', 'score') then
    insert into public.play_us_moves as pm (session_id, couple_id, user_id, step, kind, slot, payload)
    values (s.id, cid, uid, p_step, p_kind, v_slot, v_payload)
    on conflict on constraint play_us_moves_pkey do nothing;
  else
    insert into public.play_us_moves as pm (session_id, couple_id, user_id, step, kind, slot, payload)
    values (s.id, cid, uid, p_step, p_kind, v_slot, v_payload)
    on conflict on constraint play_us_moves_pkey do update set payload = excluded.payload, created_at = pg_catalog.now();
  end if;
  get diagnostics written = row_count;
  if written > 0 then
    update public.play_us_sessions set updated_at = pg_catalog.now() where id = s.id;
  end if;
  return private.play_us_state(s.id);
end;
$$;
revoke all on function public.play_us_move(uuid, integer, text, integer, jsonb) from public, anon;
grant execute on function public.play_us_move(uuid, integer, text, integer, jsonb) to authenticated;

-- ---------------------------------------------------------------- 22. inviti
-- Same as 20261128090123_play_us_v1, plus at most 6 invites an hour per
-- couple (invite → cancel → invite sent a push each time).
create or replace function public.play_us_invite()
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  cid uuid := private.current_couple_id();
  partners integer;
  sid uuid;
begin
  if uid is null or cid is null then raise exception using errcode = '42501', message = 'authentication required'; end if;
  select count(*) into partners from public.profiles where couple_id = cid;
  if partners < 2 then raise exception using errcode = '22023', message = 'partner missing'; end if;
  perform private.play_us_tidy(cid);
  if (select count(*) from public.play_us_sessions where couple_id = cid and day = private.play_us_today() and spent) >= private.play_us_daily_limit(cid) then
    raise exception using errcode = '22023', message = 'played today';
  end if;
  if exists (select 1 from public.play_us_sessions where couple_id = cid and status in ('invited', 'playing')) then
    raise exception using errcode = '22023', message = 'game open';
  end if;
  if (select count(*) from public.play_us_sessions where couple_id = cid and created_at > pg_catalog.now() - interval '1 hour') >= 6 then
    raise exception using errcode = '22023', message = 'too many invites';
  end if;
  insert into public.play_us_sessions (couple_id, day, invited_by, seed, invite_expires_at)
  values (cid, private.play_us_today(), uid, (pg_catalog.floor(pg_catalog.random() * 2147483646) + 1)::integer, pg_catalog.now() + interval '3 minutes')
  returning id into sid;
  return private.play_us_state(sid);
end;
$$;
revoke all on function public.play_us_invite() from public, anon;
grant execute on function public.play_us_invite() to authenticated;

-- ---------------------------------------------------------------- 21. pacchetto vuoto
-- Same as 20261128104932_bilanciamento_v1, with the +20 only for a pack that
-- has cards (an empty month is never shown, but could be opened by hand).
create or replace function public.apri_pacchetto_v1(p_pack uuid) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $fn$
declare
  me uuid := auth.uid();
  cid uuid := private.current_couple_id();
  pack_kind text;
  pack_cards integer;
begin
  if me is null or cid is null or p_pack is null then return null; end if;
  select x.kind, pg_catalog.jsonb_array_length(x.cards) into pack_kind, pack_cards from public.us_mese_pacchi x where x.id = p_pack and x.couple_id = cid;
  if pack_kind is null then return null; end if;
  insert into public.us_mese_aperti (pack_id, user_id) values (p_pack, me) on conflict do nothing;
  if pack_kind = 'mese' and coalesce(pack_cards, 0) > 0 then
    perform private.progression_award(cid, me, 'mese', p_pack::text, 20);
  end if;
  return pg_catalog.jsonb_build_object('opened', true,
    'partner_opened', exists (select 1 from public.us_mese_aperti o join public.profiles p on p.id = o.user_id and p.couple_id = cid where o.pack_id = p_pack and o.user_id <> me));
end;
$fn$;
revoke all on function public.apri_pacchetto_v1(uuid) from public, anon;
grant execute on function public.apri_pacchetto_v1(uuid) to authenticated;

-- ---------------------------------------------------------------- 23. preferenze
-- Same two functions as 20261127093503_push_ricorda_personaggio, with an
-- empty search_path and every name qualified.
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
    'ricorda', prefs.ricorda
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
  if target_key not in ('think', 'today', 'bond', 'relationship', 'left_for_you', 'games', 'lavagna', 'ricorda') then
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
    'ricorda', prefs.ricorda
  );
end;
$function$;
revoke all on function public.set_notification_preference(text, boolean) from public, anon;
grant execute on function public.set_notification_preference(text, boolean) to authenticated, service_role;

-- ---------------------------------------------------------------- 25. export
-- Same function as 20261103205157_weekly_challenge_v1, plus the bacheca
-- post-its the person wrote, their Play Us moves (photo, retouch and voice
-- paths go to media too) and their «US vi ricorda» mutes.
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
      'battute_mute', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(x) - strip order by x.muted_at, x.kind), '[]') from public.us_battute_mute x where x.user_id = p_user)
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
