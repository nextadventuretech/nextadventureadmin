-- First production migration. Apply to a staging Supabase project before rollout.
begin;

create schema if not exists nexa_private;
revoke all on schema nexa_private from public;
grant usage on schema nexa_private to authenticated;

create type public.nexa_staff_role as enum ('owner', 'operations', 'customer_service', 'accounting');

create table public.nexa_staff (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role public.nexa_staff_role not null,
  active boolean not null default true
);

create function nexa_private.staff_role()
returns public.nexa_staff_role
language sql stable security definer set search_path = ''
as $$
  select role from public.nexa_staff
  where user_id = (select auth.uid()) and active
$$;
revoke all on function nexa_private.staff_role() from public;
grant execute on function nexa_private.staff_role() to authenticated;

create table public.nexa_departures (
  id uuid primary key default gen_random_uuid(),
  tour text not null check (length(trim(tour)) > 0),
  departure_date date not null,
  unique (tour, departure_date)
);

create table public.nexa_customers (
  id uuid primary key default gen_random_uuid(),
  full_name text not null check (length(trim(full_name)) > 0),
  phone text not null check (phone ~ '^[+]?[0-9]{8,15}$')
);
create index nexa_customers_phone_idx on public.nexa_customers (phone);

create table public.nexa_orders (
  id uuid primary key default gen_random_uuid(),
  departure_id uuid not null references public.nexa_departures(id),
  representative_id uuid not null references public.nexa_customers(id),
  source text,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null
);
create index nexa_orders_departure_idx on public.nexa_orders (departure_id);

create table public.nexa_bookings (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.nexa_orders(id),
  customer_id uuid not null references public.nexa_customers(id),
  price_vnd bigint not null check (price_vnd >= 0),
  status text not null default 'confirmed' check (status in ('confirmed', 'reserved', 'cancelled')),
  unique (order_id, customer_id)
);

alter table public.nexa_staff enable row level security;
alter table public.nexa_departures enable row level security;
alter table public.nexa_customers enable row level security;
alter table public.nexa_orders enable row level security;
alter table public.nexa_bookings enable row level security;

revoke all on public.nexa_staff, public.nexa_departures, public.nexa_customers,
  public.nexa_orders, public.nexa_bookings from anon, authenticated;
grant select on public.nexa_staff, public.nexa_departures, public.nexa_customers,
  public.nexa_orders, public.nexa_bookings to authenticated;

create policy nexa_staff_own_membership on public.nexa_staff for select
  to authenticated using (user_id = (select auth.uid()) and active);
create policy nexa_staff_read_departures on public.nexa_departures for select
  to authenticated using ((select nexa_private.staff_role()) is not null);
create policy nexa_staff_read_orders on public.nexa_orders for select
  to authenticated using ((select nexa_private.staff_role()) is not null);
create policy nexa_staff_read_bookings on public.nexa_bookings for select
  to authenticated using ((select nexa_private.staff_role()) is not null);
create policy nexa_customer_data_read on public.nexa_customers for select
  to authenticated using ((select nexa_private.staff_role()) in ('owner', 'customer_service', 'operations'));

commit;
