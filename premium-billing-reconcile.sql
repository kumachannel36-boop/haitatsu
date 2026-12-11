begin;
alter table public.delivery_billing_accounts add column if not exists reconciled_event_at bigint not null default 0;
create or replace function public.delivery_apply_billing(p_event text,p_customer text,p_subscription text,p_plan text,p_until timestamptz,p_event_at bigint)
returns boolean language plpgsql security definer set search_path='' as $$
declare uid uuid; previous bigint;
begin
if p_plan not in ('free','general','pro','premium','corporate') or p_plan is null then raise exception 'Invalid plan'; end if;
select user_id,reconciled_event_at into uid,previous from public.delivery_billing_accounts where stripe_customer_id=p_customer for update;
if uid is null then raise exception 'Unknown customer'; end if;
if exists(select 1 from public.delivery_billing_events where event_id=p_event) then return false; end if;
if p_event_at<previous then raise exception 'Stale reconciliation; retry required'; end if;
insert into public.delivery_billing_events(event_id) values(p_event);
update public.delivery_billing_accounts set stripe_subscription_id=p_subscription,reconciled_event_at=p_event_at,updated_at=now() where user_id=uid;
insert into public.delivery_memberships(user_id,plan,valid_until) values(uid,p_plan,p_until)
on conflict(user_id) do update set plan=excluded.plan,valid_until=excluded.valid_until,updated_at=now();
return true;
end $$;
revoke all on function public.delivery_apply_billing(text,text,text,text,timestamptz,bigint) from public,anon,authenticated;
grant execute on function public.delivery_apply_billing(text,text,text,text,timestamptz,bigint) to service_role;
commit;