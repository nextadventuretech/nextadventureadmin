begin;

create function public.nexa_update_customer_directory(p_id uuid, p_expected_name text, p_expected_phone text, p_name text, p_phone text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  customer public.nexa_customer_directory%rowtype;
  normalized text := nexa_private.directory_phone(p_phone);
  fields jsonb;
begin
  if normalized is null or p_name is null or length(btrim(p_name)) not between 1 and 120 then
    raise exception 'Invalid contact' using errcode = '22023';
  end if;
  perform 1 from public.nexa_workspace_state where id = 1 for update;
  select * into customer from public.nexa_customer_directory where id = p_id for update;
  if not found or not exists(select 1 from nexa_private.customer_directory_sources where customer_id = p_id) then
    return null;
  end if;
  if customer.phone is distinct from p_expected_phone or customer.full_name is distinct from p_expected_name then
    raise exception 'Customer changed' using errcode = '40001';
  end if;

  fields := jsonb_build_object('name', btrim(p_name), 'phone', normalized);
  update public.nexa_customer_directory set phone = normalized, full_name = btrim(p_name) where id = p_id;

  -- Update the current booking contact. Leave representatives, payments, and signed documents intact.
  with changed as (
    select o.id, jsonb_agg(
      case when s.customer_id is null then guest.value else guest.value || fields ||
        case when jsonb_typeof(guest.value->'profile') = 'object'
          then jsonb_build_object('profile', (guest.value->'profile') || fields) else '{}'::jsonb end end
      order by guest.ordinality) as guests
    from public.nexa_orders o
    cross join lateral jsonb_array_elements(o.legacy_detail->'guests') with ordinality guest
    left join nexa_private.customer_directory_sources s
      on s.source_key = 'legacy:' || o.id::text || ':' || (guest.value->>'id') and s.customer_id = p_id
    where o.legacy_code is not null
    group by o.id having count(s.customer_id) > 0
  )
  update public.nexa_orders o set legacy_detail = jsonb_set(o.legacy_detail, '{guests}', changed.guests)
    from changed where o.id = changed.id;

  update public.nexa_guest_links l set profile = l.profile || fields
  where exists(select 1 from nexa_private.customer_directory_sources s
    where s.customer_id = p_id and s.source_key = 'form:' || l.id::text);

  update public.nexa_workspace_state w
  set revision = revision + 1,
      state = jsonb_set(coalesce(w.state, '{}'::jsonb), '{bookingForms}',
        coalesce(w.state->'bookingForms', '{}'::jsonb) || coalesce((
          select jsonb_object_agg(b.id::text, coalesce(w.state->'bookingForms'->b.id::text, '{}'::jsonb) || fields ||
            case when jsonb_typeof(w.state->'bookingForms'->b.id::text->'profile') = 'object' then
              jsonb_build_object('profile', (w.state->'bookingForms'->b.id::text->'profile') || fields)
            else '{}'::jsonb end)
          from public.nexa_bookings b
          join nexa_private.customer_directory_sources s on s.source_key = 'booking:' || b.id::text
          where s.customer_id = p_id
        ), '{}'::jsonb))
  where w.id = 1;

  return jsonb_build_object('id', p_id, 'phone', normalized, 'full_name', btrim(p_name));
end;
$$;
revoke all on function public.nexa_update_customer_directory(uuid,text,text,text,text) from public, anon, authenticated;
grant execute on function public.nexa_update_customer_directory(uuid,text,text,text,text) to service_role;

commit;
