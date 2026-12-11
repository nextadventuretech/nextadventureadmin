begin;

alter table public.nexa_customer_directory add column customer_number bigint;
create sequence public.nexa_customer_number_seq as bigint;
alter sequence public.nexa_customer_number_seq owned by public.nexa_customer_directory.customer_number;

-- These records have no creation timestamp. Use UUID order for a deterministic backfill.
with numbered as (
  select id, row_number() over (order by id) as customer_number
  from public.nexa_customer_directory
)
update public.nexa_customer_directory c set customer_number=numbered.customer_number
from numbered where numbered.id=c.id;

select setval('public.nexa_customer_number_seq',
  coalesce(max(customer_number),1), count(*)>0) from public.nexa_customer_directory;

alter table public.nexa_customer_directory
  alter column customer_number set default nextval('public.nexa_customer_number_seq'),
  alter column customer_number set not null,
  add constraint nexa_customer_directory_number_unique unique(customer_number),
  add column customer_code text generated always as (
    'NX-KH-' || lpad(customer_number::text, greatest(6, length(customer_number::text)), '0')
  ) stored;

revoke all on sequence public.nexa_customer_number_seq from public, anon, authenticated;
grant usage on sequence public.nexa_customer_number_seq to service_role;

drop function public.nexa_read_customer_directory(uuid);
create function public.nexa_read_customer_directory(p_after uuid default null)
returns table(id uuid,phone text,full_name text,profile jsonb,customer_code text)
language sql stable security definer set search_path='' as $$
  select c.id,c.phone,c.full_name,c.profile,c.customer_code from public.nexa_customer_directory c
  where (p_after is null or c.id>p_after)
    and exists(select 1 from nexa_private.customer_directory_sources s where s.customer_id=c.id)
  order by c.id limit 500;
$$;
revoke all on function public.nexa_read_customer_directory(uuid) from public, anon, authenticated;
grant execute on function public.nexa_read_customer_directory(uuid) to service_role;

commit;
