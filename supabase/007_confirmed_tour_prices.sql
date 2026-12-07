begin;

create table public.nexa_tour_prices (
  tour text not null check (tour = trim(tour) and length(tour) between 1 and 120),
  effective_from date not null check (isfinite(effective_from)),
  base bigint not null check (base between 0 and 999999999999),
  one bigint not null check (one between 0 and 999999999999),
  round bigint not null check (round between 0 and 999999999999),
  primary key (tour, effective_from)
);
alter table public.nexa_tour_prices enable row level security;
revoke all on public.nexa_tour_prices from public, anon, authenticated;
grant select on public.nexa_tour_prices to authenticated;
grant select, insert, update on public.nexa_tour_prices to service_role;
create policy nexa_staff_read_tour_prices on public.nexa_tour_prices for select
  to authenticated using ((select nexa_private.staff_role()) is not null);

alter table public.nexa_bookings add column service text
  check (service in ('base', 'one', 'round'));

create or replace function public.nexa_create_order(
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

    insert into public.nexa_bookings (order_id, customer_id, price_vnd, service)
      values (p_order_id, guest_id, guest_price::bigint, guest->>'service');
  end loop;
  return p_order_id;
end;
$$;

create function public.nexa_book_priced_order(
  p_order_id uuid, p_tour text, p_date date, p_name text,
  p_phone text, p_source text, p_guests jsonb
) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  catalog public.nexa_tour_prices;
  guest jsonb;
  amount bigint;
  priced_guests jsonb := '[]'::jsonb;
begin
  if coalesce(nexa_private.staff_role()::text, '') not in ('owner','operations','customer_service') then
    raise exception 'Staff cannot create orders' using errcode = '42501';
  end if;
  if exists (select 1 from public.nexa_orders where id = p_order_id and created_by = auth.uid()) then
    return p_order_id;
  end if;
  if jsonb_typeof(p_guests) is distinct from 'array' or not isfinite(p_date) then
    raise exception 'Invalid order details' using errcode = '22023';
  end if;
  if jsonb_array_length(p_guests) not between 1 and 100 then
    raise exception 'Invalid guest count' using errcode = '22023';
  end if;
  select * into catalog from public.nexa_tour_prices
    where tour = p_tour and effective_from <= p_date
    order by effective_from desc limit 1;
  if not found then
    raise exception 'No confirmed price for departure' using errcode = 'P0010';
  end if;
  for guest in select value from jsonb_array_elements(p_guests) loop
    amount := case guest->>'service' when 'base' then catalog.base
      when 'one' then catalog.one when 'round' then catalog.round end;
    if amount is null or guest->>'price' is distinct from amount::text then
      raise exception 'Price changed or service invalid' using errcode = 'P0010';
    end if;
    priced_guests := priced_guests || jsonb_build_array(guest || jsonb_build_object('price', amount));
  end loop;
  return public.nexa_create_order(p_order_id, p_tour, p_date, p_name, p_phone, p_source, priced_guests);
end;
$$;
revoke execute on function public.nexa_create_order(uuid,text,date,text,text,text,jsonb) from authenticated;
revoke all on function public.nexa_book_priced_order(uuid,text,date,text,text,text,jsonb) from public, anon, authenticated;
grant execute on function public.nexa_book_priced_order(uuid,text,date,text,text,text,jsonb) to authenticated;

commit;
notify pgrst, 'reload schema';
