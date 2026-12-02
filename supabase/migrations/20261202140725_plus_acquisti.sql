-- US Plus, gli acquisti (founder, 02/12/2026; piano
-- docs/product/2026-12-02-us-plus.md §5.3 e §8, ramo 5).
--
-- * RevenueCat sells through Google Play and the App Store; the Edge Function
--   plus-webhook receives its events and, after reading the customer again
--   from RevenueCat, writes plus_entitlements through
--   public.plus_apply_store_state (service role only).
-- * Each event is kept once by its id (plus_webhook_events): a repeated
--   delivery changes nothing. Only the id, the type, the app user id and the
--   environment are stored: no price, no country, no store receipt.
-- * will_renew: a cancelled subscription keeps Plus until it expires (status
--   stays active); the app says «Scade il» instead of «Si rinnova il».
-- * sandbox: a test purchase (Play licence testers, Apple sandbox). The Edge
--   decides who may use one (all on staging, only the founders' accounts in
--   production).
-- * get_plus_v2() adds will_renew for the payer.
-- Staging first, with the founder's go-ahead. Re-applying changes nothing.

alter table public.plus_entitlements drop constraint if exists plus_entitlements_source_check;
alter table public.plus_entitlements add constraint plus_entitlements_source_check
  check (source in ('play', 'app_store', 'beta', 'manuale'));
alter table public.plus_entitlements add column if not exists will_renew boolean not null default true;
alter table public.plus_entitlements add column if not exists sandbox boolean not null default false;

create table if not exists public.plus_webhook_events (
  id text primary key check (char_length(id) between 1 and 200),
  type text not null check (char_length(type) between 1 and 60),
  app_user_id text check (app_user_id is null or char_length(app_user_id) <= 200),
  environment text check (environment is null or environment in ('PRODUCTION', 'SANDBOX')),
  received_at timestamptz not null default now(),
  processed_at timestamptz
);
alter table public.plus_webhook_events enable row level security;
revoke all on table public.plus_webhook_events from public, anon, authenticated;
grant select on table public.plus_webhook_events to service_role;
create index if not exists plus_webhook_events_received_idx on public.plus_webhook_events (received_at);

-- A new event (or one whose processing failed before) answers true; a
-- delivery already processed answers false.
create or replace function public.plus_webhook_claim(p_id text, p_type text, p_user text, p_env text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.plus_webhook_events (id, type, app_user_id, environment)
  values (p_id, p_type, p_user, case when p_env in ('PRODUCTION', 'SANDBOX') then p_env end)
  on conflict (id) do nothing;
  return exists (select 1 from public.plus_webhook_events e where e.id = p_id and e.processed_at is null);
end;
$$;
revoke all on function public.plus_webhook_claim(text, text, text, text) from public, anon, authenticated, service_role;
grant execute on function public.plus_webhook_claim(text, text, text, text) to service_role;

create or replace function public.plus_webhook_done(p_id text)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.plus_webhook_events set processed_at = pg_catalog.now() where id = p_id and processed_at is null;
$$;
revoke all on function public.plus_webhook_done(text) from public, anon, authenticated, service_role;
grant execute on function public.plus_webhook_done(text) to service_role;

-- The state RevenueCat reports for one person on one store, written as it is
-- now. Never touches the beta / manual entitlements.
create or replace function public.plus_apply_store_state(
  p_user uuid, p_source text, p_product text, p_status text,
  p_expires timestamptz, p_will_renew boolean, p_sandbox boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_source not in ('play', 'app_store') then
    raise exception using errcode = '22023', message = 'store source required';
  end if;
  if p_status not in ('active', 'grace', 'expired', 'canceled', 'refunded') then
    raise exception using errcode = '22023', message = 'invalid plus status';
  end if;
  if not exists (select 1 from auth.users u where u.id = p_user) then
    raise exception using errcode = '22023', message = 'unknown user';
  end if;
  insert into public.plus_entitlements (user_id, source, product, status, expires_at, will_renew, sandbox, last_event_at, updated_at)
  values (p_user, p_source, coalesce(nullif(p_product, ''), 'us_plus'), p_status, p_expires,
          coalesce(p_will_renew, false), coalesce(p_sandbox, false), pg_catalog.now(), pg_catalog.now())
  on conflict (user_id, source) do update set
    product = excluded.product, status = excluded.status, expires_at = excluded.expires_at,
    will_renew = excluded.will_renew, sandbox = excluded.sandbox,
    last_event_at = excluded.last_event_at, updated_at = excluded.updated_at;
end;
$$;
revoke all on function public.plus_apply_store_state(uuid, text, text, text, timestamptz, boolean, boolean) from public, anon, authenticated, service_role;
grant execute on function public.plus_apply_store_state(uuid, text, text, text, timestamptz, boolean, boolean) to service_role;

-- get_plus_v2 (plus_quote_nuove) with will_renew for the payer.
create or replace function public.get_plus_v2()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  cid uuid;
  at_time timestamptz := private.game_v2_clock();
  has_plus boolean;
  payer_id uuid;
  payer_name text;
  payer_source text;
  payer_status text;
  payer_expires timestamptz;
  payer_renews boolean;
  gioca jsonb;
  today date := private.play_us_today();
  pu_used integer;
  board_used integer;
  limits jsonb := private.plus_quota_limits();
  details jsonb := '{}'::jsonb;
begin
  if uid is null then raise exception using errcode = '42501', message = 'authentication required'; end if;
  select p.couple_id into cid from public.profiles p where p.id = uid;
  if cid is null then raise exception using errcode = '42501', message = 'not a couple member'; end if;

  has_plus := coalesce(private.couple_has_plus(cid, at_time), false);
  -- Who pays: the caller first when both do, then the longest entitlement.
  select e.user_id, p.display_name, e.source, e.status, e.expires_at, e.will_renew
    into payer_id, payer_name, payer_source, payer_status, payer_expires, payer_renews
  from public.plus_entitlements e
  join public.profiles p on p.id = e.user_id
  where p.couple_id = cid and e.status in ('active', 'grace')
    and (e.expires_at is null or e.expires_at > at_time)
  order by (e.user_id = uid) desc, e.expires_at desc nulls first, p.display_name
  limit 1;
  if payer_id = uid then
    details := jsonb_build_object('source', payer_source, 'status', payer_status, 'expires_at', payer_expires,
      'will_renew', payer_renews);
  end if;

  gioca := private.game_v2_week_usage(cid, at_time);
  select count(*)::integer into pu_used from public.play_us_sessions s
  where s.couple_id = cid and s.day = today and s.spent;
  select count(*)::integer into board_used from public.us_bacheca_pins b where b.couple_id = cid;

  return jsonb_build_object(
    'active', has_plus,
    'by', payer_name,
    'mine', coalesce(payer_id = uid, false),
    'sale', private.plus_sale(),
    'quotas_on', private.plus_quotas_on(),
    -- limit null: «senza limite» for the app (the server keeps its cap).
    'quotas', jsonb_build_object(
      'gioca', jsonb_build_object('used', (gioca->>'day_used')::integer,
        'limit', case when has_plus then null else (gioca->>'limit')::integer end,
        'resets_on', gioca->>'resets_on'),
      'play_us', jsonb_build_object('used', pu_used, 'limit', private.play_us_daily_limit(cid),
        'resets_on', today + 1),
      'bacheca', jsonb_build_object('used', board_used,
        'limit', case when has_plus then null else private.us_bacheca_limit(cid) end),
      'lasciato', jsonb_build_object('used', private.plus_left_media_used(uid, pg_catalog.now()),
        'limit', case when has_plus then null else (limits->>'lasciato')::integer end,
        'resets_on', (private.plus_month_start(pg_catalog.now()) + interval '1 month')::date),
      'foto', jsonb_build_object('used', private.plus_photos_used(cid),
        'limit', case when has_plus then null else (limits->>'foto')::integer end))
  ) || details;
end;
$$;
revoke all on function public.get_plus_v2() from public, anon, authenticated, service_role;
grant execute on function public.get_plus_v2() to authenticated;
