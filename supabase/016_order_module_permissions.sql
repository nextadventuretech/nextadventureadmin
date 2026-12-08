begin;

create function nexa_private.has_module(p_module public.nexa_staff_role)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(p_module = any(nexa_private.staff_modules()), false)
$$;
revoke all on function nexa_private.has_module(public.nexa_staff_role) from public;
grant execute on function nexa_private.has_module(public.nexa_staff_role) to authenticated;

alter policy nexa_staff_read_orders on public.nexa_orders using (
  (select nexa_private.has_module('customer_service')) or
  (select nexa_private.has_module('operations')) or
  (select nexa_private.has_module('accounting'))
);

create function public.nexa_read_order_actions(p_order_id uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'version', orders.edit_version,
    'legacy', orders.legacy_code is not null,
    'cancelled', coalesce(orders.legacy_detail->>'cancelled' = 'true', (
      select coalesce(bool_and(status = 'cancelled'), false) from public.nexa_bookings where order_id = orders.id
    )),
    'bookings', case when orders.legacy_code is not null then coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', guest->>'id', 'name', guest->>'name',
        'status', case when guest->>'status' = 'Xác nhận' then 'confirmed' else 'unavailable' end,
        'balance', greatest(0, coalesce((guest->>'price')::numeric, 0) - coalesce((guest->>'paid')::numeric, 0))
      ))
      from jsonb_array_elements(orders.legacy_detail->'guests') guest
    ),'[]'::jsonb) else coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', booking.id, 'name', customer.full_name, 'status', booking.status,
        'balance', greatest(0, booking.price_vnd - coalesce((
          select sum((allocation->>'amount')::numeric)
          from public.nexa_workspace_state workspace
          cross join lateral jsonb_array_elements(coalesce(workspace.state->'payments', '[]')) payment
          cross join lateral jsonb_array_elements(coalesce(payment->'allocations', '[]')) allocation
          where workspace.id = 1 and payment->>'order' = orders.id::text and allocation->>'booking' = booking.id::text
        ), 0))
      ) order by booking.id)
      from public.nexa_bookings booking
      join public.nexa_customers customer on customer.id = booking.customer_id
      where booking.order_id = orders.id
    ),'[]'::jsonb) end
  )
  from public.nexa_orders orders where orders.id = p_order_id and (select nexa_private.has_module('customer_service'))
$$;
revoke all on function public.nexa_read_order_actions(uuid) from public, anon;
grant execute on function public.nexa_read_order_actions(uuid) to authenticated;


create or replace function public.nexa_order_edit_details(p_order_id uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'version', orders.edit_version,
    'name', coalesce(orders.legacy_detail->>'rep', customer.full_name),
    'phone', coalesce(orders.legacy_detail->>'phone', customer.phone),
    'source', orders.source
  )
  from public.nexa_orders orders
  left join public.nexa_customers customer on customer.id = orders.representative_id
  where orders.id = p_order_id
    and ((select nexa_private.has_module('customer_service')) or (select nexa_private.has_module('operations')))
$$;

create or replace function public.nexa_update_order_contact(
  p_order_id uuid, p_version bigint, p_name text, p_phone text, p_source text
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  current_order public.nexa_orders%rowtype;

  contact_id uuid;
begin
  if not ((select nexa_private.has_module('customer_service')) or (select nexa_private.has_module('operations'))) then
    raise exception 'No edit access' using errcode = '42501';
  end if;
  p_name := btrim(p_name);
  p_phone := regexp_replace(p_phone, '[[:space:]().-]', '', 'g');
  p_source := nullif(btrim(p_source), '');
  if p_version is null or p_name is null or length(p_name) not between 1 and 120
    or p_phone is null or p_phone !~ '^[+]?[0-9]{8,15}$' or length(p_source) > 120 then
    raise exception 'Invalid contact' using errcode = '22023';
  end if;
  -- Follow the workspace trigger's lock order for legacy edits.
  if exists (select 1 from public.nexa_orders where id = p_order_id and legacy_code is not null) then
    perform 1 from public.nexa_workspace_state where id = 1 for update;
  end if;
  select * into current_order from public.nexa_orders where id = p_order_id for update;
  if not found then
    raise exception 'No edit access' using errcode = '42501';
  end if;
  if current_order.edit_version <> p_version then
    raise exception 'Order modified' using errcode = '40001';
  end if;
  if current_order.legacy_code is not null then
    update public.nexa_orders set source = p_source, legacy_detail = legacy_detail ||
      jsonb_build_object('rep', p_name, 'phone', p_phone, 'source', coalesce(p_source, ''))
    where id = p_order_id;
    update public.nexa_workspace_state set revision = revision + 1 where id = 1;
  else
    contact_id := current_order.representative_id;
    if not exists (select 1 from public.nexa_customers where id = contact_id and full_name = p_name and phone = p_phone) then
      insert into public.nexa_customers (full_name, phone) values (p_name, p_phone) returning id into contact_id;
    end if;
    update public.nexa_orders set representative_id = contact_id, source = p_source, edit_version = edit_version + 1
    where id = p_order_id;
  end if;
  return public.nexa_order_edit_details(p_order_id);
end;
$$;

create or replace function public.nexa_cancel_unpaid_order(p_order_id uuid, p_version bigint)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  order_row public.nexa_orders%rowtype;
  workspace jsonb;
begin
  if not (select nexa_private.has_module('customer_service'))
    then raise exception 'No cancel access' using errcode = '42501'; end if;

  -- Lock in the same order as workspace writes and the contact editor.
  select state into workspace from public.nexa_workspace_state where id = 1 for update;
  select * into order_row from public.nexa_orders where id = p_order_id for update;
  if not found then raise exception 'Order not found' using errcode = '22023'; end if;
  if p_version is distinct from order_row.edit_version
    then raise exception 'Order modified' using errcode = '40001'; end if;

  if order_row.legacy_code is not null then
    if exists (
      select 1 from jsonb_array_elements(order_row.legacy_detail->'guests') guest
      where guest->>'status' is distinct from 'Xác nhận'
        or coalesce((guest->>'paid')::numeric, 0) <> 0
        or nullif(guest->>'credit', '') is not null
        or guest ? 'guestLink'
        or coalesce(workspace->'documents', '{}'::jsonb) ? (guest->>'id')
    ) or exists (
      select 1 from jsonb_array_elements(coalesce(workspace->'payments', '[]')) payment
      where payment->>'order' = order_row.legacy_code
    ) then raise exception 'Historical order requires reconciliation' using errcode = 'P0010'; end if;
    update public.nexa_orders set guest_count = 0, total_vnd = 0,
      legacy_detail = legacy_detail || jsonb_build_object(
        'cancelled', true, 'guests', (
          select coalesce(jsonb_agg(guest || '{"status":"Đã hủy"}'::jsonb order by position), '[]'::jsonb)
          from jsonb_array_elements(order_row.legacy_detail->'guests') with ordinality as items(guest,position)
        ))
    where id = p_order_id;
    update public.nexa_workspace_state set revision = revision + 1 where id = 1;
    return;
  end if;
  if exists (select 1 from public.nexa_bookings where order_id = p_order_id and status = 'reserved')
    or exists (select 1 from jsonb_array_elements(coalesce(workspace->'payments', '[]')) as payment
      where payment->>'order' = p_order_id::text)
    then raise exception 'Order requires reconciliation' using errcode = 'P0010'; end if;
  update public.nexa_bookings set status = 'cancelled'
  where order_id = p_order_id and status = 'confirmed';
  if found then
    update public.nexa_orders set edit_version = edit_version + 1 where id = p_order_id;
  end if;
end;
$$;

create or replace function public.nexa_record_booking_payment(
  p_booking uuid, p_receipt uuid, p_amount bigint, p_note text
)
returns bigint language plpgsql security definer set search_path = '' as $$
declare
  workspace jsonb;
  revision_number bigint;
  booking_row public.nexa_bookings%rowtype;
  paid numeric;
  payer text;
  receipt jsonb;
begin
  if not (select nexa_private.has_module('customer_service'))
    then raise exception 'No payment access' using errcode = '42501'; end if;
  if p_receipt is null or p_amount is null or p_amount < 1 or length(p_note) > 500
    then raise exception 'Invalid payment' using errcode = '22023'; end if;

  select state, revision into strict workspace, revision_number
  from public.nexa_workspace_state where id = 1 for update;
  select * into booking_row from public.nexa_bookings where id = p_booking for update;
  if not found or booking_row.status is distinct from 'confirmed'
    then raise exception 'Booking unavailable' using errcode = 'P0010'; end if;
  select item into receipt from jsonb_array_elements(coalesce(workspace->'payments','[]')) item
  where item->>'id' = p_receipt::text;
  if found then
    if receipt->>'order' = booking_row.order_id::text and receipt->>'amount' = p_amount::text
      and receipt->'allocations'->0->>'booking' = p_booking::text then return revision_number; end if;
    raise exception 'Receipt already used' using errcode = '22023';
  end if;

  select coalesce(sum((allocation->>'amount')::numeric),0) into paid
  from jsonb_array_elements(coalesce(workspace->'payments','[]')) payment
  cross join lateral jsonb_array_elements(coalesce(payment->'allocations','[]')) allocation
  where payment->>'order' = booking_row.order_id::text and allocation->>'booking' = p_booking::text;
  if paid + p_amount > booking_row.price_vnd
    then raise exception 'Amount exceeds balance' using errcode = 'P0010'; end if;
  select full_name into payer from public.nexa_customers where id = booking_row.customer_id;

  update public.nexa_workspace_state
  set state = coalesce(workspace, '{}'::jsonb) || jsonb_build_object(
    'payments', coalesce(workspace->'payments','[]') || jsonb_build_array(jsonb_build_object(
      'id', p_receipt, 'order', booking_row.order_id, 'payer', payer,
      'amount', p_amount, 'ref', coalesce(p_note, ''), 'at', now(),
      'allocations', jsonb_build_array(jsonb_build_object('booking', p_booking, 'amount', p_amount))
    ))
  ), revision = revision_number + 1 where id = 1;
  return revision_number + 1;
end;
$$;

create function public.nexa_record_legacy_booking_payment(
  p_order uuid, p_booking text, p_receipt uuid, p_amount bigint
)
returns void language plpgsql security definer set search_path = '' as $$
declare
  workspace jsonb;
  order_row public.nexa_orders%rowtype;
  guest jsonb;
  receipt jsonb;
begin
  if not (select nexa_private.has_module('customer_service'))
    then raise exception 'No payment access' using errcode = '42501'; end if;
  if p_receipt is null or p_amount is null or p_amount <= 0
    then raise exception 'Invalid amount' using errcode = '22023'; end if;
  select state into strict workspace from public.nexa_workspace_state where id = 1 for update;
  select * into order_row from public.nexa_orders where id = p_order and legacy_code is not null for update;
  if not found then raise exception 'Order not found' using errcode = '22023'; end if;
  select item into receipt from jsonb_array_elements(coalesce(workspace->'payments','[]')) item
    where item->>'id' = p_receipt::text;
  if found then
    if receipt->>'order' = order_row.legacy_code and receipt->>'amount' = p_amount::text
      and receipt->'allocations'->0->>'booking' = p_booking then return; end if;
    raise exception 'Receipt already used' using errcode = '22023';
  end if;
  select item into guest from jsonb_array_elements(order_row.legacy_detail->'guests') item
    where item->>'id' = p_booking;
  if not found or guest->>'status' is distinct from 'Xác nhận'
    or coalesce((guest->>'paid')::numeric,0) + p_amount > (guest->>'price')::numeric
    then raise exception 'Booking unavailable or amount exceeds balance' using errcode = 'P0010'; end if;
  update public.nexa_orders set legacy_detail = legacy_detail || jsonb_build_object('guests', (
    select jsonb_agg(case when item->>'id' = p_booking then item || jsonb_build_object(
      'paid', coalesce((item->>'paid')::numeric,0) + p_amount,
      'cash', coalesce((item->>'cash')::numeric,0) + p_amount) else item end order by pos)
    from jsonb_array_elements(order_row.legacy_detail->'guests') with ordinality as items(item,pos)
  )) where id = p_order;
  update public.nexa_workspace_state set state = workspace || jsonb_build_object(
    'payments', coalesce(workspace->'payments','[]') || jsonb_build_array(jsonb_build_object(
      'id', p_receipt, 'order', order_row.legacy_code, 'payer', guest->>'name', 'amount', p_amount,
      'ref', '', 'at', now(), 'allocations', jsonb_build_array(jsonb_build_object('booking', p_booking, 'amount', p_amount))
    ))
  ), revision = revision + 1 where id = 1;
end;
$$;
revoke all on function public.nexa_record_legacy_booking_payment(uuid,text,uuid,bigint) from public, anon;
grant execute on function public.nexa_record_legacy_booking_payment(uuid,text,uuid,bigint) to authenticated;

commit;

