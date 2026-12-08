begin;

create function nexa_private.order_guest_payments(p_order uuid)
returns table(booking text, payer text, paid numeric, cash numeric)
language sql stable set search_path = '' as $$
  select g->>'id', g->>'name', coalesce((g->>'paid')::numeric,0), coalesce((g->>'cash')::numeric,(g->>'paid')::numeric,0)
  from public.nexa_orders o cross join lateral jsonb_array_elements(o.legacy_detail->'guests') g
  where o.id=p_order and o.legacy_code is not null and g->>'status'='Xác nhận'
  union all
  select b.id::text, c.full_name, amount.value, amount.value
  from public.nexa_orders o join public.nexa_bookings b on b.order_id=o.id
  join public.nexa_customers c on c.id=b.customer_id cross join public.nexa_workspace_state w
  cross join lateral (
    select coalesce(sum((a->>'amount')::numeric),0) as value
    from jsonb_array_elements(coalesce(w.state->'payments','[]')) p
    cross join lateral jsonb_array_elements(coalesce(p->'allocations','[]')) a
    where p->>'order'=p_order::text and a->>'booking'=b.id::text
  ) amount
  where o.id=p_order and o.legacy_code is null and w.id=1 and b.status='confirmed';
$$;
revoke all on function nexa_private.order_guest_payments(uuid) from public;

alter function public.nexa_order_detail_contacts(uuid) rename to nexa_order_detail_contacts_without_payments;
alter function public.nexa_order_detail_contacts_without_payments(uuid) set schema nexa_private;
revoke all on function nexa_private.nexa_order_detail_contacts_without_payments(uuid) from authenticated;

create function public.nexa_order_detail_contacts(p_order uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select nexa_private.nexa_order_detail_contacts_without_payments(p_order) ||
    jsonb_build_object('paid',coalesce((select jsonb_object_agg(booking,paid)
      from nexa_private.order_guest_payments(p_order)),'{}'::jsonb))
  where nexa_private.has_module('customer_service');
$$;
revoke all on function public.nexa_order_detail_contacts(uuid) from public, anon;
grant execute on function public.nexa_order_detail_contacts(uuid) to authenticated;

create function public.nexa_save_order_detail_with_payments(
  p_order uuid, p_version bigint, p_contact jsonb, p_itinerary jsonb, p_paid jsonb
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  current_order public.nexa_orders%rowtype;
  entry record;
  current_payment record;
  next_paid bigint;
  difference bigint;
  receipts jsonb := '[]';
  changes jsonb := '[]';
  result jsonb;
  actor_name text;
  actor_email text;
begin
  if not nexa_private.has_module('customer_service') then raise insufficient_privilege; end if;
  if jsonb_typeof(p_paid) is distinct from 'object' then
    raise exception 'Invalid payment adjustments' using errcode='22023';
  end if;
  perform 1 from public.nexa_workspace_state where id=1 for update;
  select * into current_order from public.nexa_orders where id=p_order for update;
  if not found or p_version is null then raise exception 'Order not found' using errcode='22023'; end if;
  if current_order.edit_version<>p_version then raise exception 'Order modified' using errcode='40001'; end if;

  for entry in select key,value from jsonb_each(p_paid) loop
    if coalesce(entry.value->>'before','') !~ '^[0-9]{1,15}$'
      or coalesce(entry.value->>'amount','') !~ '^[0-9]{1,15}$' then
      raise exception 'Invalid amount' using errcode='22023';
    end if;
    select * into current_payment from nexa_private.order_guest_payments(p_order) where booking=entry.key;
    if not found then raise exception 'Guest not found or inactive' using errcode='P0010'; end if;
    if current_payment.paid<>(entry.value->>'before')::bigint then
      raise exception 'Payment modified' using errcode='40001';
    end if;
    next_paid := (entry.value->>'amount')::bigint;
    difference := next_paid-current_payment.paid;
    if difference=0 then continue; end if;
    if current_payment.cash+difference<0 then
      raise exception 'Cannot adjust credit transferred from a reserve' using errcode='P0010';
    end if;
    if current_order.legacy_code is not null then
      update public.nexa_orders set legacy_detail=legacy_detail||jsonb_build_object('guests',(
        select jsonb_agg(case when g->>'id'=entry.key then g||jsonb_build_object(
          'paid',next_paid,'cash',current_payment.cash+difference) else g end order by pos)
        from jsonb_array_elements(legacy_detail->'guests') with ordinality guests(g,pos)
      )) where id=p_order;
    end if;
    receipts := receipts||jsonb_build_array(jsonb_build_object(
      'id',gen_random_uuid(),'order',coalesce(current_order.legacy_code,p_order::text),'payer',current_payment.payer,
      'amount',difference,'ref','Điều chỉnh số tiền đã trả','at',now(),
      'allocations',jsonb_build_array(jsonb_build_object('booking',entry.key,'amount',difference))));
    changes := changes||jsonb_build_array(jsonb_build_object('booking',entry.key,'name',current_payment.payer,
      'before',current_payment.paid,'after',next_paid));
  end loop;

  if jsonb_array_length(receipts)>0 then
    update public.nexa_workspace_state set state=state||jsonb_build_object(
      'payments',coalesce(state->'payments','[]')||receipts),revision=revision+1 where id=1;
    if current_order.legacy_code is null then
      update public.nexa_orders set edit_version=edit_version+1 where id=p_order;
    end if;
    select raw_user_meta_data->>'full_name',email into actor_name,actor_email from auth.users where id=auth.uid();
    insert into public.nexa_order_history(order_id,actor_id,actor_name,actor_email,action,changes)
      values(p_order,auth.uid(),actor_name,actor_email,'payment_adjustment',jsonb_build_object('payments',changes));
  end if;
  if p_contact is not null or p_itinerary is not null then
    select edit_version into p_version from public.nexa_orders where id=p_order;
    result := public.nexa_save_order_detail(p_order,p_version,p_contact,p_itinerary);
  else
    result := public.nexa_order_changes(p_order);
  end if;
  if exists(select 1 from jsonb_array_elements(result->'guests') g
    where p_paid ? (g->>'id') and (p_paid->(g->>'id')->>'amount')::bigint>(g->>'price')::numeric) then
    raise exception 'Amount exceeds booking price' using errcode='P0010';
  end if;
  return result;
end;
$$;
revoke all on function public.nexa_save_order_detail_with_payments(uuid,bigint,jsonb,jsonb,jsonb) from public, anon;
grant execute on function public.nexa_save_order_detail_with_payments(uuid,bigint,jsonb,jsonb,jsonb) to authenticated;

commit;
