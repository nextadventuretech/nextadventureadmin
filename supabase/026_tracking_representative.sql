begin;

create function public.nexa_submit_tracking_representative(p_order uuid,p_departure uuid,p_submission uuid,p_profile jsonb)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  chosen public.nexa_orders%rowtype;
  workspace jsonb;
  contact public.nexa_customers%rowtype;
  guest jsonb;
  booking_key text;
  previous jsonb;
  merged jsonb;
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
    if guest->>'status' is distinct from 'Xác nhận' or guest ? 'guestLink' then return null; end if;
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
    or coalesce(workspace->'documents','{}') ? booking_key
    or coalesce(workspace->'bookingForms'->booking_key,'{}') ? 'guestLink' then return null; end if;
  previous := coalesce(workspace->'bookingForms'->booking_key->'profile',guest->'profile','{}');
  if jsonb_typeof(previous) is distinct from 'object' then previous:='{}'; end if;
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
  insert into public.nexa_order_history(order_id,actor_name,action,changes)
    values(p_order,'Người đại diện gửi qua portal','tracking_profile',
      jsonb_build_object('booking',booking_key,'slot',1,'submission',p_submission));
  return 1;
end;
$$;
revoke all on function public.nexa_submit_tracking_representative(uuid,uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.nexa_submit_tracking_representative(uuid,uuid,uuid,jsonb) to service_role;

commit;
