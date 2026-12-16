begin;

create or replace function public.nexa_cancel_unpaid_order(p_order_id uuid, p_version bigint)
returns void language plpgsql security definer set search_path = '' as $$
declare
  order_row public.nexa_orders%rowtype;
  workspace jsonb;
  actor_name text;
  actor_email text;
begin
  if not (select nexa_private.has_module('customer_service')) then
    raise exception 'No cancel access' using errcode = '42501';
  end if;

  select state into workspace from public.nexa_workspace_state where id = 1 for update;
  select * into order_row from public.nexa_orders where id = p_order_id for update;
  if not found then raise exception 'Order not found' using errcode = '22023'; end if;
  if p_version is distinct from order_row.edit_version then
    raise exception 'Order modified' using errcode = '40001';
  end if;

  if order_row.legacy_code is not null then
    if order_row.legacy_detail->>'cancelled' = 'true' then return; end if;
    update public.nexa_guest_links link set revoked_at = now()
    where link.revoked_at is null and link.submitted_at is null and exists (
      select 1 from jsonb_array_elements(order_row.legacy_detail->'guests') as g
      where link.id::text in (g->'guestLink'->>'id', workspace->'bookingForms'->(g->>'id')->'guestLink'->>'id')
    );
    update public.nexa_orders set guest_count = 0, total_vnd = 0,
      legacy_detail = legacy_detail || jsonb_build_object('cancelled', true, 'guests', (
        select coalesce(jsonb_agg(value || '{"status":"Đã hủy"}'::jsonb order by position), '[]'::jsonb)
        from jsonb_array_elements(order_row.legacy_detail->'guests') with ordinality as guests(value, position)
      ))
    where id = p_order_id;
  else
    update public.nexa_bookings set status = 'cancelled'
    where order_id = p_order_id and status <> 'cancelled';
    if not found then return; end if;
    update public.nexa_guest_links link set revoked_at = now()
    where link.revoked_at is null and link.submitted_at is null and exists (
      select 1 from public.nexa_bookings booking where booking.order_id = p_order_id
        and link.id::text = workspace->'bookingForms'->(booking.id::text)->'guestLink'->>'id'
    );
    update public.nexa_orders set guest_count = 0, total_vnd = 0, edit_version = edit_version + 1
    where id = p_order_id;
  end if;
  update public.nexa_workspace_state set revision = revision + 1 where id = 1;
  select raw_user_meta_data->>'full_name', email into actor_name, actor_email
    from auth.users where id = auth.uid();
  insert into public.nexa_order_history(order_id,actor_id,actor_name,actor_email,action,changes)
    values(p_order_id,auth.uid(),actor_name,actor_email,'order_cancelled','{"status":"Đã hủy"}');
end;
$$;

create or replace function public.nexa_tracking_prefill_customer(p_order uuid,p_departure uuid,p_phone text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  attempts integer;
begin
  if not exists (
    select 1 from public.nexa_orders o where o.id = p_order and o.departure_id = p_departure
      and ((o.legacy_code is not null and o.guest_count > 0 and o.legacy_detail->>'cancelled' is distinct from 'true')
        or (o.legacy_code is null and exists (
          select 1 from public.nexa_bookings b where b.order_id = o.id and b.status = 'confirmed'
        )))
  ) then return '{}'::jsonb; end if;

  insert into nexa_private.tracking_profile_attempts(order_id,slot,window_ends,failures)
    values(p_order,0,now()+interval '15 minutes',1)
    on conflict(order_id,slot) do update set
      failures=case when tracking_profile_attempts.window_ends<=now() then 1 else least(9,tracking_profile_attempts.failures+1) end,
      window_ends=case when tracking_profile_attempts.window_ends<=now() then now()+interval '15 minutes' else tracking_profile_attempts.window_ends end
    returning failures into attempts;
  if attempts > 8 then return jsonb_build_object('error','limited'); end if;
  return nexa_private.reusable_customer_profile(p_phone);
end;
$$;

commit;
