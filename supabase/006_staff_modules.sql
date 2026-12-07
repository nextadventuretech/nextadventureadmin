begin;

-- NULL preserves memberships created by older versions.
alter table public.nexa_staff add column modules public.nexa_staff_role[];
alter table public.nexa_staff add constraint nexa_staff_module_types check (
  modules is null or (
    array_position(modules, null) is null
    and modules <@ array['customer_service','operations','accounting']::public.nexa_staff_role[]
  )
);
grant update (modules) on public.nexa_staff to service_role;

create function nexa_private.staff_modules()
returns public.nexa_staff_role[]
language sql stable security definer set search_path = ''
as $$
  select case
    when role = 'owner' then array['owner','customer_service','operations','accounting']::public.nexa_staff_role[]
    else coalesce(modules, array[role])
  end
  from public.nexa_staff
  where user_id = (select auth.uid()) and active
$$;
revoke all on function nexa_private.staff_modules() from public;
grant execute on function nexa_private.staff_modules() to authenticated;

-- Keep the order RPC compatible with the original role check.
create or replace function nexa_private.staff_role()
returns public.nexa_staff_role
language sql stable security definer set search_path = ''
as $$
  select case
    when 'owner' = any(modules) then 'owner'::public.nexa_staff_role
    when 'operations' = any(modules) then 'operations'::public.nexa_staff_role
    when 'customer_service' = any(modules) then 'customer_service'::public.nexa_staff_role
    when 'accounting' = any(modules) then 'accounting'::public.nexa_staff_role
  end
  from (select nexa_private.staff_modules() as modules) permissions
$$;

alter policy nexa_staff_read_orders on public.nexa_orders using (
  (select nexa_private.staff_modules()) && array['operations','accounting']::public.nexa_staff_role[]
  or ((select nexa_private.staff_modules()) @> array['customer_service']::public.nexa_staff_role[]
      and created_by = (select auth.uid()))
);

create function public.nexa_list_staff_module_accounts()
returns table (user_id uuid, email text, role public.nexa_staff_role, active boolean, modules public.nexa_staff_role[])
language sql stable security definer set search_path = ''
as $$
  select staff.user_id, users.email::text, staff.role, staff.active, staff.modules
  from public.nexa_staff staff
  join auth.users users on users.id = staff.user_id
  order by users.email, staff.user_id
$$;
revoke all on function public.nexa_list_staff_module_accounts() from public, anon, authenticated;
grant execute on function public.nexa_list_staff_module_accounts() to service_role;

commit;
