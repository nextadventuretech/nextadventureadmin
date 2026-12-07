begin;

alter table public.nexa_customers alter column phone drop not null;
create index nexa_orders_creator_recent_idx on public.nexa_orders (created_by, created_at desc);

drop policy nexa_staff_read_orders on public.nexa_orders;
create policy nexa_staff_read_orders on public.nexa_orders for select
  to authenticated using (
    (select nexa_private.staff_role()) in ('owner', 'operations', 'accounting')
    or ((select nexa_private.staff_role()) = 'customer_service'
        and created_by = (select auth.uid()))
  );

drop policy nexa_staff_read_bookings on public.nexa_bookings;
create policy nexa_staff_read_bookings on public.nexa_bookings for select
  to authenticated using (exists (
    select 1 from public.nexa_orders where id = order_id
  ));

drop policy nexa_customer_data_read on public.nexa_customers;
create policy nexa_customer_data_read on public.nexa_customers for select
  to authenticated using (
    (select nexa_private.staff_role()) in ('owner', 'operations')
  );

create function public.nexa_create_order(
  p_order_id uuid, p_tour text, p_date date, p_name text,
  p_phone text, p_source text, p_guests jsonb
) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  staff_id uuid := auth.uid();
  staff_role public.nexa_staff_role := nexa_private.staff_role();
  departure_id uuid;
  representative_id uuid;
  guest_id uuid;
  guest jsonb;
  guest_phone text;
  guest_price text;
begin
  if staff_id is null or staff_role is null
     or staff_role not in ('owner', 'operations', 'customer_service') then
    raise exception 'Staff cannot create orders' using errcode = '42501';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_order_id::text, 0));
  if exists (
    select 1 from public.nexa_orders where id = p_order_id and created_by = staff_id
  ) then
    return p_order_id;
  end if;

  if p_order_id is null or p_date is null or not pg_catalog.isfinite(p_date)
     or p_tour is null or length(trim(p_tour)) not between 1 and 120
     or p_name is null or length(trim(p_name)) not between 1 and 120
     or p_phone is null or p_phone !~ '^[+]?[0-9]{8,15}$'
     or length(p_source) > 120
     or jsonb_typeof(p_guests) is distinct from 'array' then
    raise exception 'Invalid order details' using errcode = '22023';
  end if;
  if jsonb_array_length(p_guests) not between 1 and 100 then
    raise exception 'Invalid guest count' using errcode = '22023';
  end if;

  insert into public.nexa_departures (tour, departure_date)
    values (trim(p_tour), p_date)
    on conflict (tour, departure_date) do nothing;
  select id into strict departure_id from public.nexa_departures
    where tour = trim(p_tour) and departure_date = p_date;

  insert into public.nexa_customers (full_name, phone)
    values (trim(p_name), p_phone) returning id into representative_id;
  insert into public.nexa_orders (id, departure_id, representative_id, source, created_by)
    values (p_order_id, departure_id, representative_id, nullif(trim(p_source), ''), staff_id);

  for guest in select value from jsonb_array_elements(p_guests) loop
    guest_phone := nullif(guest->>'phone', '');
    guest_price := guest->>'price';
    if guest->>'name' is null or length(trim(guest->>'name')) not between 1 and 120
       or (guest_phone is not null and guest_phone !~ '^[+]?[0-9]{8,15}$')
       or guest_price is null or guest_price !~ '^[0-9]{1,12}$' then
      raise exception 'Invalid guest details' using errcode = '22023';
    end if;

    if trim(guest->>'name') = trim(p_name) and guest_phone = p_phone
       and not exists (
         select 1 from public.nexa_bookings
           where order_id = p_order_id and customer_id = representative_id
       ) then
      guest_id := representative_id;
    else
      insert into public.nexa_customers (full_name, phone)
        values (trim(guest->>'name'), guest_phone) returning id into guest_id;
    end if;

    insert into public.nexa_bookings (order_id, customer_id, price_vnd)
      values (p_order_id, guest_id, guest_price::bigint);
  end loop;
  return p_order_id;
end;
$$;

revoke all on function public.nexa_create_order(uuid, text, date, text, text, text, jsonb)
  from public, anon, authenticated;
grant execute on function public.nexa_create_order(uuid, text, date, text, text, text, jsonb)
  to authenticated;

commit;
