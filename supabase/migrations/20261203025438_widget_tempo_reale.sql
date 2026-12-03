-- Widget in tempo reale (founder, 03/12/2026: «i widget dovrebbero essere a
-- tempo reale», «soprattutto la lavagna»). Until now a widget changed only
-- when US itself wrote it: the other person's drawing or post-it reached the
-- Home screen only once US was opened again.
--
-- Now the phone of whoever draws (or writes a post-it) leaves what the
-- widgets show here, through the Edge function widget-board-publish (user
-- session, service role): the drawing already painted by lavagna.js as two
-- small pictures (light and dark paper) or the two newest post-its. Then a
-- silent signal (native-push-transport 'board', no content) tells the
-- partner's phones that it changed, and their widgets fetch it through
-- widget-board-read with the device widget credential they already hold for
-- «Ti penso» (widget_action_tokens, scope think:send).
--
-- * One row per couple and kind; nobody but the service role touches the
--   table (RLS on, no policy, no grant to anon/authenticated).
-- * Pictures are base64 text (webp or png), at most 512 KiB each; the payload
--   at most 4 KiB. Authors are profile ids, turned into «me»/«partner» for the
--   reader by the Edge function.
-- * widget_board_read_internal checks the credential exactly like
--   widget_send_think_internal, and that its profile is still in that couple.

create table public.widget_board_state (
  couple_id uuid not null references public.couples(id) on delete cascade,
  kind text not null check (kind in ('lavagna', 'postit')),
  payload jsonb not null default '{}'::jsonb check (octet_length(payload::text) <= 4096),
  light text check (light is null or octet_length(light) <= 524288),
  dark text check (dark is null or octet_length(dark) <= 524288),
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (couple_id, kind)
);

comment on table public.widget_board_state is
  'Widget in tempo reale (03/12/2026): the lavagna pictures and the post-its the widgets show, per couple. Service role only.';

-- Every foreign key has its index (account deletion sets updated_by to null).
create index widget_board_state_updated_by_idx on public.widget_board_state (updated_by);

alter table public.widget_board_state enable row level security;
revoke all on table public.widget_board_state from public, anon, authenticated;
grant select, insert, update, delete on table public.widget_board_state to service_role;

create function public.widget_board_read_internal(p_token_hash text, p_kind text)
 returns table(profile_id uuid, couple_id uuid, payload jsonb, light text, dark text, updated_by uuid, updated_at timestamptz)
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  credential public.widget_action_tokens%rowtype;
begin
  if p_kind is null or p_kind not in ('lavagna', 'postit') then
    raise exception using errcode = '22023', message = 'widget_board_kind_invalid';
  end if;

  select token.* into credential
  from public.widget_action_tokens as token
  where token.token_hash = p_token_hash
    and token.scope = 'think:send'
    and token.revoked_at is null
    and token.expires_at > now();

  if credential.id is null or not exists (
    select 1 from public.profiles as member
    where member.id = credential.profile_id and member.couple_id = credential.couple_id
  ) then
    raise exception using errcode = '28000', message = 'invalid_widget_credential';
  end if;

  return query
  select credential.profile_id, credential.couple_id, state.payload, state.light, state.dark,
    state.updated_by, state.updated_at
  from (select 1) as one
  left join public.widget_board_state as state
    on state.couple_id = credential.couple_id and state.kind = p_kind;
end;
$function$;

comment on function public.widget_board_read_internal(text, text) is
  'Widget in tempo reale (03/12/2026): what the widget of this device credential shows for the couple''s lavagna or post-it.';

revoke all on function public.widget_board_read_internal(text, text) from public, anon, authenticated, service_role;
grant execute on function public.widget_board_read_internal(text, text) to service_role;
