begin;

grant select, insert on public.nexa_staff to service_role;

create function public.nexa_list_staff_accounts()
returns table (user_id uuid, email text, role public.nexa_staff_role, active boolean)
language sql stable security definer set search_path = ''
as $$
  select staff.user_id, users.email::text, staff.role, staff.active
  from public.nexa_staff staff
  join auth.users users on users.id = staff.user_id
  order by users.email, staff.user_id
$$;

revoke all on function public.nexa_list_staff_accounts() from public, anon, authenticated;
grant execute on function public.nexa_list_staff_accounts() to service_role;

commit;
