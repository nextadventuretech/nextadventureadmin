begin;

alter table public.nexa_orders add column edit_version bigint not null default 0;

create function nexa_private.bump_legacy_order_version()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.legacy_detail is distinct from old.legacy_detail then
    new.edit_version := old.edit_version + 1;
  end if;
  return new;
end;
$$;
create trigger nexa_legacy_order_version before update of legacy_detail on public.nexa_orders
for each row execute function nexa_private.bump_legacy_order_version();
revoke all on function nexa_private.bump_legacy_order_version() from public;

create function public.nexa_order_edit_details(p_order_id uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'version', orders.edit_version,
    'name', coalesce(orders.legacy_detail->>'rep', customer.full_name),
    'phone', coalesce(orders.legacy_detail->>'phone', customer.phone),
    'source', orders.source
  )
  from public.nexa_orders orders
  left join public.nexa_customers customer on customer.id = orders.representative_id
  where orders.id = p_order_id
    and (
      (select nexa_private.staff_role()) in ('owner', 'operations')
      or ((select nexa_private.staff_role()) = 'customer_service' and orders.created_by = (select auth.uid()))
    )
$$;

create function public.nexa_update_order_contact(
  p_order_id uuid, p_version bigint, p_name text, p_phone text, p_source text
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  current_order public.nexa_orders%rowtype;
  viewer_role public.nexa_staff_role := nexa_private.staff_role();
  contact_id uuid;
begin
  if viewer_role is null or viewer_role not in ('owner', 'operations', 'customer_service')
     or not exists (select 1 from public.nexa_orders where id = p_order_id
       and (viewer_role in ('owner', 'operations') or created_by = auth.uid())) then
    raise exception 'No edit access' using errcode = '42501';
  end if;
  p_name := btrim(p_name);
  p_phone := regexp_replace(p_phone, '[[:space:]().-]', '', 'g');
  p_source := nullif(btrim(p_source), '');
  if p_version is null or p_name is null or length(p_name) not between 1 and 120
    or p_phone is null or p_phone !~ '^[+]?[0-9]{8,15}$' or length(p_source) > 120 then
    raise exception 'Invalid contact' using errcode = '22023';
  end if;
  -- Follow the workspace trigger's lock order for legacy edits.
  if exists (select 1 from public.nexa_orders where id = p_order_id and legacy_code is not null) then
    perform 1 from public.nexa_workspace_state where id = 1 for update;
  end if;
  select * into current_order from public.nexa_orders where id = p_order_id for update;
  if not found or (viewer_role = 'customer_service' and current_order.created_by is distinct from auth.uid()) then
    raise exception 'No edit access' using errcode = '42501';
  end if;
  if current_order.edit_version <> p_version then
    raise exception 'Order modified' using errcode = '40001';
  end if;
  if current_order.legacy_code is not null then
    update public.nexa_orders set source = p_source, legacy_detail = legacy_detail ||
      jsonb_build_object('rep', p_name, 'phone', p_phone, 'source', coalesce(p_source, ''))
    where id = p_order_id;
    update public.nexa_workspace_state set revision = revision + 1 where id = 1;
  else
    contact_id := current_order.representative_id;
    if not exists (select 1 from public.nexa_customers where id = contact_id and full_name = p_name and phone = p_phone) then
      insert into public.nexa_customers (full_name, phone) values (p_name, p_phone) returning id into contact_id;
    end if;
    update public.nexa_orders set representative_id = contact_id, source = p_source, edit_version = edit_version + 1
    where id = p_order_id;
  end if;
  return public.nexa_order_edit_details(p_order_id);
end;
$$;

revoke all on function public.nexa_order_edit_details(uuid) from public, anon;
revoke all on function public.nexa_update_order_contact(uuid,bigint,text,text,text) from public, anon;
grant execute on function public.nexa_order_edit_details(uuid) to authenticated;
grant execute on function public.nexa_update_order_contact(uuid,bigint,text,text,text) to authenticated;

commit;
