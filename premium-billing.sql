begin;
create table if not exists public.delivery_billing_accounts (
 user_id uuid primary key references auth.users(id) on delete cascade,
 stripe_customer_id text unique not null,
 stripe_subscription_id text unique,
 updated_at timestamptz not null default now()
);
create table if not exists public.delivery_billing_events (
 event_id text primary key,
 processed_at timestamptz not null default now()
);
alter table public.delivery_billing_accounts enable row level security;
alter table public.delivery_billing_events enable row level security;
revoke all on public.delivery_billing_accounts,public.delivery_billing_events from public,anon,authenticated;
commit;