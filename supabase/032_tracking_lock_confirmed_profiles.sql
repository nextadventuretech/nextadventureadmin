begin;

create or replace function public.nexa_edit_tracking_slot(
  p_order uuid,p_departure uuid,p_slot integer,p_phone text,p_version text default null,
  p_profile jsonb default null,p_submission uuid default null
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  chosen public.nexa_orders%rowtype;
  guest record;
  attempts nexa_private.tracking_profile_attempts%rowtype;
  normalized text := nexa_private.directory_phone(p_phone);
  merged jsonb;
  workspace jsonb;
  saved_profile jsonb;
  read_only boolean;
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
  select state into workspace from public.nexa_workspace_state where id=1;
  saved_profile:=coalesce(nullif(workspace->'bookingForms'->guest.booking->'profile','null'),
    nullif(chosen.legacy_detail->'guests'->(p_slot-1)->'profile','null'));
  read_only:=guest.signed or coalesce(saved_profile->>'consent'='tracking-v1',false)
    or exists(select 1 from public.nexa_guest_links
      where id::text=guest.link and submitted_at is not null and revoked_at is null);
  if p_profile is null then
    return jsonb_build_object('profile',guest.profile,'version',md5(guest.profile::text),'readOnly',coalesce(read_only,false));
  end if;
  if p_submission is null or jsonb_typeof(p_profile)<>'object'
    or nullif(btrim(p_profile->>'name'),'') is null then return jsonb_build_object('error','invalid'); end if;
  if exists(select 1 from public.nexa_order_history where order_id=p_order and action='tracking_profile'
    and changes->>'submission'=p_submission::text and changes->>'booking'=guest.booking) then
    return jsonb_build_object('slot',p_slot);
  end if;
  if read_only then return jsonb_build_object('error','locked'); end if;
  if p_version is distinct from md5(guest.profile::text) then return jsonb_build_object('error','changed'); end if;
  merged:=guest.profile || p_profile || jsonb_build_object('phone',normalized,'consent','tracking-v1');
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
  previous:=nexa_private.reusable_customer_profile(representative_phone,representative_name)
    || coalesce(linked_profile,'{}') || previous;
  if linked_profile is not null or previous->>'consent'='tracking-v1' then return null; end if;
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

commit;
