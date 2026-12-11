-- Review and run in Supabase SQL Editor before enabling client sync.
begin;
create table if not exists public.delivery_premium_snapshots (
 user_id uuid primary key references auth.users(id) on delete cascade,
 encrypted_payload text not null check (octet_length(encrypted_payload) <= 8000000),
 revision bigint not null default 1 check (revision > 0),
 updated_at timestamptz not null default now()
);
alter table public.delivery_premium_snapshots enable row level security;
alter table public.delivery_premium_snapshots force row level security;
revoke all on public.delivery_premium_snapshots from anon, authenticated;
grant select, insert, update, delete on public.delivery_premium_snapshots to authenticated;
drop policy if exists premium_own_snapshot on public.delivery_premium_snapshots;
create policy premium_own_snapshot on public.delivery_premium_snapshots for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
commit;
