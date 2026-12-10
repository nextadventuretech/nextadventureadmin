begin;

create function public.nexa_submit_tracking_guest(p_order uuid, p_departure uuid, p_submission uuid, p_profile jsonb)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  chosen public.nexa_orders%rowtype;
  workspace jsonb;
  booking_key text;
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
    select g.value->>'id', g.ordinality::integer into booking_key, slot
      from jsonb_array_elements(chosen.legacy_detail->'guests') with ordinality g
      where g.ordinality>1 and nullif(g.value->>'id','') is not null
        and g.value->>'status'='Xác nhận'
        and coalesce(jsonb_typeof(g.value->'profile'),'null')='null' and not g.value ? 'guestLink'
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
    select candidate.id::text, candidate.position::integer into booking_key, slot
    from (
      select b.id,b.status, row_number() over(order by (b.customer_id=chosen.representative_id) desc,b.id) as position
      from public.nexa_bookings b where b.order_id=p_order
    ) candidate
    where candidate.position>1 and candidate.status='confirmed'
      and not coalesce(workspace->'bookingForms','{}') ? candidate.id::text
      and not coalesce(workspace->'documents','{}') ? candidate.id::text
    order by candidate.position limit 1;
    if slot is null then return null; end if;
    update public.nexa_workspace_state set revision=revision+1,
      state=jsonb_set(coalesce(state,'{}'),'{bookingForms}',
        coalesce(state->'bookingForms','{}') || jsonb_build_object(booking_key,
          jsonb_build_object('name',p_profile->>'name','phone',phone,'profile',p_profile)))
      where id=1;
    update public.nexa_orders set edit_version=edit_version+1 where id=p_order;
  end if;
  insert into public.nexa_order_history(order_id,actor_name,action,changes)
    values(p_order,'Khách gửi qua portal','tracking_profile',
      jsonb_build_object('booking',booking_key,'slot',slot,'submission',p_submission));
  return slot;
end;
$$;
revoke all on function public.nexa_submit_tracking_guest(uuid,uuid,uuid,jsonb) from public, anon, authenticated;
grant execute on function public.nexa_submit_tracking_guest(uuid,uuid,uuid,jsonb) to service_role;

commit;
