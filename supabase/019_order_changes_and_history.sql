begin;

create table public.nexa_order_history (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.nexa_orders(id) on delete cascade,
  actor_id uuid references auth.users(id) on delete set null,
  actor_name text,
  actor_email text,
  action text not null,
  changes jsonb not null,
  at timestamptz not null default now()
);
create index nexa_order_history_order_idx on public.nexa_order_history(order_id, id desc);
alter table public.nexa_order_history enable row level security;
revoke all on public.nexa_order_history from public, anon, authenticated;

create function public.nexa_order_changes(p_order uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', o.id, 'code', coalesce(o.legacy_code, o.id::text), 'version', o.edit_version,
    'tour', d.tour, 'date', d.departure_date,
    'canChange', nexa_private.has_module('customer_service'),
    'canRefund', nexa_private.has_module('accounting') or nexa_private.has_module('customers'),
    'services', coalesce((
      select jsonb_agg(service order by service) from (
        select unnest(array['base','one','round']) as service
        union
        select jsonb_object_keys(p.extra) from public.nexa_tour_prices p where p.tour=d.tour
      ) available where not exists (select 1 from public.nexa_retired_tour_services retired
        where retired.tour=d.tour and retired.service=available.service)
    ),'[]'),
    'guests', case when o.legacy_code is not null then coalesce((
      select jsonb_agg(jsonb_build_object('id', g->>'id', 'name', g->>'name', 'service', g->>'service',
        'price', g->'price', 'active', g->>'status' = 'Xác nhận'))
      from jsonb_array_elements(o.legacy_detail->'guests') g
    ),'[]') else coalesce((
      select jsonb_agg(jsonb_build_object('id', b.id, 'name', c.full_name, 'service', b.service,
        'price', b.price_vnd, 'active', b.status = 'confirmed') order by b.id)
      from public.nexa_bookings b join public.nexa_customers c on c.id = b.customer_id where b.order_id = o.id
    ),'[]') end,
    'credits', case when nexa_private.has_module('accounting') or nexa_private.has_module('customers') then coalesce((
      select jsonb_agg(jsonb_build_object('id', credit->>'id', 'name', credit->>'name',
        'balance', (credit->>'amount')::bigint - (credit->>'used')::bigint - (credit->>'closed')::bigint))
      from jsonb_array_elements(coalesce(w.state->'credits', '[]')) credit
      where credit->>'order' = coalesce(o.legacy_code, o.id::text)
         or credit->>'booking' in (select g->>'id' from jsonb_array_elements(o.legacy_detail->'guests') g)
    ),'[]') else '[]'::jsonb end,
    'history', coalesce((
      select jsonb_agg(to_jsonb(h) order by h.id desc) from (
        select id, actor_name, actor_email, action, changes, at from public.nexa_order_history
        where order_id = o.id order by id desc limit 100
      ) h
    ),'[]')
  )
  from public.nexa_orders o join public.nexa_departures d on d.id = o.departure_id
  cross join public.nexa_workspace_state w
  where o.id = p_order and w.id = 1 and (
    nexa_private.has_module('customer_service') or nexa_private.has_module('operations')
    or nexa_private.has_module('accounting') or nexa_private.has_module('customers')
  )
$$;

create function public.nexa_save_order_change(p_order uuid, p_version bigint, p_action text, p_input jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  order_row public.nexa_orders%rowtype;
  trip public.nexa_departures%rowtype;
  catalog public.nexa_tour_prices%rowtype;
  workspace jsonb;
  order_key text;
  guest jsonb;
  guests jsonb;
  updated_guests jsonb := '[]';
  changes jsonb := '{}'::jsonb;
  affected jsonb := '[]'::jsonb;
  credit jsonb;
  booking_key text := nullif(p_input->>'booking', '');
  service_key text;
  new_date date;
  trip_id uuid;
  price bigint;
  paid bigint;
  amount bigint;
  seq bigint;
  note text := nullif(btrim(p_input->>'note'), '');
  expiry date;
  actor_name text;
  actor_email text;
begin
  if p_action in ('itinerary','reserve') then
    if not nexa_private.has_module('customer_service') then raise insufficient_privilege; end if;
  elsif p_action = 'refund' then
    if not (nexa_private.has_module('accounting') or nexa_private.has_module('customers')) then raise insufficient_privilege; end if;
  else raise exception 'Invalid action' using errcode = '22023'; end if;
  select coalesce(state,'{}') into strict workspace from public.nexa_workspace_state where id = 1 for update;
  select * into order_row from public.nexa_orders where id = p_order for update;
  if not found or p_version is null then raise exception 'Invalid order' using errcode = '22023'; end if;
  if order_row.edit_version <> p_version then raise exception 'Order modified' using errcode = '40001'; end if;
  select * into strict trip from public.nexa_departures where id = order_row.departure_id;
  order_key := coalesce(order_row.legacy_code, p_order::text);
  seq := coalesce((workspace->>'seq')::bigint, 0);
  if order_row.legacy_code is not null then
    guests := order_row.legacy_detail->'guests';
  else
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', b.id, 'name', c.full_name, 'phone', c.phone, 'service', b.service, 'price', b.price_vnd,
      'status', case b.status when 'confirmed' then 'Xác nhận' when 'reserved' then 'Bảo lưu' else 'Đã hủy' end,
      'paid', coalesce((
        select sum((allocation->>'amount')::bigint)
        from jsonb_array_elements(coalesce(workspace->'payments', '[]')) payment
        cross join lateral jsonb_array_elements(coalesce(payment->'allocations','[]')) allocation
        where payment->>'order' = order_key and allocation->>'booking' = b.id::text
      ),0)
    ) order by b.id), '[]') into guests
    from public.nexa_bookings b join public.nexa_customers c on c.id=b.customer_id where b.order_id=p_order;
  end if;

  if p_action = 'itinerary' then
    new_date := (p_input->>'date')::date;
    if new_date is null or not isfinite(new_date) or jsonb_array_length(guests) = 0
      or (booking_key is not null and not exists(select 1 from jsonb_array_elements(guests) g where g->>'id' = booking_key))
    then raise exception 'Invalid departure or booking' using errcode = '22023'; end if;
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('nexa-service:' || trip.tour, 0));
    select * into catalog from public.nexa_tour_prices where tour=trip.tour and effective_from <= new_date
      order by effective_from desc limit 1;
    for guest in select value from jsonb_array_elements(guests) loop
      service_key := case when guest->>'id' = booking_key then nullif(p_input->>'service','') else guest->>'service' end;
      if new_date <> trip.departure_date or service_key is distinct from guest->>'service' then
        if guest->>'status' is distinct from 'Xác nhận' or guest ? 'guestLink'
          or coalesce(workspace->'bookingForms'->(guest->>'id'),'{}') ? 'guestLink'
          or coalesce(workspace->'documents','{}') ? (guest->>'id')
        then raise exception 'Outstanding guest link, signed document or reservation' using errcode = 'P0010'; end if;
        if catalog.tour is null or service_key is null or exists (
          select 1 from public.nexa_retired_tour_services where tour=trip.tour and service=service_key
        ) then raise exception 'No available price' using errcode = 'P0010'; end if;
        price := case service_key when 'base' then catalog.base when 'one' then catalog.one when 'round' then catalog.round
          else case when catalog.extra->>service_key ~ '^[0-9]{1,12}$' then (catalog.extra->>service_key)::bigint end end;
        if price is null or price < coalesce((guest->>'paid')::bigint,0)
          then raise exception 'No price or price below amount paid' using errcode = 'P0010'; end if;
        affected := affected || jsonb_build_array(jsonb_build_object('booking',guest->>'id',
          'service',jsonb_build_array(guest->>'service',service_key),'price',jsonb_build_array(guest->'price',price)));
        guest := guest || jsonb_build_object('service',service_key,'price',price);
        if order_row.legacy_code is null then
          update public.nexa_bookings set service=service_key,price_vnd=price where id=(guest->>'id')::uuid and order_id=p_order;
        end if;
      end if;
      updated_guests := updated_guests || jsonb_build_array(guest);
    end loop;
    if jsonb_array_length(affected)=0 then return public.nexa_order_changes(p_order); end if;
    insert into public.nexa_departures(tour, departure_date) values(trip.tour,new_date) on conflict do nothing;
    select id into strict trip_id from public.nexa_departures where tour=trip.tour and departure_date=new_date;
    if order_row.legacy_code is not null then
      update public.nexa_orders set departure_id=trip_id,
        total_vnd=(select coalesce(sum((g->>'price')::numeric),0) from jsonb_array_elements(updated_guests) g where g->>'status'='Xác nhận'),
        legacy_detail=legacy_detail || jsonb_build_object('date',new_date,'guests',updated_guests) where id=p_order;
    else
      update public.nexa_orders set departure_id=trip_id,edit_version=edit_version+1 where id=p_order;
    end if;
    changes := jsonb_build_object('date',jsonb_build_array(trip.departure_date,new_date),'guests',affected);
  elsif p_action = 'reserve' then
    select g into guest from jsonb_array_elements(guests) g where g->>'id'=booking_key;
    paid := coalesce((guest->>'paid')::bigint,0);
    if note is null or length(note)>500 or paid<=0 or nullif(guest->>'phone','') is null
       or guest->>'status' is distinct from 'Xác nhận' or guest ? 'guestLink'
       or coalesce(workspace->'bookingForms'->booking_key,'{}') ? 'guestLink'
       or coalesce(workspace->'documents','{}') ? booking_key
       or exists(select 1 from jsonb_array_elements(coalesce(workspace->'credits','[]')) c where c->>'booking'=booking_key)
      then raise exception 'Booking unavailable for reserve' using errcode = 'P0010'; end if;
    expiry := nullif(p_input->>'expiry','')::date;
    seq := seq + 1;
    credit := jsonb_build_object('id','BL-'||seq,'booking',booking_key,'order',order_key,'name',guest->>'name',
      'phone',guest->>'phone','amount',paid,'used',0,'closed',0,'expiry',expiry,'note',note);
    workspace := workspace || jsonb_build_object('seq',seq,'credits',coalesce(workspace->'credits','[]') || jsonb_build_array(credit));
    if order_row.legacy_code is not null then
      update public.nexa_orders set guest_count=greatest(0,guest_count-1),total_vnd=greatest(0,total_vnd-(guest->>'price')::numeric),
        legacy_detail=legacy_detail || jsonb_build_object('guests',(
        select jsonb_agg(case when g->>'id'=booking_key then g||'{"status":"Bảo lưu"}' else g end order by pos)
        from jsonb_array_elements(guests) with ordinality items(g,pos)
      )) where id=p_order;
    else
      update public.nexa_bookings set status='reserved' where id=booking_key::uuid and order_id=p_order;
      update public.nexa_orders set edit_version=edit_version+1 where id=p_order;
    end if;
    changes := jsonb_build_object('booking',booking_key,'credit',credit->>'id','amount',paid,'expiry',expiry,'note',note);
  else
    amount := (p_input->>'amount')::bigint;
    select c into credit from jsonb_array_elements(coalesce(workspace->'credits','[]')) c
    where c->>'id'=p_input->>'credit' and (c->>'order'=order_key or
      c->>'booking' in(select g->>'id' from jsonb_array_elements(guests) g));
    if credit is null or note is null or length(note)>500 or amount is null or amount<=0
      or amount>(credit->>'amount')::bigint-(credit->>'used')::bigint-(credit->>'closed')::bigint
      then raise exception 'Refund exceeds available credit' using errcode = 'P0010'; end if;
    seq := seq + 1;
    workspace := workspace || jsonb_build_object('seq',seq,
      'credits',(select jsonb_agg(case when c->>'id'=credit->>'id'
        then c||jsonb_build_object('closed',(c->>'closed')::bigint+amount) else c end order by pos)
        from jsonb_array_elements(workspace->'credits') with ordinality items(c,pos)),
      'refunds',coalesce(workspace->'refunds','[]') || jsonb_build_array(jsonb_build_object(
        'id','RF-'||seq,'credit',credit->>'id','amount',amount,'note',note,'at',now())));
    update public.nexa_orders set edit_version=edit_version+1 where id=p_order;
    changes := jsonb_build_object('credit',credit->>'id','amount',amount,'note',note);
  end if;
  update public.nexa_workspace_state set state=workspace,revision=revision+1 where id=1;
  select raw_user_meta_data->>'full_name',email into actor_name,actor_email from auth.users where id=auth.uid();
  insert into public.nexa_order_history(order_id,actor_id,actor_name,actor_email,action,changes)
    values(p_order,auth.uid(),actor_name,actor_email,p_action,changes);
  return public.nexa_order_changes(p_order);
end;
$$;
revoke all on function public.nexa_order_changes(uuid) from public, anon;
revoke all on function public.nexa_save_order_change(uuid,bigint,text,jsonb) from public, anon;
grant execute on function public.nexa_order_changes(uuid) to authenticated;
grant execute on function public.nexa_save_order_change(uuid,bigint,text,jsonb) to authenticated;

commit;
