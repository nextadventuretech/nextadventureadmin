begin;

create function nexa_private.move_order_tour(
  p_order uuid, p_tour text, p_date date, p_services jsonb, p_workspace jsonb
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  original public.nexa_orders%rowtype;
  departure public.nexa_departures%rowtype;
  rate public.nexa_tour_prices%rowtype;
  guests jsonb;
  guest jsonb;
  updated jsonb := '[]';
  changes jsonb := '[]';
  service_key text;
  new_price bigint;
  target uuid;
begin
  select * into strict original from public.nexa_orders where id=p_order for update;
  select * into strict departure from public.nexa_departures where id=original.departure_id;
  if p_tour is null or length(p_tour) not between 1 and 120 or p_date is null or not isfinite(p_date)
    or jsonb_typeof(p_services) is distinct from 'object' then
    raise exception 'Invalid tour, date or service' using errcode='22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('nexa-service:' || p_tour,0));
  select * into rate from public.nexa_tour_prices where tour=p_tour and effective_from<=p_date
    order by effective_from desc limit 1;
  if not found then raise exception 'No confirmed price' using errcode='P0010'; end if;
  if original.legacy_code is not null then
    guests := original.legacy_detail->'guests';
  else
    select coalesce(jsonb_agg(jsonb_build_object('id',b.id,'service',b.service,'price',b.price_vnd,
      'status',case when b.status='confirmed' then 'Xác nhận' else b.status end,
      'paid',coalesce((
        select sum((a->>'amount')::bigint) from jsonb_array_elements(coalesce(p_workspace->'payments','[]')) p
        cross join lateral jsonb_array_elements(coalesce(p->'allocations','[]')) a
        where p->>'order'=p_order::text and a->>'booking'=b.id::text
      ),0)) order by b.id),'[]') into guests from public.nexa_bookings b where b.order_id=p_order;
  end if;
  if jsonb_array_length(guests)=0 or exists (
    select 1 from jsonb_object_keys(p_services) key where not exists (
      select 1 from jsonb_array_elements(guests) g where g->>'id'=key
    )
  ) then raise exception 'Invalid guest' using errcode='22023'; end if;
  for guest in select value from jsonb_array_elements(guests) loop
    service_key := coalesce(nullif(p_services->>(guest->>'id'),''),guest->>'service');
    if p_tour=departure.tour and p_date=departure.departure_date and service_key is not distinct from guest->>'service' then
      updated := updated || jsonb_build_array(guest);
      continue;
    end if;
    if guest->>'status' is distinct from 'Xác nhận' or guest ? 'guestLink'
      or coalesce(p_workspace->'bookingForms'->(guest->>'id'),'{}') ? 'guestLink'
      or coalesce(p_workspace->'documents','{}') ? (guest->>'id') then
      raise exception 'Outstanding guest link, signed document or reservation' using errcode='P0010';
    end if;
    if exists(select 1 from public.nexa_retired_tour_services where tour=p_tour and service=service_key)
      then raise exception 'Service retired' using errcode='P0010'; end if;
    new_price := case service_key when 'base' then rate.base when 'one' then rate.one when 'round' then rate.round
      else case when rate.extra->>service_key ~ '^[0-9]{1,12}$' then (rate.extra->>service_key)::bigint end end;
    if new_price is null or new_price<coalesce((guest->>'paid')::bigint,0)
      then raise exception 'No price or price below amount paid' using errcode='P0010'; end if;
    changes := changes || jsonb_build_array(jsonb_build_object('booking',guest->>'id',
      'service',jsonb_build_array(guest->>'service',service_key),'price',jsonb_build_array(guest->'price',new_price)));
    updated := updated || jsonb_build_array(guest||jsonb_build_object('service',service_key,'price',new_price));
    if original.legacy_code is null then
      update public.nexa_bookings set service=service_key,price_vnd=new_price where id=(guest->>'id')::uuid and order_id=p_order;
    end if;
  end loop;
  if jsonb_array_length(changes)=0 then return null; end if;
  insert into public.nexa_departures(tour,departure_date) values(p_tour,p_date) on conflict do nothing;
  select id into strict target from public.nexa_departures where tour=p_tour and departure_date=p_date;
  if original.legacy_code is not null then
    update public.nexa_orders set departure_id=target,
      total_vnd=(select coalesce(sum((g->>'price')::numeric),0) from jsonb_array_elements(updated) g where g->>'status'='Xác nhận'),
      legacy_detail=legacy_detail||jsonb_build_object('tour',p_tour,'date',p_date,'guests',updated) where id=p_order;
  else
    update public.nexa_orders set departure_id=target,edit_version=edit_version+1 where id=p_order;
  end if;
  return jsonb_build_object('tour',jsonb_build_array(departure.tour,p_tour),'date',jsonb_build_array(departure.departure_date,p_date),'guests',changes);
end;
$$;
revoke all on function nexa_private.move_order_tour(uuid,text,date,jsonb,jsonb) from public;

create function public.nexa_save_order_detail(p_order uuid,p_version bigint,p_contact jsonb,p_itinerary jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  workspace jsonb;
  current_order public.nexa_orders%rowtype;
  trip public.nexa_departures%rowtype;
  prior_contact jsonb;
  change_log jsonb;
  actor_name text;
  actor_email text;
  target_tour text;
  guest_changes jsonb := coalesce(p_contact->'guests','{}');
  guest_row record;
  changes_pending jsonb := '[]';
  name_new text;
  phone_new text;
  guest_customer uuid;
begin
  if not nexa_private.has_module('customer_service') then raise insufficient_privilege; end if;
  if p_contact is null and p_itinerary is null then raise exception 'No changes' using errcode='22023'; end if;
  if (p_contact is not null and jsonb_typeof(p_contact)<>'object')
    or (p_itinerary is not null and jsonb_typeof(p_itinerary)<>'object') then
    raise exception 'Invalid order details' using errcode='22023';
  end if;
  select coalesce(state,'{}') into strict workspace from public.nexa_workspace_state where id=1 for update;
  select * into current_order from public.nexa_orders where id=p_order for update;
  if not found or p_version is null then raise exception 'Order not found' using errcode='22023'; end if;
  if current_order.edit_version<>p_version then raise exception 'Order modified' using errcode='40001'; end if;
  select raw_user_meta_data->>'full_name',email into actor_name,actor_email from auth.users where id=auth.uid();
  if p_itinerary is not null then
    select * into strict trip from public.nexa_departures where id=current_order.departure_id;
    target_tour := coalesce(nullif(btrim(p_itinerary->>'tour'),''),trip.tour);
    change_log := nexa_private.move_order_tour(p_order,target_tour,(p_itinerary->>'date')::date,
      coalesce(p_itinerary->'services','{}'),workspace);
    if change_log is not null then
      update public.nexa_workspace_state set revision=revision+1 where id=1;
      insert into public.nexa_order_history(order_id,actor_id,actor_name,actor_email,action,changes)
        values(p_order,auth.uid(),actor_name,actor_email,'itinerary',change_log);
    end if;
  end if;
  if p_contact ? 'name' then
    prior_contact := public.nexa_order_edit_details(p_order);
    perform public.nexa_update_order_contact(p_order,(prior_contact->>'version')::bigint,
      p_contact->>'name',p_contact->>'phone',p_contact->>'source');
    insert into public.nexa_order_history(order_id,actor_id,actor_name,actor_email,action,changes)
      values(p_order,auth.uid(),actor_name,actor_email,'contact',jsonb_build_object('fields',(
        select coalesce(jsonb_agg(key),'[]') from unnest(array['name','phone','source']) key
        where prior_contact->>key is distinct from (public.nexa_order_edit_details(p_order)->>key)
      )));
  end if;
  if jsonb_typeof(guest_changes) is distinct from 'object' then
    raise exception 'Invalid guest changes' using errcode='22023';
  end if;
  for guest_row in select key, value from jsonb_each(guest_changes) loop
    name_new := btrim(guest_row.value->>'name');
    phone_new := nullif(regexp_replace(guest_row.value->>'phone','[[:space:]().-]','','g'),'');
    if name_new is null or length(name_new) not between 1 and 120
      or (phone_new is not null and phone_new !~ '^[+]?[0-9]{8,15}$')
      or coalesce(workspace->'documents','{}') ? guest_row.key then
      raise exception 'Invalid or signed guest profile' using errcode='22023';
    end if;
    if current_order.legacy_code is not null then
      update public.nexa_orders set legacy_detail=legacy_detail || jsonb_build_object('guests',(
        select jsonb_agg(case when g->>'id'=guest_row.key then g||jsonb_build_object('name',name_new,'phone',phone_new,
          'profile', case when jsonb_typeof(g->'profile')='object' then g->'profile'||jsonb_build_object('name',name_new,'phone',phone_new) else g->'profile' end)
          else g end order by pos)
        from jsonb_array_elements(legacy_detail->'guests') with ordinality items(g,pos)
      )) where id=p_order and exists(select 1 from jsonb_array_elements(legacy_detail->'guests') g
        where g->>'id'=guest_row.key and g->>'status'='Xác nhận');
    else
      select customer_id into guest_customer from public.nexa_bookings
        where id=guest_row.key::uuid and order_id=p_order and status='confirmed' for update;
      if found then
        if exists(select 1 from public.nexa_orders where representative_id=guest_customer)
          or exists(select 1 from public.nexa_bookings where customer_id=guest_customer and id<>guest_row.key::uuid) then
          insert into public.nexa_customers(full_name,phone) values(name_new,phone_new) returning id into guest_customer;
          update public.nexa_bookings set customer_id=guest_customer where id=guest_row.key::uuid;
        else
          update public.nexa_customers set full_name=name_new,phone=phone_new where id=guest_customer;
        end if;
        update public.nexa_orders set edit_version=edit_version+1 where id=p_order;
        if jsonb_typeof(workspace->'bookingForms'->guest_row.key)='object' then
          update public.nexa_workspace_state set state=jsonb_set(state,array['bookingForms',guest_row.key],
            (state->'bookingForms'->guest_row.key)||jsonb_build_object('name',name_new,'phone',phone_new,
              'profile',case when jsonb_typeof(state->'bookingForms'->guest_row.key->'profile')='object'
                then state->'bookingForms'->guest_row.key->'profile'||jsonb_build_object('name',name_new,'phone',phone_new)
                else state->'bookingForms'->guest_row.key->'profile' end)),revision=revision+1 where id=1;
        end if;
      end if;
    end if;
    if not found then raise exception 'Guest not found or inactive' using errcode='22023'; end if;
    changes_pending:=changes_pending||jsonb_build_array(jsonb_build_object('booking',guest_row.key,'name',name_new));
  end loop;
  if jsonb_array_length(changes_pending)>0 then
    update public.nexa_workspace_state set revision=revision+1 where id=1;
    insert into public.nexa_order_history(order_id,actor_id,actor_name,actor_email,action,changes)
      values(p_order,auth.uid(),actor_name,actor_email,'guest',jsonb_build_object('guestContacts',changes_pending));
  end if;
  return public.nexa_order_changes(p_order);
end;
$$;
revoke all on function public.nexa_save_order_detail(uuid,bigint,jsonb,jsonb) from public, anon;
grant execute on function public.nexa_save_order_detail(uuid,bigint,jsonb,jsonb) to authenticated;

create function public.nexa_order_detail_contacts(p_order uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('representative',public.nexa_order_edit_details(p_order),'phones',
    case when o.legacy_code is not null then (
      select jsonb_object_agg(g->>'id',coalesce(g->>'phone',g->'profile'->>'phone'))
      from jsonb_array_elements(o.legacy_detail->'guests') g
    ) else (
      select jsonb_object_agg(b.id,c.phone) from public.nexa_bookings b
      join public.nexa_customers c on c.id=b.customer_id where b.order_id=o.id
    ) end)
  from public.nexa_orders o where o.id=p_order and nexa_private.has_module('customer_service');
$$;
revoke all on function public.nexa_order_detail_contacts(uuid) from public, anon;
grant execute on function public.nexa_order_detail_contacts(uuid) to authenticated;

commit;
