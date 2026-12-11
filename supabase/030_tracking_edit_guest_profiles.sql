begin;

create table nexa_private.tracking_profile_attempts (
  order_id uuid not null references public.nexa_orders(id) on delete cascade,
  slot integer not null,
  window_ends timestamptz not null,
  failures integer not null default 0,
  primary key (order_id, slot)
);
alter table nexa_private.tracking_profile_attempts enable row level security;

create function nexa_private.tracking_filled_slots(p_order uuid,p_departure uuid)
returns table(slot integer,booking text,active boolean,profile jsonb,link text,signed boolean)
language sql stable set search_path='' as $$
  with source as (
    select o.*,coalesce(w.state,'{}'::jsonb) as workspace
    from public.nexa_orders o cross join public.nexa_workspace_state w
    where o.id=p_order and o.departure_id=p_departure and w.id=1
  ), candidates as (
    select g.ordinality::integer as slot,g.value->>'id' as booking,
      g.value->>'status'='Xác nhận' as active,g.value->'profile' as legacy_profile,
      g.value->'guestLink'->>'id' as legacy_link,s.workspace
    from source s
    cross join lateral jsonb_array_elements(coalesce(s.legacy_detail->'guests','[]')) with ordinality g
    where s.legacy_code is not null
    union all
    select row_number() over(order by (b.customer_id=s.representative_id) desc,b.id)::integer,
      b.id::text,b.status='confirmed',null,null,s.workspace
    from source s join public.nexa_bookings b on b.order_id=s.id where s.legacy_code is null
  ), filled as (
    select c.*, coalesce(c.legacy_link,c.workspace->'bookingForms'->c.booking->'guestLink'->>'id') as link,
      coalesce(nullif(c.workspace->'bookingForms'->c.booking->'profile','null'),
        nullif(c.legacy_profile,'null'),l.profile) as profile
    from candidates c left join public.nexa_guest_links l
      on l.id::text=coalesce(c.legacy_link,c.workspace->'bookingForms'->c.booking->'guestLink'->>'id')
      and l.submitted_at is not null and l.revoked_at is null
  )
  select f.slot,f.booking,f.active,f.profile,f.link,coalesce(f.workspace->'documents','{}') ? f.booking
  from filled f
  where f.active and jsonb_typeof(f.profile)='object'
    and nullif(btrim(f.profile->>'name'),'') is not null
    and nexa_private.directory_phone(f.profile->>'phone') is not null
$$;
revoke all on function nexa_private.tracking_filled_slots(uuid,uuid) from public;

create function public.nexa_list_tracking_slots(p_order uuid,p_departure uuid)
returns jsonb language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object('slot',s.slot,'name',s.profile->>'name') order by s.slot),'[]')
  from nexa_private.tracking_filled_slots(p_order,p_departure) s
$$;
revoke all on function public.nexa_list_tracking_slots(uuid,uuid) from public,anon,authenticated;
grant execute on function public.nexa_list_tracking_slots(uuid,uuid) to service_role;

create function public.nexa_edit_tracking_slot(
  p_order uuid,p_departure uuid,p_slot integer,p_phone text,p_version text default null,
  p_profile jsonb default null,p_submission uuid default null
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  chosen public.nexa_orders%rowtype;
  guest record;
  attempts nexa_private.tracking_profile_attempts%rowtype;
  normalized text := nexa_private.directory_phone(p_phone);
  merged jsonb;
begin
  if normalized is null or p_slot is null or p_slot<1 then return jsonb_build_object('error','mismatch'); end if;
  -- Lock in the same order as the existing guest-form writers.
  if p_profile is not null then perform 1 from public.nexa_workspace_state where id=1 for update; end if;
  select * into chosen from public.nexa_orders where id=p_order and departure_id=p_departure for update;
  if not found then return jsonb_build_object('error','mismatch'); end if;
  select * into guest from nexa_private.tracking_filled_slots(p_order,p_departure) where slot=p_slot;
  if not found then return jsonb_build_object('error','mismatch'); end if;
  insert into nexa_private.tracking_profile_attempts(order_id,slot,window_ends)
    values(p_order,p_slot,now()+interval '15 minutes')
    on conflict(order_id,slot) do update set
      failures=case when tracking_profile_attempts.window_ends<=now() then 0 else tracking_profile_attempts.failures end,
      window_ends=greatest(tracking_profile_attempts.window_ends,
        case when tracking_profile_attempts.window_ends<=now() then now()+interval '15 minutes' else now() end)
    returning * into attempts;
  if attempts.failures>=8 then return jsonb_build_object('error','limited'); end if;
  if normalized is distinct from nexa_private.directory_phone(guest.profile->>'phone') then
    update nexa_private.tracking_profile_attempts set failures=failures+1 where order_id=p_order and slot=p_slot;
    return jsonb_build_object('error','mismatch');
  end if;
  if guest.signed then return jsonb_build_object('error','signed'); end if;
  if p_profile is null then
    return jsonb_build_object('profile',guest.profile,'version',md5(guest.profile::text));
  end if;
  if p_submission is null or jsonb_typeof(p_profile)<>'object'
    or nullif(btrim(p_profile->>'name'),'') is null then return jsonb_build_object('error','invalid'); end if;
  if exists(select 1 from public.nexa_order_history where order_id=p_order and action='tracking_profile'
    and changes->>'submission'=p_submission::text and changes->>'booking'=guest.booking) then
    return jsonb_build_object('slot',p_slot);
  end if;
  if p_version is distinct from md5(guest.profile::text) then return jsonb_build_object('error','changed'); end if;
  merged:=guest.profile || p_profile || jsonb_build_object('phone',normalized);
  if chosen.legacy_code is not null then
    update public.nexa_orders set legacy_detail=jsonb_set(legacy_detail,array['guests',(p_slot-1)::text],
      (legacy_detail->'guests'->(p_slot-1)) ||
      jsonb_build_object('name',merged->>'name','phone',normalized,'profile',merged))
      where id=p_order;
    update public.nexa_workspace_state set revision=revision+1 where id=1;
  else
    update public.nexa_workspace_state set revision=revision+1,
      state=jsonb_set(coalesce(state,'{}'),'{bookingForms}',coalesce(state->'bookingForms','{}') ||
        jsonb_build_object(guest.booking,coalesce(state->'bookingForms'->guest.booking,'{}') ||
          jsonb_build_object('name',merged->>'name','phone',normalized,'profile',merged)))
      where id=1;
    update public.nexa_orders set edit_version=edit_version+1 where id=p_order;
  end if;
  perform nexa_private.sync_tracking_link(guest.link,merged);
  -- The existing triggers link the updated booking to the directory. Clear optional fields removed in Tracking too.
  update public.nexa_customer_directory set profile=(profile-array['dob','gender','address','email']) ||
    (select coalesce(jsonb_object_agg(key,value),'{}') from jsonb_each(merged)
      where key in ('dob','gender','address','email') and nullif(btrim(value #>> '{}'),'') is not null)
  where phone=normalized;
  insert into public.nexa_order_history(order_id,actor_name,action,changes)
    values(p_order,'Khách cập nhật qua Tracking','tracking_profile',
      jsonb_build_object('booking',guest.booking,'slot',p_slot,'submission',p_submission,'edited',true));
  return jsonb_build_object('slot',p_slot);
end;
$$;
revoke all on function public.nexa_edit_tracking_slot(uuid,uuid,integer,text,text,jsonb,uuid) from public,anon,authenticated;
grant execute on function public.nexa_edit_tracking_slot(uuid,uuid,integer,text,text,jsonb,uuid) to service_role;

commit;
