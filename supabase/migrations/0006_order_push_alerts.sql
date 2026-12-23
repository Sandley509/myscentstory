-- =============================================================================
-- 0006: push notifications to staff phones when a new order comes in.
-- Safe to run more than once.
-- =============================================================================

-- One row per device a staff member turned alerts on for. The browser gives us
-- the endpoint and keys; there is nothing personal in here beyond who it
-- belongs to and a label so you can tell your phone from your laptop.
create table if not exists public.push_subscriptions (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  endpoint   text not null unique,
  p256dh     text not null,
  auth       text not null,
  label      text,
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);
create index if not exists push_subscriptions_user_idx on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;

-- A staff member sees and removes only their own devices.
drop policy if exists own_rows on public.push_subscriptions;
create policy own_rows on public.push_subscriptions for all to authenticated
  using (public.is_staff() and user_id = auth.uid())
  with check (public.is_staff() and user_id = auth.uid());

-- So an order is announced once, however many times the webhook is delivered.
alter table public.orders add column if not exists staff_notified_at timestamptz;
