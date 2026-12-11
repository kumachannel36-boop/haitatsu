begin;
create table if not exists public.delivery_memberships (
 user_id uuid primary key references auth.users(id) on delete cascade,
 plan text not null default 'free' check(plan in ('free','general','pro','premium','corporate')),
 lifetime_vip boolean not null default false,
 valid_until timestamptz,
 updated_at timestamptz not null default now()
);
alter table public.delivery_memberships enable row level security;
alter table public.delivery_memberships force row level security;
revoke all on public.delivery_memberships from anon, authenticated;
grant select on public.delivery_memberships to authenticated;
drop policy if exists membership_read_own on public.delivery_memberships;
create policy membership_read_own on public.delivery_memberships for select to authenticated using ((select auth.uid())=user_id);
commit;