begin;

create function nexa_private.sync_tracking_link(p_link text,p_profile jsonb)
returns void language sql security definer set search_path='' as $$
  update public.nexa_guest_links
  set profile=p_profile,submitted_at=coalesce(submitted_at,now())
  where id::text=p_link and revoked_at is null;
$$;
revoke all on function nexa_private.sync_tracking_link(text,jsonb) from public;

create or replace function public.nexa_submit_tracking_representative(p_order uuid,p_departure uuid,p_submission uuid,p_profile jsonb)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  chosen public.nexa_orders%rowtype;
  workspace jsonb;
  contact public.nexa_customers%rowtype;
  guest jsonb;
  booking_key text;
  previous jsonb;
  merged jsonb;
  link_id text;
  linked_profile jsonb;
  representative_name text;
  representative_phone text;
begin
  if p_submission is null or jsonb_typeof(p_profile) is distinct from 'object' then
    raise exception 'Invalid tracking profile' using errcode='22023';
  end if;
  select state into workspace from public.nexa_workspace_state where id=1 for update;
  if not found then raise exception 'Workspace unavailable'; end if;
  select * into chosen from public.nexa_orders where id=p_order and departure_id=p_departure for update;
  if not found then return null; end if;
  if exists(select 1 from public.nexa_order_history where order_id=p_order and action='tracking_profile'
    and changes->>'submission'=p_submission::text and changes->>'slot'='1') then return 1; end if;

  if chosen.legacy_code is not null then
    guest:=chosen.legacy_detail->'guests'->0;
    if guest->>'status' is distinct from 'Xác nhận' then return null; end if;
    booking_key:=guest->>'id';
    representative_name:=coalesce(nullif(chosen.legacy_detail->>'rep',''),guest->>'name');
    representative_phone:=nexa_private.directory_phone(coalesce(nullif(chosen.legacy_detail->>'phone',''),guest->>'phone'));
  else
    select * into contact from public.nexa_customers where id=chosen.representative_id;
    select b.id::text into booking_key from public.nexa_bookings b
      where b.order_id=p_order and b.customer_id=contact.id and b.status='confirmed';
    representative_name:=contact.full_name;
    representative_phone:=nexa_private.directory_phone(contact.phone);
  end if;
  if booking_key is null or representative_phone is null or representative_name is null
    or coalesce(workspace->'documents','{}') ? booking_key then return null; end if;
  link_id:=coalesce(guest->'guestLink'->>'id',workspace->'bookingForms'->booking_key->'guestLink'->>'id');
  select profile into linked_profile from public.nexa_guest_links
    where id::text=link_id and revoked_at is null and submitted_at is not null;
  previous := coalesce(workspace->'bookingForms'->booking_key->'profile',guest->'profile','{}');
  if jsonb_typeof(previous) is distinct from 'object' then previous:='{}'; end if;
  previous:=coalesce(linked_profile,'{}') || previous;
  if previous->>'consent'='tracking-v1' then return null; end if;

  -- Preserve previously entered information when inputs are blank, without sending it to the public browser.
  merged:=previous || (select coalesce(jsonb_object_agg(key,value),'{}')
     from jsonb_each(p_profile) where jsonb_typeof(value)='string'
       and nullif(btrim(value #>> '{}'),'') is not null and key not in ('name','phone','consent'))
    || jsonb_build_object('name',representative_name,'phone',representative_phone,'consent','tracking-v1');
  if coalesce(merged->>'dob','') !~ '^\d{4}-\d{2}-\d{2}$'
    or nullif(btrim(merged->>'emergency'),'') is null
    or nexa_private.directory_phone(merged->>'emergencyPhone') is null then
      raise exception 'Missing representative details' using errcode='22023';
  end if;
  if chosen.legacy_code is not null then
    update public.nexa_orders set legacy_detail=jsonb_set(legacy_detail,'{guests,0}', guest ||
      jsonb_build_object('name',representative_name,'phone',representative_phone,'profile',merged)) where id=p_order;
    update public.nexa_workspace_state set revision=revision+1 where id=1;
  else
    update public.nexa_workspace_state set revision=revision+1,
      state=jsonb_set(coalesce(state,'{}'),'{bookingForms}',coalesce(state->'bookingForms','{}') ||
        jsonb_build_object(booking_key,coalesce(state->'bookingForms'->booking_key,'{}') ||
          jsonb_build_object('name',representative_name,'phone',representative_phone,'profile',merged)))
      where id=1;
    update public.nexa_orders set edit_version=edit_version+1 where id=p_order;
  end if;
  perform nexa_private.sync_tracking_link(link_id,merged);
  insert into public.nexa_order_history(order_id,actor_name,action,changes)
    values(p_order,'Người đại diện gửi qua portal','tracking_profile',
      jsonb_build_object('booking',booking_key,'slot',1,'submission',p_submission));
  return 1;
end;
$$;
revoke all on function public.nexa_submit_tracking_representative(uuid,uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.nexa_submit_tracking_representative(uuid,uuid,uuid,jsonb) to service_role;

create or replace function public.nexa_submit_tracking_guest(p_order uuid, p_departure uuid, p_submission uuid, p_profile jsonb)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  chosen public.nexa_orders%rowtype;
  workspace jsonb;
  booking_key text;
  link_id text;
  slot integer;
  phone text := nexa_private.directory_phone(p_profile->>'phone');
begin
  if p_submission is null or jsonb_typeof(p_profile) is distinct from 'object'
    or phone is null or length(coalesce(btrim(p_profile->>'name'),'')) not between 1 and 120 then
    raise exception 'Invalid tracking profile' using errcode = '22023';
  end if;
  p_profile := p_profile || jsonb_build_object('phone',phone,'consent','tracking-v1');
  select state into workspace from public.nexa_workspace_state where id=1 for update;
  if not found then raise exception 'Workspace unavailable'; end if;
  select * into chosen from public.nexa_orders
    where id=p_order and departure_id=p_departure for update;
  if not found then return null; end if;

  select (changes->>'slot')::integer into slot from public.nexa_order_history
    where order_id=p_order and action='tracking_profile' and changes->>'submission'=p_submission::text
    limit 1;
  if found then return slot; end if;

  if chosen.legacy_code is not null then
    select g.value->>'id', g.ordinality::integer, g.value->'guestLink'->>'id' into booking_key, slot, link_id
      from jsonb_array_elements(chosen.legacy_detail->'guests') with ordinality g
      where g.ordinality>1 and nullif(g.value->>'id','') is not null
        and g.value->>'status'='Xác nhận'
        and coalesce(jsonb_typeof(g.value->'profile'),'null')='null'
        and not exists(select 1 from public.nexa_guest_links l where l.id::text=g.value->'guestLink'->>'id'
          and l.revoked_at is null and l.submitted_at is not null)
        and not coalesce(workspace->'bookingForms','{}') ? (g.value->>'id')
        and not coalesce(workspace->'documents','{}') ? (g.value->>'id')
      order by g.ordinality limit 1;
    if slot is null then return null; end if;
    update public.nexa_orders
      set legacy_detail=jsonb_set(legacy_detail,array['guests',(slot-1)::text],
        (legacy_detail->'guests'->(slot-1)) || jsonb_build_object(
          'name',p_profile->>'name','phone',phone,'profile',p_profile))
      where id=p_order;
    update public.nexa_workspace_state set revision=revision+1 where id=1;
  else
    select candidate.id::text, candidate.position::integer, workspace->'bookingForms'->candidate.id::text->'guestLink'->>'id' into booking_key, slot, link_id
    from (
      select b.id,b.status, row_number() over(order by (b.customer_id=chosen.representative_id) desc,b.id) as position
      from public.nexa_bookings b where b.order_id=p_order
    ) candidate
    where candidate.position>1 and candidate.status='confirmed'
      and coalesce(jsonb_typeof(workspace->'bookingForms'->candidate.id::text->'profile'),'null')='null'
      and not exists(select 1 from public.nexa_guest_links l
        where l.id::text=workspace->'bookingForms'->candidate.id::text->'guestLink'->>'id'
          and l.revoked_at is null and l.submitted_at is not null)
      and not coalesce(workspace->'documents','{}') ? candidate.id::text
    order by candidate.position limit 1;
    if slot is null then return null; end if;
    update public.nexa_workspace_state set revision=revision+1,
      state=jsonb_set(coalesce(state,'{}'),'{bookingForms}',
        coalesce(state->'bookingForms','{}') || jsonb_build_object(booking_key,
          coalesce(state->'bookingForms'->booking_key,'{}') || jsonb_build_object('name',p_profile->>'name','phone',phone,'profile',p_profile)))
      where id=1;
    update public.nexa_orders set edit_version=edit_version+1 where id=p_order;
  end if;
  perform nexa_private.sync_tracking_link(link_id,p_profile);
  insert into public.nexa_order_history(order_id,actor_name,action,changes)
    values(p_order,'Khách gửi qua portal','tracking_profile',
      jsonb_build_object('booking',booking_key,'slot',slot,'submission',p_submission));
  return slot;
end;
$$;
revoke all on function public.nexa_submit_tracking_guest(uuid,uuid,uuid,jsonb) from public, anon, authenticated;
grant execute on function public.nexa_submit_tracking_guest(uuid,uuid,uuid,jsonb) to service_role;


create function public.nexa_save_internal_guest_profile(
  p_order text,p_booking text,p_revision bigint,p_profile jsonb,p_actor uuid,p_actor_name text,p_actor_email text
) returns boolean language plpgsql security definer set search_path='' as $$
declare
  workspace jsonb;
  current_revision bigint;
  chosen public.nexa_orders%rowtype;
  guest jsonb;
  slot integer;
  active boolean;
  baseline jsonb;
  merged jsonb;
  old_link text;
begin
  if jsonb_typeof(p_profile) is distinct from 'object' or p_actor is null then return false; end if;
  select state,revision into workspace,current_revision from public.nexa_workspace_state where id=1 for update;
  if not found or current_revision is distinct from p_revision then raise exception 'Workspace changed' using errcode='40001'; end if;
  if p_order ~ '^NX-ORD-[0-9]+$' then
    select * into chosen from public.nexa_orders where legacy_code=p_order for update;
  elsif p_order ~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then
    select * into chosen from public.nexa_orders where id=p_order::uuid and legacy_code is null for update;
  end if;
  if chosen.id is null or coalesce(workspace->'documents','{}') ? p_booking then return false; end if;
  if chosen.legacy_code is not null then
    select g.value,g.ordinality::integer,g.value->>'status'='Xác nhận' into guest,slot,active
      from jsonb_array_elements(chosen.legacy_detail->'guests') with ordinality g where g.value->>'id'=p_booking;
  else
    select b.status='confirmed' into active from public.nexa_bookings b
      where b.order_id=chosen.id and b.id::text=p_booking;
  end if;
  if active is distinct from true then return false; end if;

  baseline:=coalesce(nullif(guest->'profile','null'),nullif(workspace->'bookingForms'->p_booking->'profile','null'),'{}');
  if jsonb_typeof(baseline) is distinct from 'object' then baseline:='{}'; end if;
  merged:=baseline || p_profile;
  old_link:=coalesce(guest->'guestLink'->>'id',workspace->'bookingForms'->p_booking->'guestLink'->>'id');
  if slot is not null then
    update public.nexa_orders set legacy_detail=jsonb_set(legacy_detail,array['guests',(slot-1)::text],
      guest || jsonb_build_object('name',merged->>'name','phone',merged->>'phone','profile',merged))
      where id=chosen.id;
    update public.nexa_workspace_state set revision=revision+1 where id=1;
  else
    update public.nexa_workspace_state set revision=revision+1,
      state=jsonb_set(coalesce(state,'{}'),'{bookingForms}',coalesce(state->'bookingForms','{}') ||
        jsonb_build_object(p_booking,coalesce(state->'bookingForms'->p_booking,'{}') ||
          jsonb_build_object('name',merged->>'name','phone',merged->>'phone','profile',merged)))
      where id=1;
    update public.nexa_orders set edit_version=edit_version+1 where id=chosen.id;
  end if;
  -- Preserve any previous private submission and close pending legacy links for the saved slot.
  update public.nexa_guest_links set revoked_at=now()
    where id::text=old_link and revoked_at is null and submitted_at is null;
  insert into public.nexa_order_history(order_id,actor_id,actor_name,actor_email,action,changes)
    values(chosen.id,p_actor,p_actor_name,p_actor_email,'internal_guest_profile',
      jsonb_build_object('booking',p_booking,'slot',slot));
  return true;
end;
$$;
revoke all on function public.nexa_save_internal_guest_profile(text,text,bigint,jsonb,uuid,text,text) from public,anon,authenticated;
grant execute on function public.nexa_save_internal_guest_profile(text,text,bigint,jsonb,uuid,text,text) to service_role;

commit;
