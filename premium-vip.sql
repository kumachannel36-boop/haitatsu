begin;
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
create table if not exists public.delivery_vip_invites (
 code_hash bytea primary key,
 expires_at timestamptz not null,
 max_uses integer not null check(max_uses between 1 and 1000),
 uses integer not null default 0 check(uses>=0 and uses<=max_uses),
 revoked boolean not null default false
);
alter table public.delivery_vip_invites enable row level security;
revoke all on public.delivery_vip_invites from public, anon, authenticated;
create or replace function public.redeem_delivery_vip(p_code text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); h bytea; 
begin
 if uid is null or p_code is null or length(p_code)<>64 or p_code !~ '^[0-9a-f]{64}$' then return false; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(uid::text,0));
 if exists(select 1 from public.delivery_memberships where user_id=uid and lifetime_vip) then return true; end if;
 h := extensions.digest(p_code,'sha256');
 update public.delivery_vip_invites set uses=uses+1 where code_hash=h and not revoked and expires_at>now() and uses<max_uses;
 if not found then return false; end if;
 insert into public.delivery_memberships(user_id,lifetime_vip) values(uid,true)
 on conflict(user_id) do update set lifetime_vip=true,updated_at=now();
 return true;
end $$;
revoke all on function public.redeem_delivery_vip(text) from public,anon,authenticated;
grant execute on function public.redeem_delivery_vip(text) to authenticated;
commit;