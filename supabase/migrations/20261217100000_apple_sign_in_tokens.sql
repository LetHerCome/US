-- Accedi con Apple (17/12/2026): Apple's refresh token of each account made or
-- used with «Continua con Apple», so that deleting the account can revoke it at
-- Apple (App Store 5.1.1(v), TN3194). Written by the Edge function
-- apple-sign-in-token, read and removed by delete-account and
-- account-deletion-worker. Service role only: no client can read it, and the
-- row goes with the Auth user.
create table if not exists public.apple_sign_in_tokens (
  user_id uuid primary key references auth.users(id) on delete cascade,
  refresh_token text not null check (length(refresh_token) between 1 and 4096),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.apple_sign_in_tokens enable row level security;
revoke all on table public.apple_sign_in_tokens from public, anon, authenticated;
grant select, insert, update, delete on table public.apple_sign_in_tokens to service_role;

comment on table public.apple_sign_in_tokens is
  'Apple refresh token per account, service role only; revoked at account deletion (App Store 5.1.1(v)).';
