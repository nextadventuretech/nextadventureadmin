begin;

create function public.nexa_cancel_unpaid_order(p_order_id uuid, p_version bigint)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  order_row public.nexa_orders%rowtype;
  viewer public.nexa_staff_role := nexa_private.staff_role();
  workspace jsonb;
begin
  if viewer is distinct from 'owner'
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
revoke all on function public.nexa_cancel_unpaid_order(uuid,bigint) from public, anon;
grant execute on function public.nexa_cancel_unpaid_order(uuid,bigint) to authenticated;

-- Active booking totals exclude cancelled seats. Booking records remain available in details.
create or replace function public.nexa_read_admin_workspace()
returns jsonb language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'revision', workspace.revision,
    'state', case when workspace.state is null then null else
      workspace.state || jsonb_build_object('orders', (
        select coalesce(jsonb_agg(legacy_detail order by length(legacy_code), legacy_code), '[]'::jsonb)
        from public.nexa_orders where legacy_code is not null
      )) end,
    'staffOrders', (
      select coalesce(jsonb_agg(to_jsonb(summary) order by summary.created_at desc, summary.id), '[]'::jsonb)
      from (
        select orders.id, orders.created_at, orders.source, trips.tour, trips.departure_date,
          customers.full_name, customers.phone, bookings.guest_count, bookings.total_vnd, bookings.cancelled
        from public.nexa_orders orders
        join public.nexa_departures trips on trips.id = orders.departure_id
        join public.nexa_customers customers on customers.id = orders.representative_id
        cross join lateral (
          select count(*) filter (where status = 'confirmed') as guest_count,
            coalesce(sum(price_vnd) filter (where status = 'confirmed'), 0) as total_vnd,
            coalesce(bool_and(status = 'cancelled'), false) as cancelled
          from public.nexa_bookings where order_id = orders.id
        ) bookings
        where orders.legacy_code is null
      ) summary
    )
  )
  from public.nexa_workspace_state workspace where workspace.id = 1
$$;

commit;
