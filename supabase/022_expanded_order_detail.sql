begin;

alter table public.nexa_orders add column detail_options jsonb not null default '{}';
alter table public.nexa_bookings add column detail_options jsonb not null default '{}';

create or replace function nexa_private.order_guest_payments(p_order uuid)
returns table(booking text, payer text, paid numeric, cash numeric)
language sql stable set search_path = '' as $$
  select g->>'id', g->>'name', coalesce((g->>'paid')::numeric,0), coalesce((g->>'cash')::numeric,(g->>'paid')::numeric,0)
  from public.nexa_orders o cross join lateral jsonb_array_elements(o.legacy_detail->'guests') g
  where o.id=p_order and o.legacy_code is not null and g->>'status'='Xác nhận'
  union all
  select b.id::text, c.full_name, amount.paid, amount.cash
  from public.nexa_orders o join public.nexa_bookings b on b.order_id=o.id
  join public.nexa_customers c on c.id=b.customer_id cross join public.nexa_workspace_state w
  cross join lateral (
    select coalesce(sum((a->>'amount')::numeric),0) as paid,
      coalesce(sum((a->>'amount')::numeric) filter(where p->>'kind' is distinct from 'credit_application'),0) as cash
    from jsonb_array_elements(coalesce(w.state->'payments','[]')) p
    cross join lateral jsonb_array_elements(coalesce(p->'allocations','[]')) a
    where p->>'order'=p_order::text and a->>'booking'=b.id::text
  ) amount
  where o.id=p_order and o.legacy_code is null and w.id=1 and b.status='confirmed';
$$;

create function public.nexa_order_expanded_details(p_order uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('campaign', coalesce(o.legacy_detail->>'campaign',o.detail_options->>'campaign',''),
    'groupDiscount',coalesce(o.legacy_detail->'groupDiscount',o.detail_options->'groupDiscount','0'),
    'guests', case when o.legacy_code is not null then (
      select coalesce(jsonb_object_agg(g->>'id',jsonb_build_object('price',g->'price','deposit',coalesce(g->'deposit','0'),
        'discount',coalesce(g->'discount','0'),'credit',coalesce(g->>'credit',''))),'{}')
      from jsonb_array_elements(o.legacy_detail->'guests') g where g->>'id' is not null
    ) else (
      select coalesce(jsonb_object_agg(b.id,b.detail_options||jsonb_build_object('price',b.price_vnd)),'{}')
      from public.nexa_bookings b where b.order_id=o.id
    ) end,
    'receipts',(select coalesce(jsonb_agg(jsonb_build_object('id',p->>'id','payer',p->>'payer','ref',p->>'ref','amount',p->'amount','at',p->>'at') order by ord desc),'[]')
      from jsonb_array_elements(coalesce(w.state->'payments','[]')) with ordinality items(p,ord)
      where p->>'order'=coalesce(o.legacy_code,o.id::text) and p->>'kind' is distinct from 'credit_application')
  )
  from public.nexa_orders o cross join public.nexa_workspace_state w
  where o.id=p_order and w.id=1 and nexa_private.has_module('customer_service');
$$;
revoke all on function public.nexa_order_expanded_details(uuid) from public, anon;
grant execute on function public.nexa_order_expanded_details(uuid) to authenticated;

create function public.nexa_save_order_expanded(p_order uuid,p_version bigint,p_contact jsonb,p_itinerary jsonb,p_paid jsonb,p_options jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  original public.nexa_orders%rowtype;
  trip public.nexa_departures%rowtype;
  rate public.nexa_tour_prices%rowtype;
  workspace jsonb;
  result jsonb;
  old_group numeric;
  new_group numeric;
  campaign text;
  before_campaign text;
  guest jsonb;
  guest_id text;
  config jsonb;
  proposed jsonb;
  people jsonb := '[]';
  adjustments jsonb;
  updates jsonb := '[]';
  history jsonb := '{}';
  receipt jsonb;
  receipts jsonb;
  customer uuid;
  customer_name text;
  phone text;
  guest_service text;
  base_price numeric;
  price numeric;
  deposit bigint;
  discount bigint;
  credit_key text;
  previous_credit text;
  applied bigint;
  previous_applied bigint;
  credit jsonb;
  net_paid numeric;
  cash_paid numeric;
  new_paid numeric;
  sequence_number bigint;
  sign integer;
  was_added boolean;
  is_active boolean;
  active_count integer := 0;
  actor_name text;
  actor_email text;
begin
  if not nexa_private.has_module('customer_service') then raise insufficient_privilege; end if;
  if jsonb_typeof(p_options) is distinct from 'object'
    or jsonb_typeof(coalesce(p_options->'guests','{}')) <> 'object'
    or jsonb_typeof(coalesce(p_options->'add','[]')) <> 'array'
    or jsonb_typeof(coalesce(p_options->'remove','[]')) <> 'array'
    or jsonb_typeof(coalesce(p_options->'receipts','{}')) <> 'object'
    or exists(select 1 from jsonb_array_elements(p_options->'add') g where jsonb_typeof(g)<>'object' or g ? 'id') then
    raise exception 'Invalid detail changes' using errcode='22023';
  end if;
  select state into strict workspace from public.nexa_workspace_state where id=1 for update;
  select * into original from public.nexa_orders where id=p_order for update;
  if not found or p_version is null then raise exception 'Order not found' using errcode='22023'; end if;
  if original.edit_version<>p_version then raise exception 'Order modified' using errcode='40001'; end if;
  before_campaign:=coalesce(original.legacy_detail->>'campaign',original.detail_options->>'campaign','');
  campaign:=coalesce(p_options->>'campaign',before_campaign);
  old_group:=coalesce((original.legacy_detail->>'groupDiscount')::numeric,(original.detail_options->>'groupDiscount')::numeric,0);
  new_group:=coalesce((p_options->>'groupDiscount')::numeric,old_group);
  if length(campaign)>250 or new_group<0 or new_group>100 then
    raise exception 'Invalid campaign or discount' using errcode='22023';
  end if;
  if p_itinerary is not null then
    select * into strict trip from public.nexa_departures where id=original.departure_id;
    if ((p_itinerary->>'tour') is distinct from trip.tour or (p_itinerary->>'date')::date is distinct from trip.departure_date)
      and not coalesce(workspace->'routeSchedules'->(p_itinerary->>'tour') ? (p_itinerary->>'date'),false) then
      raise exception 'Departure is not scheduled' using errcode='P0010';
    end if;
  end if;
  if p_contact is not null or p_itinerary is not null then
    perform public.nexa_save_order_detail(p_order,p_version,p_contact,p_itinerary);
    select * into strict original from public.nexa_orders where id=p_order;
  end if;
  select * into strict trip from public.nexa_departures where id=original.departure_id;
  select * into rate from public.nexa_tour_prices where tour=trip.tour and effective_from<=trip.departure_date order by effective_from desc limit 1;
  if original.legacy_code is not null then
    people:=coalesce(original.legacy_detail->'guests','[]');
  else
    select coalesce(jsonb_agg(b.detail_options||jsonb_build_object('id',b.id,'name',c.full_name,'phone',c.phone,
      'service',b.service,'price',b.price_vnd,'status',case when b.status='confirmed' then 'Xác nhận' else b.status end) order by b.id),'[]')
      into people from public.nexa_bookings b join public.nexa_customers c on c.id=b.customer_id where b.order_id=p_order;
  end if;
  if exists(select key from jsonb_object_keys(coalesce(p_options->'guests','{}')) key
    where not exists(select 1 from jsonb_array_elements(people) g where g->>'id'=key))
    or exists(select key from jsonb_array_elements_text(coalesce(p_options->'remove','[]')) key
    where not exists(select 1 from jsonb_array_elements(people) g where g->>'id'=key)) then
    raise exception 'Guest not found' using errcode='22023';
  end if;

  adjustments:=coalesce(p_paid,'{}');
  sequence_number:=coalesce((workspace->>'seq')::bigint,0);
  for guest in select value from jsonb_array_elements(people||coalesce(p_options->'add','[]')) loop
    was_added:=not (guest ? 'id');
    is_active:=was_added or guest->>'status'='Xác nhận';
    if was_added then
      if original.legacy_code is null then
        guest_id:=gen_random_uuid()::text;
      else
        loop
          sequence_number:=sequence_number+1;
          guest_id:='NX-BK-'||lpad(sequence_number::text,greatest(6,length(sequence_number::text)),'0');
          exit when not exists(select 1 from public.nexa_orders o
            where o.legacy_detail->'guests' @> jsonb_build_array(jsonb_build_object('id',guest_id)));
        end loop;
      end if;
      proposed:=guest;
      guest:=jsonb_build_object('id',guest_id,'name',proposed->>'name','phone',proposed->>'phone','service',proposed->>'service',
        'status','Xác nhận','paid',0,'cash',0);
    else
      guest_id:=guest->>'id';
      proposed:=p_options->'guests'->guest_id;
    end if;
    if coalesce(p_options->'remove','[]') ? guest_id then
      if not is_active or guest ? 'guestLink' or jsonb_typeof(guest->'profile')='object'
        or coalesce(workspace->'bookingForms','{}') ? guest_id
        or coalesce(workspace->'documents','{}') ? guest_id or coalesce((guest->>'paid')::numeric,0)<>0
        or nullif(guest->>'credit','') is not null
        or exists(select 1 from jsonb_array_elements(coalesce(workspace->'payments','[]')) p
          cross join lateral jsonb_array_elements(coalesce(p->'allocations','[]')) a where a->>'booking'=guest_id)
        or exists(select 1 from jsonb_array_elements(coalesce(workspace->'credits','[]')) c where c->>'booking'=guest_id) then
        raise exception 'Guest has payments, forms or credits' using errcode='P0010';
      end if;
      if original.legacy_code is null then update public.nexa_bookings set status='cancelled' where id=guest_id::uuid; end if;
      updates:=updates||jsonb_build_array(jsonb_build_object('booking',guest_id,'name',guest->>'name','removed',true));
      continue;
    end if;
    if is_active then active_count:=active_count+1; end if;
    if not is_active and proposed is not null then raise exception 'Guest inactive' using errcode='P0010'; end if;
    if is_active and (was_added or proposed is not null or new_group<>old_group
      or p_itinerary is not null and (new_group<>0 or coalesce((guest->>'discount')::bigint,0)<>0)) then
      customer_name:=btrim(guest->>'name');
      phone:=nullif(regexp_replace(guest->>'phone','[[:space:]().-]','','g'),'');
      guest_service:=guest->>'service';
      if was_added and (customer_name is null or not length(customer_name) between 1 and 120
        or (phone is not null and phone !~ '^[+]?[0-9]{8,15}$')
        or guest_service is null
        or exists(select 1 from public.nexa_retired_tour_services t where t.tour=trip.tour and t.service=guest_service)) then
        raise exception 'Invalid scheduled guest' using errcode='P0010';
      end if;
      base_price:=case guest_service when 'base' then rate.base when 'one' then rate.one when 'round' then rate.round else (rate.extra->>guest_service)::numeric end;
      discount:=coalesce((proposed->>'discount')::bigint,(guest->>'discount')::bigint,0);
      deposit:=coalesce((proposed->>'deposit')::bigint,(guest->>'deposit')::bigint,0);
      if base_price is null and not coalesce(proposed ? 'price',false)
        and (was_added or new_group<>old_group or proposed ? 'discount') then
        raise exception 'No applicable price' using errcode='P0010';
      end if;
      price:=coalesce((proposed->>'price')::numeric, case when was_added or new_group<>old_group or proposed ? 'discount'
        or p_itinerary is not null and (new_group<>0 or discount<>0)
        then greatest(0,round(base_price*(1-new_group/100)-discount)) else (guest->>'price')::numeric end);
      if (was_added and base_price is null) or price is null or price<>trunc(price) or not price between 0 and 999999999999999
        or discount<0 or not deposit between 0 and price then
        raise exception 'Invalid price, deposit or discount' using errcode='22023';
      end if;
      if coalesce(workspace->'documents','{}') ? guest_id and price is distinct from (guest->>'price')::numeric then
        raise exception 'Signed document' using errcode='P0010';
      end if;
      select paid,cash into net_paid,cash_paid from nexa_private.order_guest_payments(p_order) where booking=guest_id;
      net_paid:=coalesce(net_paid,0);
      cash_paid:=coalesce(cash_paid,0);
      if was_added and coalesce((proposed->>'paid')::bigint,0)>0 then
        adjustments:=adjustments||jsonb_build_object(guest_id,jsonb_build_object('before',0,'amount',(proposed->>'paid')::bigint));
      end if;
      previous_credit:=coalesce(guest->>'credit','');
      credit_key:=coalesce(proposed->>'credit',previous_credit);
      previous_applied:=coalesce((guest->>'applied')::bigint,0);
      applied:=previous_applied;
      if credit_key<>previous_credit then
        for sign in -1..1 by 2 loop
          select value into credit from jsonb_array_elements(coalesce(workspace->'credits','[]'))
            where value->>'id'=case when sign=-1 then previous_credit else credit_key end;
          if sign=-1 then
            if previous_applied=0 then continue; end if;
            if credit is null or coalesce((credit->>'used')::bigint,0)<previous_applied then raise exception 'Invalid previous credit' using errcode='P0010'; end if;
            applied:=previous_applied;
          else
            if credit_key='' then applied:=0; continue; end if;
            if credit is null or phone is null or regexp_replace(phone,'^84(?=[0-9]{9}$)','0') is distinct from
              regexp_replace(regexp_replace(credit->>'phone','[^0-9]','','g'),'^84(?=[0-9]{9}$)','0')
              or coalesce(nullif(credit->>'expiry','')::date,(now() at time zone 'Asia/Ho_Chi_Minh')::date) < (now() at time zone 'Asia/Ho_Chi_Minh')::date
              or (credit->>'amount')::bigint - coalesce((credit->>'used')::bigint,0) - coalesce((credit->>'closed')::bigint,0) <=0 then
              raise exception 'Credit is not available' using errcode='P0010';
            end if;
            applied:=least(greatest(0,price-cash_paid),
              (credit->>'amount')::bigint-coalesce((credit->>'used')::bigint,0)-coalesce((credit->>'closed')::bigint,0));
          end if;
          workspace:=jsonb_set(workspace,'{credits}',(select jsonb_agg(case when c->>'id'=credit->>'id' then c||jsonb_build_object(
            'used',coalesce((c->>'used')::bigint,0)+sign*applied) else c end order by ord)
            from jsonb_array_elements(workspace->'credits') with ordinality credits(c,ord)));
        end loop;
        if adjustments ? guest_id then
          if (adjustments->guest_id->>'before')::numeric is distinct from net_paid then
            raise exception 'Payment modified' using errcode='40001';
          end if;
          adjustments:=jsonb_set(adjustments,array[guest_id,'before'],to_jsonb(net_paid-previous_applied+applied));
        end if;
        if original.legacy_code is null and applied<>previous_applied then
          workspace:=jsonb_set(workspace,'{payments}',coalesce(workspace->'payments','[]')||jsonb_build_array(jsonb_build_object(
            'id',gen_random_uuid(),'order',p_order,'payer',customer_name,'amount',0,'ref','Áp dụng bảo lưu','at',now(),
            'kind','credit_application','allocations',jsonb_build_array(jsonb_build_object('booking',guest_id,'amount',applied-previous_applied)))));
        end if;
        net_paid:=net_paid-previous_applied+applied;
      end if;
      new_paid:=coalesce((adjustments->guest_id->>'amount')::numeric,net_paid);
      if new_paid<applied or new_paid>price then raise exception 'Price below paid amount or allocated credit' using errcode='P0010'; end if;
      config:=jsonb_build_object('deposit',deposit,'discount',discount,'credit',credit_key,'applied',applied);
      if original.legacy_code is null then
        if was_added then
          insert into public.nexa_customers(full_name,phone) values(customer_name,phone) returning id into customer;
          insert into public.nexa_bookings(id,order_id,customer_id,service,price_vnd,detail_options)
            values(guest_id::uuid,p_order,customer,guest_service,price,config);
        else
          update public.nexa_bookings set price_vnd=price,detail_options=config where id=guest_id::uuid and order_id=p_order;
        end if;
      end if;
      updates:=updates||jsonb_build_array(jsonb_build_object('booking',guest_id,'name',customer_name,'added',was_added,
        'price',jsonb_build_array(guest->'price',price),'deposit',jsonb_build_array(coalesce(guest->'deposit','0'),deposit),
        'discount',jsonb_build_array(coalesce(guest->'discount','0'),discount),'credit',jsonb_build_array(previous_credit,credit_key)));
      guest:=guest||config||jsonb_build_object('price',price,'paid',net_paid);
    end if;
    history:=history||jsonb_build_object(guest_id,guest);
  end loop;
  if active_count>100 or (active_count=0 and (p_options ? 'add' or p_options ? 'remove')) then
    raise exception 'Order must have 1 to 100 active guests' using errcode='22023';
  end if;
  if original.legacy_code is not null then
    select coalesce(jsonb_agg(history->(g->>'id') order by ord) filter(where history ? (g->>'id')),'[]')
      into people from jsonb_array_elements(people) with ordinality src(g,ord);
    people:=people||coalesce((select jsonb_agg(history->(g->>'booking')) from jsonb_array_elements(updates) g where (g->>'added')::boolean),'[]');
    update public.nexa_orders set legacy_detail=legacy_detail||jsonb_build_object('campaign',campaign,'groupDiscount',new_group,'guests',people),
      guest_count=active_count,total_vnd=(select coalesce(sum((g->>'price')::numeric),0) from jsonb_array_elements(people) g where g->>'status'='Xác nhận')
      where id=p_order;
  else
    update public.nexa_orders set detail_options=detail_options||jsonb_build_object('campaign',campaign,'groupDiscount',new_group),
      edit_version=edit_version+1 where id=p_order;
  end if;

  receipts:=coalesce(workspace->'payments','[]');
  if exists(select key from jsonb_object_keys(coalesce(p_options->'receipts','{}')) key
    where not exists(select 1 from jsonb_array_elements(receipts) p
      where p->>'id'=key and p->>'order'=coalesce(original.legacy_code,p_order::text))) then
    raise exception 'Payment not found' using errcode='22023';
  end if;
  for receipt in select value from jsonb_array_elements(receipts) loop
    config:=p_options->'receipts'->(receipt->>'id');
    if config is null then continue; end if;
    if receipt->>'kind'='credit_application' or receipt->>'order' is distinct from coalesce(original.legacy_code,p_order::text)
      or not length(btrim(coalesce(config->>'payer',''))) between 1 and 250 or length(coalesce(config->>'ref',''))>500 then
      raise exception 'Invalid payment details' using errcode='22023';
    end if;
    receipts:=(select jsonb_agg(case when p->>'id'=receipt->>'id' then p||jsonb_build_object(
      'payer',btrim(config->>'payer'),'ref',coalesce(config->>'ref','')) else p end order by ord)
      from jsonb_array_elements(receipts) with ordinality items(p,ord));
  end loop;
  update public.nexa_workspace_state set state=state||jsonb_build_object('seq',sequence_number,'payments',receipts,
    'credits',coalesce(workspace->'credits','[]')),revision=revision+1 where id=1;
  select raw_user_meta_data->>'full_name',email into actor_name,actor_email from auth.users where id=auth.uid();
  insert into public.nexa_order_history(order_id,actor_id,actor_name,actor_email,action,changes)
    values(p_order,auth.uid(),actor_name,actor_email,'order_detail',jsonb_build_object('campaign',jsonb_build_array(before_campaign,campaign),
      'groupDiscount',jsonb_build_array(old_group,new_group),'guestDetails',updates,'receiptIds',coalesce((select jsonb_agg(key)
      from jsonb_object_keys(coalesce(p_options->'receipts','{}')) key),'[]')));
  if adjustments<>'{}' then
    select edit_version into p_version from public.nexa_orders where id=p_order;
    result:=public.nexa_save_order_detail_with_payments(p_order,p_version,null,null,adjustments);
  else
    result:=public.nexa_order_changes(p_order);
  end if;
  return result;
end;
$$;
revoke all on function public.nexa_save_order_expanded(uuid,bigint,jsonb,jsonb,jsonb,jsonb) from public, anon;
grant execute on function public.nexa_save_order_expanded(uuid,bigint,jsonb,jsonb,jsonb,jsonb) to authenticated;

commit;
