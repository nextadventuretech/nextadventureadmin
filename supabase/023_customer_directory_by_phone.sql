begin;

create table public.nexa_customer_directory (
  id uuid primary key default gen_random_uuid(),
  phone text not null unique check (phone ~ '^[0-9]{8,15}$'),
  full_name text,
  profile jsonb not null default '{}'
);
alter table public.nexa_customer_directory enable row level security;
revoke all on public.nexa_customer_directory from public, anon, authenticated;

create table nexa_private.customer_directory_sources (
  source_key text primary key,
  customer_id uuid not null references public.nexa_customer_directory(id)
);
alter table nexa_private.customer_directory_sources enable row level security;
create index on nexa_private.customer_directory_sources(customer_id);
revoke all on nexa_private.customer_directory_sources from public, anon, authenticated;

create function nexa_private.directory_phone(value text)
returns text language sql immutable set search_path = '' as $$
  with parsed as (
    select regexp_replace(btrim(value),'[^0-9]','','g') as digits
    where btrim(value) ~ '^[+]?[0-9][0-9[:space:]().-]*$'
  ), normalized as (
    select regexp_replace(digits,'^(00)?84([0-9]{9})$','0\2') as phone from parsed
  )
  select phone from normalized where phone ~ '^[0-9]{8,15}$' and phone !~ '^0+$';
$$;
revoke all on function nexa_private.directory_phone(text) from public;

create function nexa_private.sync_customer_directory(p_source text,p_phone text,p_name text,p_profile jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  normalized text := nexa_private.directory_phone(p_phone);
  display_name text := nullif(btrim(p_name),'');
  fields jsonb;
  directory_id uuid;
begin
  if normalized is null then
    delete from nexa_private.customer_directory_sources where source_key=p_source;
    return;
  end if;
  if display_name ~* '^khách( [0-9]+)?$' then display_name:=null; end if;
  select coalesce(jsonb_object_agg(key,value),'{}') into fields
    from jsonb_each(case when jsonb_typeof(p_profile)='object' then p_profile else '{}' end)
    where key in ('dob','gender','address','email') and jsonb_typeof(value)='string'
      and length(btrim(value #>> '{}')) between 1 and 500;
  insert into public.nexa_customer_directory(phone,full_name,profile)
    values(normalized,left(display_name,120),fields)
    on conflict(phone) do update set full_name=coalesce(excluded.full_name,nexa_customer_directory.full_name),
      profile=nexa_customer_directory.profile||excluded.profile
    returning id into directory_id;
  insert into nexa_private.customer_directory_sources(source_key,customer_id) values(p_source,directory_id)
    on conflict(source_key) do update set customer_id=excluded.customer_id
    where customer_directory_sources.customer_id is distinct from excluded.customer_id;
end;
$$;
revoke all on function nexa_private.sync_customer_directory(text,text,text,jsonb) from public;

create function nexa_private.sync_legacy_directory()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  guest jsonb;
  previous jsonb;
  previous_guests jsonb := '[]';
  next_guests jsonb := '[]';
  source text := 'legacy:'||coalesce(new.id,old.id)::text||':';
begin
  if tg_op<>'INSERT' then previous_guests:=coalesce(old.legacy_detail->'guests','[]'); end if;
  if tg_op<>'DELETE' then next_guests:=coalesce(new.legacy_detail->'guests','[]'); end if;
  if previous_guests=next_guests then return null; end if;
  delete from nexa_private.customer_directory_sources s where s.source_key like source||'%'
    and not exists(select 1 from jsonb_array_elements(next_guests) g where source||(g->>'id')=s.source_key);
  for guest in select value from jsonb_array_elements(next_guests) where nullif(value->>'id','') is not null loop
    select value into previous from jsonb_array_elements(previous_guests) where value->>'id'=guest->>'id';
    if previous->>'phone' is distinct from guest->>'phone' or previous->>'name' is distinct from guest->>'name'
      or previous->'profile' is distinct from guest->'profile' then
      perform nexa_private.sync_customer_directory(source||(guest->>'id'),
        coalesce(nullif(guest->>'phone',''),guest->'profile'->>'phone'),guest->>'name',guest->'profile');
    end if;
  end loop;
  return null;
end;
$$;
revoke all on function nexa_private.sync_legacy_directory() from public;
create trigger nexa_sync_legacy_directory after insert or update of legacy_detail or delete on public.nexa_orders
for each row execute function nexa_private.sync_legacy_directory();

create function nexa_private.sync_booking_directory(p_booking uuid,p_contact uuid,p_form jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  contact public.nexa_customers%rowtype;
begin
  select * into contact from public.nexa_customers where id=p_contact;
  perform nexa_private.sync_customer_directory('booking:'||p_booking::text,
    coalesce(p_form->>'phone',p_form->'profile'->>'phone',contact.phone),
    coalesce(nullif(p_form->>'name',''),p_form->'profile'->>'name',contact.full_name),p_form->'profile');
end;
$$;
revoke all on function nexa_private.sync_booking_directory(uuid,uuid,jsonb) from public;

create function nexa_private.sync_booking_directory_trigger()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  booking record;
  forms jsonb;
begin
  if tg_op='DELETE' then
    delete from nexa_private.customer_directory_sources where source_key='booking:'||old.id::text;
    return null;
  end if;
  select state->'bookingForms' into forms from public.nexa_workspace_state where id=1;
  if tg_table_name='nexa_bookings' then
    perform nexa_private.sync_booking_directory(new.id,new.customer_id,forms->new.id::text);
  else
    for booking in select id from public.nexa_bookings where customer_id=new.id loop
      perform nexa_private.sync_booking_directory(booking.id,new.id,forms->booking.id::text);
    end loop;
  end if;
  return null;
end;
$$;
revoke all on function nexa_private.sync_booking_directory_trigger() from public;
create trigger nexa_sync_booking_directory after insert or update of customer_id or delete on public.nexa_bookings
for each row execute function nexa_private.sync_booking_directory_trigger();
create trigger nexa_sync_contact_directory after update of phone,full_name on public.nexa_customers
for each row when (old.phone is distinct from new.phone or old.full_name is distinct from new.full_name)
execute function nexa_private.sync_booking_directory_trigger();

create function nexa_private.sync_workspace_directory()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  form_key text;
  contact_id uuid;
  before_forms jsonb := coalesce(old.state->'bookingForms','{}');
  after_forms jsonb := coalesce(new.state->'bookingForms','{}');
begin
  if before_forms=after_forms then return null; end if;
  for form_key in select key from jsonb_object_keys(before_forms||after_forms) key
    where before_forms->key is distinct from after_forms->key
      and key ~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' loop
    select customer_id into contact_id from public.nexa_bookings where id=form_key::uuid;
    if found then perform nexa_private.sync_booking_directory(form_key::uuid,contact_id,after_forms->form_key); end if;
  end loop;
  return null;
end;
$$;
revoke all on function nexa_private.sync_workspace_directory() from public;
create trigger nexa_sync_workspace_directory after update of state on public.nexa_workspace_state
for each row execute function nexa_private.sync_workspace_directory();

create function nexa_private.sync_public_form_directory()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op='DELETE' then
    delete from nexa_private.customer_directory_sources where source_key='form:'||old.id::text;
  elsif new.submitted_at is not null then
    perform nexa_private.sync_customer_directory('form:'||new.id::text,new.profile->>'phone',new.profile->>'name',new.profile);
  end if;
  return null;
end;
$$;
revoke all on function nexa_private.sync_public_form_directory() from public;
create trigger nexa_sync_public_form_directory after insert or update of profile,submitted_at or delete on public.nexa_guest_links
for each row execute function nexa_private.sync_public_form_directory();

do $$
declare
  item record;
begin
  for item in select o.id, g from public.nexa_orders o cross join lateral jsonb_array_elements(o.legacy_detail->'guests') g
      where o.legacy_code is not null and nullif(g->>'id','') is not null order by o.created_at,o.id loop
    perform nexa_private.sync_customer_directory('legacy:'||item.id::text||':'||(item.g->>'id'),
      coalesce(nullif(item.g->>'phone',''),item.g->'profile'->>'phone'),item.g->>'name',item.g->'profile');
  end loop;
  for item in select b.id,b.customer_id,w.state->'bookingForms'->b.id::text as form
      from public.nexa_bookings b cross join public.nexa_workspace_state w where w.id=1 order by b.id loop
    perform nexa_private.sync_booking_directory(item.id,item.customer_id,item.form);
  end loop;
  for item in select id,profile from public.nexa_guest_links where submitted_at is not null order by submitted_at,id loop
    perform nexa_private.sync_customer_directory('form:'||item.id::text,item.profile->>'phone',item.profile->>'name',item.profile);
  end loop;
end;
$$;

create function public.nexa_read_customer_directory(p_after uuid default null)
returns table(id uuid,phone text,full_name text,profile jsonb)
language sql stable security definer set search_path = '' as $$
  select c.id,c.phone,c.full_name,c.profile from public.nexa_customer_directory c
  where (p_after is null or c.id>p_after)
    and exists(select 1 from nexa_private.customer_directory_sources s where s.customer_id=c.id)
  order by c.id limit 500;
$$;
revoke all on function public.nexa_read_customer_directory(uuid) from public, anon, authenticated;
grant execute on function public.nexa_read_customer_directory(uuid) to service_role;

commit;
