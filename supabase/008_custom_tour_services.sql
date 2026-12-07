begin;

alter table public.nexa_tour_prices add column extra jsonb not null default '{}'::jsonb
  check (jsonb_typeof(extra) = 'object');

alter table public.nexa_bookings drop constraint nexa_bookings_service_check;
alter table public.nexa_bookings add constraint nexa_bookings_service_check
  check (service in ('base','one','round') or (
    left(service, 7) = 'custom:' and length(trim(substring(service from 8))) between 1 and 80
  ));

create or replace function public.nexa_book_priced_order(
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
      when 'one' then catalog.one when 'round' then catalog.round
      else case when guest->>'service' like 'custom:%'
        and catalog.extra->>(guest->>'service') ~ '^[0-9]{1,12}$'
        then (catalog.extra->>(guest->>'service'))::bigint end
    end;
    if amount is null or guest->>'price' is distinct from amount::text then
      raise exception 'Price changed or service invalid' using errcode = 'P0010';
    end if;
    priced_guests := priced_guests || jsonb_build_array(guest || jsonb_build_object('price', amount));
  end loop;
  return public.nexa_create_order(p_order_id, p_tour, p_date, p_name, p_phone, p_source, priced_guests);
end;
$$;

commit;
notify pgrst, 'reload schema';
