begin;

alter table public.nexa_orders
  alter column representative_id drop not null,
  add column legacy_code text unique,
  add column legacy_detail jsonb,
  add column guest_count bigint,
  add column total_vnd numeric,
  add constraint nexa_orders_origin_check check (
    (legacy_code is null and legacy_detail is null and representative_id is not null)
    or (legacy_code is not null and legacy_detail is not null)
  );

-- The original admin record can contain contracts, contact data, and payments.
revoke select on public.nexa_orders from authenticated;
grant select (id, departure_id, representative_id, source, created_at, created_by, legacy_code, guest_count, total_vnd)
  on public.nexa_orders to authenticated;

create function nexa_private.sync_workspace_orders()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  item jsonb;
  order_code text;
  tour_name text;
  travel_date date;
  trip_id uuid;
begin
  if new.state is null or not (new.state ? 'orders') then
    return new;
  end if;

  for item in select value from jsonb_array_elements(new.state->'orders') loop
    order_code := item->>'id';
    tour_name := item->>'tour';
    if order_code is null or order_code !~ '^NX-ORD-[0-9]+$'
      or nullif(btrim(tour_name), '') is null or item->>'date' is null
      or jsonb_typeof(item->'guests') is distinct from 'array' then
      raise exception 'Invalid workspace order' using errcode = '22023';
    end if;
    if exists (
      select 1 from public.nexa_orders
      where legacy_code = order_code and legacy_detail = item
    ) then
      continue;
    end if;
    travel_date := (item->>'date')::date;
    insert into public.nexa_departures (tour, departure_date)
    values (tour_name, travel_date) on conflict (tour, departure_date) do nothing;
    select id into strict trip_id from public.nexa_departures
    where tour = tour_name and departure_date = travel_date;

    insert into public.nexa_orders (departure_id, source, legacy_code, legacy_detail, guest_count, total_vnd)
    select trip_id, nullif(item->>'source', ''), order_code, item, count(*),
      coalesce(sum((guest->>'price')::numeric), 0)
    from jsonb_array_elements(item->'guests') as guests(guest)
    on conflict (legacy_code) do update set
      departure_id = excluded.departure_id, source = excluded.source,
      legacy_detail = excluded.legacy_detail, guest_count = excluded.guest_count, total_vnd = excluded.total_vnd;
  end loop;

  new.state := new.state - 'orders';
  return new;
end;
$$;
revoke all on function nexa_private.sync_workspace_orders() from public;

create trigger nexa_sync_workspace_orders before update of state on public.nexa_workspace_state
for each row execute function nexa_private.sync_workspace_orders();

update public.nexa_workspace_state
set state = state, revision = revision + 1
where id = 1 and state ? 'orders';

create function public.nexa_read_admin_workspace()
returns jsonb
language sql stable security definer set search_path = ''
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
          customers.full_name, customers.phone,
          (select count(*) from public.nexa_bookings where order_id = orders.id) as guest_count,
          (select coalesce(sum(price_vnd), 0) from public.nexa_bookings where order_id = orders.id) as total_vnd
        from public.nexa_orders orders
        join public.nexa_departures trips on trips.id = orders.departure_id
        join public.nexa_customers customers on customers.id = orders.representative_id
        where orders.legacy_code is null
      ) summary
    )
  )
  from public.nexa_workspace_state workspace where workspace.id = 1
$$;
revoke all on function public.nexa_read_admin_workspace() from public, anon, authenticated;
grant execute on function public.nexa_read_admin_workspace() to service_role;

commit;
