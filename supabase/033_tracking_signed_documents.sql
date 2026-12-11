begin;

create function public.nexa_tracking_document_context(p_order uuid,p_departure uuid,p_slot integer)
returns jsonb language sql stable security definer set search_path='' as $$
  with source as (
    select o.*,d.tour,d.departure_date,w.state as workspace
    from public.nexa_orders o join public.nexa_departures d on d.id=o.departure_id
    cross join public.nexa_workspace_state w
    where o.id=p_order and d.id=p_departure and w.id=1
  ), candidates as (
    select g.ordinality::integer as slot,g.value->>'id' as booking,
      g.value->>'status'='Xác nhận' as active,g.value->'profile' as profile,
      g.value->'guestLink'->>'id' as link,g.value->'price' as price,
      g.value->'deposit' as deposit,g.value->'paid' as base_paid
    from source s cross join lateral jsonb_array_elements(coalesce(s.legacy_detail->'guests','[]')) with ordinality g
    where s.legacy_code is not null
    union all
    select row_number() over(order by (b.customer_id=s.representative_id) desc,b.id)::integer,b.id::text,
      b.status='confirmed',s.workspace->'bookingForms'->b.id::text->'profile',
      s.workspace->'bookingForms'->b.id::text->'guestLink'->>'id',to_jsonb(b.price_vnd),
      b.detail_options->'deposit',null
    from source s join public.nexa_bookings b on b.order_id=s.id where s.legacy_code is null
  )
  select jsonb_build_object('slot',c.slot,'booking',c.booking,'order',coalesce(s.legacy_code,s.id::text),
    'tour',s.tour,'date',s.departure_date,'price',c.price,'deposit',c.deposit,
    'paid',coalesce((c.base_paid #>> '{}')::numeric,(
      select sum((allocation->>'amount')::numeric)
      from jsonb_array_elements(coalesce(s.workspace->'payments','[]')) payment
      cross join lateral jsonb_array_elements(coalesce(payment->'allocations','[]')) allocation
      where payment->>'order'=coalesce(s.legacy_code,s.id::text) and allocation->>'booking'=c.booking
    ),0),
    'templates',coalesce(s.workspace->'templates','{}'::jsonb))
  from source s cross join candidates c
  where c.active and nullif(c.booking,'') is not null
    and not coalesce(s.workspace->'documents','{}') ? c.booking
    and (c.slot=p_slot or (p_slot is null and c.slot>1
      and coalesce(jsonb_typeof(c.profile),'null')='null'
      and (s.legacy_code is null or not coalesce(s.workspace->'bookingForms','{}') ? c.booking)
      and not exists(select 1 from public.nexa_guest_links l
        where l.id::text=c.link and l.revoked_at is null and l.submitted_at is not null)))
  order by c.slot limit 1
$$;

create function public.nexa_tracking_view_slot(p_order uuid,p_departure uuid,p_slot integer,p_phone text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  result jsonb;
  documents jsonb;
begin
  result:=public.nexa_edit_tracking_slot(p_order,p_departure,p_slot,p_phone);
  if result ? 'profile' then
    select w.state->'documents'->g.booking into documents
    from nexa_private.tracking_filled_slots(p_order,p_departure) g
    cross join public.nexa_workspace_state w where w.id=1 and g.slot=p_slot;
    return result || jsonb_build_object('documents',documents);
  end if;
  return result;
end;
$$;

create function public.nexa_tracking_sign_documents(p_order uuid,p_departure uuid,p_slot integer,p_phone text,
  p_version text,p_submission uuid,p_profile jsonb,p_context jsonb,p_documents jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  history record;
  result jsonb;
  slot_number integer;
begin
  perform 1 from public.nexa_workspace_state where id=1 for update;
  perform 1 from public.nexa_orders where id=p_order and departure_id=p_departure for update;
  if not found then return jsonb_build_object('error','changed'); end if;

  select h.id,h.changes into history from public.nexa_order_history h
  where h.order_id=p_order and h.action='tracking_profile' and h.changes->>'submission'=p_submission::text;
  if found then
    if history.changes->>'documentsSigned'='true' and history.changes->>'booking'=p_context->>'booking' then
      return jsonb_build_object('slot',history.changes->'slot');
    end if;
    return jsonb_build_object('error','changed');
  end if;
  if p_context is null or public.nexa_tracking_document_context(p_order,p_departure,p_slot) is distinct from p_context then
    return jsonb_build_object('error','changed');
  end if;

  if p_slot is null then
    slot_number:=public.nexa_submit_tracking_guest(p_order,p_departure,p_submission,p_profile);
  else
    result:=public.nexa_edit_tracking_slot(p_order,p_departure,p_slot,p_phone,p_version,p_profile,p_submission);
    if result ? 'error' then return result; end if;
    slot_number:=(result->>'slot')::integer;
  end if;

  select h.id,h.changes into history from public.nexa_order_history h
  where h.order_id=p_order and h.action='tracking_profile' and h.changes->>'submission'=p_submission::text;
  if slot_number is distinct from (p_context->>'slot')::integer
    or history.changes->>'booking' is distinct from p_context->>'booking' then
    raise exception 'Tracking document booking changed' using errcode='40001';
  end if;

  update public.nexa_workspace_state set
    state=state||jsonb_build_object('documents',coalesce(state->'documents','{}') ||
      jsonb_build_object(p_context->>'booking',p_documents||jsonb_build_object('at',now()))),
    revision=revision+1 where id=1;
  update public.nexa_order_history set changes=changes||jsonb_build_object('documentsSigned',true) where id=history.id;
  return jsonb_build_object('slot',slot_number);
end;
$$;

revoke all on function public.nexa_tracking_document_context(uuid,uuid,integer),
  public.nexa_tracking_view_slot(uuid,uuid,integer,text),
  public.nexa_tracking_sign_documents(uuid,uuid,integer,text,text,uuid,jsonb,jsonb,jsonb)
  from public,anon,authenticated;
grant execute on function public.nexa_tracking_document_context(uuid,uuid,integer),
  public.nexa_tracking_view_slot(uuid,uuid,integer,text),
  public.nexa_tracking_sign_documents(uuid,uuid,integer,text,text,uuid,jsonb,jsonb,jsonb) to service_role;

commit;
