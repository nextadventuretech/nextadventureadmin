begin;

create or replace function nexa_private.sync_customer_directory(p_source text,p_phone text,p_name text,p_profile jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  normalized text := nexa_private.directory_phone(p_phone);
  display_name text := nullif(btrim(p_name),'');
  fields jsonb;
  directory_id uuid;
begin
  if normalized is null then
    delete from nexa_private.customer_directory_sources where source_key=p_source;
    return;
  end if;
  if display_name ~* '^khách( [0-9]+)?$' then display_name:=null; end if;
  select coalesce(jsonb_object_agg(key,value),'{}') into fields
    from jsonb_each(case when jsonb_typeof(p_profile)='object' then p_profile else '{}' end)
    where key in ('dob','gender','identity','address','email') and jsonb_typeof(value)='string'
      and length(btrim(value #>> '{}')) between 1 and 500;
  insert into public.nexa_customer_directory(phone,full_name,profile)
    values(normalized,left(display_name,120),fields)
    on conflict(phone) do update set full_name=coalesce(excluded.full_name,nexa_customer_directory.full_name),
      profile=nexa_customer_directory.profile||excluded.profile
    returning id into directory_id;
  insert into nexa_private.customer_directory_sources(source_key,customer_id) values(p_source,directory_id)
    on conflict(source_key) do update set customer_id=excluded.customer_id
    where customer_directory_sources.customer_id is distinct from excluded.customer_id;
end;
$$;

with candidates as (
  select links.customer_id, o.created_at, links.source_key, guest.value->'profile'->>'identity' as identity
  from public.nexa_orders o
  cross join lateral jsonb_array_elements(coalesce(o.legacy_detail->'guests','[]')) guest
  join nexa_private.customer_directory_sources links
    on links.source_key='legacy:'||o.id::text||':'||(guest.value->>'id')
  union all
  select links.customer_id, o.created_at, links.source_key, w.state->'bookingForms'->b.id::text->'profile'->>'identity'
  from public.nexa_bookings b join public.nexa_orders o on o.id=b.order_id
  join nexa_private.customer_directory_sources links on links.source_key='booking:'||b.id::text
  cross join public.nexa_workspace_state w where w.id=1
), newest as (
  select distinct on (customer_id) customer_id, identity
  from candidates
  where nullif(btrim(identity),'') is not null and length(identity)<=40 and identity not like '****%'
  order by customer_id, created_at desc, source_key
)
update public.nexa_customer_directory c set profile=c.profile||jsonb_build_object('identity',newest.identity)
from newest where newest.customer_id=c.id and not c.profile ? 'identity';

create function public.nexa_update_customer_details(p_id uuid,p_expected_name text,p_expected_phone text,
  p_name text,p_phone text,p_expected_profile jsonb,p_profile jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  original jsonb;
  updated jsonb;
begin
  perform 1 from public.nexa_workspace_state where id=1 for update;
  select profile into original from public.nexa_customer_directory where id=p_id for update;
  if not found then return null; end if;
  if original is distinct from p_expected_profile then
    raise exception 'Customer profile changed' using errcode='40001';
  end if;
  if jsonb_typeof(p_profile) is distinct from 'object' or exists(
    select 1 from jsonb_each(p_profile) where key not in ('dob','gender','identity','address','email')
      or jsonb_typeof(value) is distinct from 'string'
  ) then raise exception 'Invalid profile fields' using errcode='22023'; end if;
  updated:=public.nexa_update_customer_directory(p_id,p_expected_name,p_expected_phone,p_name,p_phone);
  if updated is null then return null; end if;
  update public.nexa_customer_directory set profile=profile||p_profile where id=p_id returning profile into original;
  return updated||jsonb_build_object('profile',original);
end;
$$;
revoke all on function public.nexa_update_customer_details(uuid,text,text,text,text,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.nexa_update_customer_details(uuid,text,text,text,text,jsonb,jsonb) to service_role;

create function public.nexa_tracking_prefill_customer(p_order uuid,p_departure uuid,p_phone text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  attempts integer;
begin
  if not exists(select 1 from public.nexa_orders where id=p_order and departure_id=p_departure) then
    return '{}'::jsonb;
  end if;
  insert into nexa_private.tracking_profile_attempts(order_id,slot,window_ends,failures)
    values(p_order,0,now()+interval '15 minutes',1)
    on conflict(order_id,slot) do update set
      failures=case when tracking_profile_attempts.window_ends<=now() then 1 else least(9,tracking_profile_attempts.failures+1) end,
      window_ends=case when tracking_profile_attempts.window_ends<=now() then now()+interval '15 minutes' else tracking_profile_attempts.window_ends end
    returning failures into attempts;
  if attempts>8 then return jsonb_build_object('error','limited'); end if;
  return nexa_private.reusable_customer_profile(p_phone);
end;
$$;
revoke all on function public.nexa_tracking_prefill_customer(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.nexa_tracking_prefill_customer(uuid,uuid,text) to service_role;

commit;
