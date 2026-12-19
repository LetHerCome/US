-- Patch 1.7.2, controlli del server (revisione Antigravity del 18/12/2026,
-- Blocco A4, approvato dal founder). Two fixes, nothing else changes:
--
-- 1. set_member_status also returns reply_gesture and reply_at. The trigger
--    member_status_server_time (20261127184637_come_stai_risposta) already
--    clears the partner's answer when the state changes, but the RPC did not
--    say so: the phone merges the answer into its own row (member-status.js
--    write) and kept showing the old gesture on the new state until the next
--    reload. Now the answer travels with the state: null after a change, the
--    same as before when the same state is chosen again. Same body, same
--    grants (authenticated only), still SECURITY INVOKER.
--
-- 2. Leaving the couple (and deleting the account while in a couple) drops the
--    couple's widget_board_state rows (20261203025438_widget_tempo_reale).
--    They are the widgets' copy of the lavagna and the post-its, written by
--    one phone for the other's widgets: after a departure there is no other
--    phone, and the copy still held the leaving member's profile id (payload
--    by) and their last post-its. Nothing else needs it: widget_board_read_
--    internal answers only while the reader's profile is in the couple, and
--    widget-board-publish only stores when there is a partner. Same function as
--    20261103205050_lavagna_v1 plus that one line; still private, no grant.
--    device_push_tokens (user_id) and widget_action_tokens (profile_id) need no
--    line: they cascade from the profile, which s32_close_membership deletes
--    last; when the couple is erased everything cascades from couples.
--
-- Not applied anywhere by this file being here: staging first, with the
-- founder's go.

-- 1. Come stai: the answer travels with the state -----------------------------
create or replace function public.set_member_status(p_status text)
returns jsonb
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  cid uuid := private.current_couple_id();
  saved record;
begin
  if uid is null or cid is null then
    raise exception using errcode = '42501', message = 'authentication required';
  end if;
  if p_status is not null and p_status not in (
    'innamorato', 'felice', 'stanco', 'giu', 'nervoso', 'malato',
    'festa', 'lavoro', 'studio', 'palestra', 'viaggio', 'tavola') then
    raise exception using errcode = '22023', message = 'status invalid';
  end if;

  insert into public.member_status as s (user_id, couple_id, status)
  values (uid, cid, p_status)
  on conflict (user_id) do update
    set couple_id = excluded.couple_id, status = excluded.status;

  select s.status, s.form, s.set_at, s.expires_at, s.reply_gesture, s.reply_at into saved
  from public.member_status s
  where s.user_id = uid;

  return pg_catalog.jsonb_build_object('status', saved.status, 'form', saved.form, 'set_at', saved.set_at, 'expires_at', saved.expires_at,
    'reply_gesture', saved.reply_gesture, 'reply_at', saved.reply_at);
end;
$$;
revoke all on function public.set_member_status(text) from public, anon;
grant execute on function public.set_member_status(text) to authenticated;

-- 2. Leaving the couple: the widgets' board copy goes too ---------------------
create or replace function private.s32_close_membership(p_user uuid) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $fn$
declare cid uuid; other uuid;
begin
  select p.couple_id into cid from public.profiles p where p.id = p_user;
  if cid is null then
    return pg_catalog.jsonb_build_object('mode','no_couple','couple_id',null,'storage_prefix',null);
  end if;

  -- Serialise with the partner (both leaving at once) and with invites.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('s32-couple:' || cid::text, 0));
  perform 1 from public.couples c where c.id = cid for update;
  select p.id into other from public.profiles p where p.couple_id = cid and p.id <> p_user for update;

  -- Personal rows keyed on the auth user, not on the profile.
  delete from public.daily_answers where user_id = p_user and couple_id = cid;
  delete from public.moods where user_id = p_user and couple_id = cid;
  delete from public.quiz_responses where user_id = p_user and couple_id = cid;

  if other is null then
    -- Last member: the whole couple space goes. Every child row, the profile
    -- included, has couple_id ON DELETE CASCADE.
    delete from public.couples where id = cid;
    return pg_catalog.jsonb_build_object('mode','couple_erased','couple_id',cid,'storage_prefix',cid::text || '/');
  end if;

  delete from public.calendar_entries where entry_type = 'personal' and owner_id = p_user;
  delete from public.activity where actor_id = p_user;
  -- Scheduled messages not delivered yet are never delivered (D-15).
  delete from public.shared_messages where sender_id = p_user and unlock_at is not null and unlock_at > pg_catalog.now();
  -- "Lasciati per te" of the leaving member that the partner did not keep.
  delete from public.left_for_you l where l.sender_id = p_user
    and not exists (select 1 from public.conserva_contributions c where c.source_item_id = l.id);
  -- Widget in tempo reale (patch 1.7.2): the widgets' copy of the board was made
  -- for the other phone; with one member left it only kept the leaving member's
  -- id and post-its. The lavagna itself (lavagna_strokes) stays, below.
  delete from public.widget_board_state where couple_id = cid;

  -- Shared content stays with the partner, without author.
  update public.shared_messages set sender_id = null where sender_id = p_user;
  update public.shared_messages set recipient_id = null where recipient_id = p_user;
  update public.left_for_you set sender_id = null where sender_id = p_user;
  update public.left_for_you set recipient_id = null where recipient_id = p_user;
  update public.conserva_contributions set source_sender_id = null where source_sender_id = p_user;
  update public.moments set created_by = null where created_by = p_user;
  update public.moment_photos set created_by = null where created_by = p_user;
  update public.calendar_entries set created_by = null where created_by = p_user and entry_type = 'shared';
  update public.shared_events set created_by = null where created_by = p_user;
  update public.shared_event_completions set completed_by = null where completed_by = p_user;
  perform pg_catalog.set_config('us.bucket_items_lived_confirm', 'on', true);
  update public.bucket_items set lived_proposed_by = null, lived_proposed_at = null where lived_proposed_by = p_user;
  perform pg_catalog.set_config('us.bucket_items_lived_confirm', '', true);
  update public.bucket_items set created_by = null where created_by = p_user;
  -- Note condivise V1 (31/10/2026): the notes stay with the partner, without author.
  update public.couple_notes set created_by = null where created_by = p_user;
  update public.couple_notes set updated_by = null where updated_by = p_user;
  -- Lavagna V1 (03/11/2026): the drawing stays with the partner, without author.
  update public.lavagna_strokes set author_id = null where author_id = p_user;
  update public.bond_weekly_quests set confirmed_by = pg_catalog.array_remove(confirmed_by, p_user)
    where couple_id = cid and p_user = any(confirmed_by);

  -- XP history stays with the couple; keys that embed the user id do not.
  update public.progression_events set source_key = 'departed:' || id::text
    where couple_id = cid and pg_catalog.strpos(source_key, p_user::text) > 0;

  -- Close the couple: pending invites revoked, nobody can join any more.
  update public.couple_invites set revoked_at = pg_catalog.now()
    where couple_id = cid and used_at is null and revoked_at is null;
  update public.couple_invites set used_by = null where couple_id = cid and used_by = p_user;
  update public.couples set member_departed_at = pg_catalog.now() where id = cid;

  -- Profile last: cascades the remaining personal rows (devices, push,
  -- widget tokens, location, stories, preferences, reminders, own
  -- conserva). Any shared row still pointing at it fails the transaction.
  delete from public.profiles where id = p_user;
  return pg_catalog.jsonb_build_object('mode','departed','couple_id',cid,
    'storage_prefix',cid::text || '/' || p_user::text || '/');
end;
$fn$;
revoke all on function private.s32_close_membership(uuid) from public, anon, authenticated;
