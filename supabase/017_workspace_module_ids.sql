-- Additive so existing assignments and historical orders keep their original values.
alter type public.nexa_staff_role add value if not exists 'customers';
alter type public.nexa_staff_role add value if not exists 'settings';

alter table public.nexa_staff drop constraint nexa_staff_module_types;
alter table public.nexa_staff add constraint nexa_staff_module_types check (
  modules is null or (
    array_position(modules, null) is null
    and not ('owner' = any(modules))
  )
);

create or replace function nexa_private.staff_modules()
returns public.nexa_staff_role[]
language sql stable security definer set search_path = ''
as $$
  select case when role = 'owner' then enum_range(null::public.nexa_staff_role)
    else coalesce(modules, array[role]) end
  from public.nexa_staff
  where user_id = (select auth.uid()) and active
$$;
