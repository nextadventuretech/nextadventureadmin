begin;

-- The customer directory already has its own sequence. Move existing numbers
-- out of the way before compacting them, without changing customer UUIDs.
lock table public.nexa_workspace_state, public.nexa_orders, public.nexa_bookings
  in share row exclusive mode;
lock table public.nexa_customer_directory in access exclusive mode;
create table nexa_private.customer_codes_before_041 as
select id, customer_number from public.nexa_customer_directory;
create temporary table customer_code_backfill on commit drop as
select id, row_number() over (order by customer_number, id) as number
from public.nexa_customer_directory;
update public.nexa_customer_directory set customer_number = -customer_number;
update public.nexa_customer_directory c set customer_number = b.number
from customer_code_backfill b where c.id = b.id;

create table nexa_private.business_code_counters (
  kind text primary key,
  last_number bigint not null default 0
);
insert into nexa_private.business_code_counters(kind)
values ('ORD'), ('PAY'), ('BK'), ('HD'), ('BL'), ('RF'), ('EX');
create table nexa_private.business_codes (
  kind text not null references nexa_private.business_code_counters(kind),
  entity_key text not null,
  number bigint not null,
  primary key (kind, entity_key),
  unique (kind, number)
);

alter table nexa_private.customer_codes_before_041 enable row level security;
alter table nexa_private.business_code_counters enable row level security;
alter table nexa_private.business_codes enable row level security;

create function nexa_private.assign_business_code(p_kind text, p_key text)
returns void language plpgsql security definer set search_path = '' as $$
declare next_number bigint;
begin
  if nullif(p_key, '') is null or exists (
    select 1 from nexa_private.business_codes where kind = p_kind and entity_key = p_key
  ) then return; end if;
  perform 1 from nexa_private.business_code_counters where kind = p_kind for update;
  if exists (select 1 from nexa_private.business_codes where kind = p_kind and entity_key = p_key)
    then return; end if;
  update nexa_private.business_code_counters set last_number = last_number + 1
    where kind = p_kind returning last_number into strict next_number;
  insert into nexa_private.business_codes values (p_kind, p_key, next_number);
end;
$$;
revoke all on function nexa_private.assign_business_code(text,text) from public, anon, authenticated;

create function nexa_private.assign_booking_codes(p_booking text)
returns void language plpgsql set search_path = '' as $$
begin
  perform nexa_private.assign_business_code('BK', p_booking);
  perform nexa_private.assign_business_code('HD', p_booking);
end;
$$;
revoke all on function nexa_private.assign_booking_codes(text) from public, anon, authenticated;

create function nexa_private.assign_finance_codes(p_state jsonb)
returns void language plpgsql set search_path = '' as $$
declare category record; item jsonb;
begin
  for category in select * from (values ('payments','PAY'),('credits','BL'),('refunds','RF'),('expenses','EX')) as c(field, kind)
  loop
    for item in select value from jsonb_array_elements(coalesce(p_state->category.field, '[]'::jsonb))
    loop
      perform nexa_private.assign_business_code(category.kind, item->>'id');
    end loop;
  end loop;
end;
$$;
revoke all on function nexa_private.assign_finance_codes(jsonb) from public, anon, authenticated;

do $$
declare item record; guest jsonb; state jsonb;
begin
  for item in select * from public.nexa_orders order by created_at, id loop
    perform nexa_private.assign_business_code('ORD', coalesce(item.legacy_code, item.id::text));
    for guest in select value from jsonb_array_elements(coalesce(item.legacy_detail->'guests', '[]'::jsonb))
    loop
      perform nexa_private.assign_booking_codes(guest->>'id');
    end loop;
    for guest in select jsonb_build_object('id', id) from public.nexa_bookings
      where order_id = item.id order by id
    loop
      perform nexa_private.assign_booking_codes(guest->>'id');
    end loop;
  end loop;
  select w.state into state from public.nexa_workspace_state w where w.id = 1;
  perform nexa_private.assign_finance_codes(state);
end;
$$;

create function nexa_private.capture_order_business_codes()
returns trigger language plpgsql security definer set search_path = '' as $$
declare guest jsonb;
begin
  perform nexa_private.assign_business_code('ORD', coalesce(new.legacy_code, new.id::text));
  for guest in select value from jsonb_array_elements(coalesce(new.legacy_detail->'guests','[]'::jsonb))
  loop
    perform nexa_private.assign_booking_codes(guest->>'id');
  end loop;
  return null;
end;
$$;
create trigger nexa_capture_order_business_codes after insert or update of legacy_detail on public.nexa_orders
for each row execute function nexa_private.capture_order_business_codes();

create function nexa_private.capture_booking_business_codes()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform nexa_private.assign_booking_codes(new.id::text);
  return null;
end;
$$;
create trigger nexa_capture_booking_business_codes after insert on public.nexa_bookings
for each row execute function nexa_private.capture_booking_business_codes();

create function nexa_private.capture_finance_business_codes()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (new.state->'payments',new.state->'credits',new.state->'refunds',new.state->'expenses')
    is distinct from (old.state->'payments',old.state->'credits',old.state->'refunds',old.state->'expenses') then
    perform nexa_private.assign_finance_codes(new.state);
  end if;
  return null;
end;
$$;
create trigger nexa_capture_finance_business_codes after update of state on public.nexa_workspace_state
for each row execute function nexa_private.capture_finance_business_codes();

create function public.nexa_read_business_codes(p_kinds text[])
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(kind, entries), '{}'::jsonb)
  from (select kind, jsonb_object_agg(entity_key,
    'NX-' || kind || '-' || lpad(number::text, greatest(6,length(number::text)), '0')) entries
    from nexa_private.business_codes where kind = any(p_kinds) group by kind) coded;
$$;
create function public.nexa_read_business_code(p_kind text, p_key text)
returns text language sql stable security definer set search_path = '' as $$
  select 'NX-' || kind || '-' || lpad(number::text, greatest(6,length(number::text)), '0')
  from nexa_private.business_codes where kind = p_kind and entity_key = p_key;
$$;
revoke all on function public.nexa_read_business_codes(text[]), public.nexa_read_business_code(text,text) from public, anon, authenticated;
grant execute on function public.nexa_read_business_codes(text[]), public.nexa_read_business_code(text,text) to service_role;

do $$
declare following bigint;
begin
  select coalesce(max(number), 0) + 1 into following from customer_code_backfill;
  execute format('alter sequence public.nexa_customer_number_seq restart with %s', following);
end;
$$;

commit;
