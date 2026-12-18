begin;

create or replace function nexa_private.tracking_filled_slots(p_order uuid,p_departure uuid)
returns table(slot integer,booking text,active boolean,profile jsonb,link text,signed boolean)
language sql stable set search_path='' as $$
  with source as (
    select o.*,coalesce(w.state,'{}'::jsonb) as workspace,
      nullif(btrim(coalesce(o.legacy_detail->>'rep',c.full_name)),'') as representative_name,
      nexa_private.directory_phone(coalesce(o.legacy_detail->>'phone',c.phone)) as representative_phone
    from public.nexa_orders o
    cross join public.nexa_workspace_state w
    left join public.nexa_customers c on c.id=o.representative_id
    where o.id=p_order and o.departure_id=p_departure and w.id=1
  ), candidates as (
    select g.ordinality::integer as slot,g.value->>'id' as booking,
      g.value->>'status'='Xác nhận' as active,g.value->'profile' as legacy_profile,
      g.value->'guestLink'->>'id' as legacy_link,s.workspace,
      g.value->>'trackingClearedAt' as cleared_at,
      g.ordinality=1 as is_representative,s.representative_name,s.representative_phone
    from source s
    cross join lateral jsonb_array_elements(coalesce(s.legacy_detail->'guests','[]')) with ordinality g
    where s.legacy_code is not null
    union all
    select row_number() over(order by (b.customer_id=s.representative_id) desc,b.id)::integer,
      b.id::text,b.status='confirmed',null,null,s.workspace,
      s.workspace->'bookingForms'->b.id::text->>'trackingClearedAt',
      b.customer_id=s.representative_id,s.representative_name,s.representative_phone
    from source s join public.nexa_bookings b on b.order_id=s.id where s.legacy_code is null
  ), filled as (
    select c.*,coalesce(c.legacy_link,c.workspace->'bookingForms'->c.booking->'guestLink'->>'id') as link,
      coalesce(nullif(c.workspace->'bookingForms'->c.booking->'profile','null'),
        nullif(c.legacy_profile,'null'),l.profile) as stored_profile
    from candidates c left join public.nexa_guest_links l
      on l.id::text=coalesce(c.legacy_link,c.workspace->'bookingForms'->c.booking->'guestLink'->>'id')
      and l.submitted_at is not null and l.revoked_at is null
  ), resolved as (
    select f.*,case
      when jsonb_typeof(f.stored_profile)='object'
        and nullif(btrim(f.stored_profile->>'name'),'') is not null
        and nexa_private.directory_phone(f.stored_profile->>'phone') is not null
        then f.stored_profile
      when f.cleared_at is null and f.slot=1 and f.is_representative and f.representative_name is not null
        and f.representative_phone is not null
        then nexa_private.reusable_customer_profile(f.representative_phone,f.representative_name)
          || case when jsonb_typeof(f.stored_profile)='object' then f.stored_profile else '{}'::jsonb end
          || jsonb_build_object('name',f.representative_name,'phone',f.representative_phone,'consent','tracking-v1')
      end as current_profile
    from filled f
  )
  select r.slot,r.booking,r.active,r.current_profile,r.link,coalesce(r.workspace->'documents','{}') ? r.booking
  from resolved r
  where r.active and r.booking is not null and r.current_profile is not null
$$;

create or replace function public.nexa_tracking_document_context(p_order uuid,p_departure uuid,p_slot integer)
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
      g.value->'deposit' as deposit,g.value->'paid' as base_paid,g.value->>'trackingClearedAt' as cleared_at
    from source s cross join lateral jsonb_array_elements(coalesce(s.legacy_detail->'guests','[]')) with ordinality g
    where s.legacy_code is not null
    union all
    select row_number() over(order by (b.customer_id=s.representative_id) desc,b.id)::integer,b.id::text,
      b.status='confirmed',s.workspace->'bookingForms'->b.id::text->'profile',
      s.workspace->'bookingForms'->b.id::text->'guestLink'->>'id',to_jsonb(b.price_vnd),
      b.detail_options->'deposit',null,s.workspace->'bookingForms'->b.id::text->>'trackingClearedAt'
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
    || case when c.cleared_at is not null then jsonb_build_object('slotReset',c.cleared_at) else '{}'::jsonb end
  from source s cross join candidates c
  where c.active and nullif(c.booking,'') is not null
    and not coalesce(s.workspace->'documents','{}') ? c.booking
    and (c.slot=p_slot or (p_slot is null and (c.slot>1 or c.cleared_at is not null)
      and coalesce(jsonb_typeof(c.profile),'null')='null'
      and (s.legacy_code is null or not coalesce(s.workspace->'bookingForms','{}') ? c.booking)
      and not exists(select 1 from public.nexa_guest_links l
        where l.id::text=c.link and l.revoked_at is null and l.submitted_at is not null)))
  order by c.slot limit 1
$$;

create or replace function public.nexa_submit_tracking_guest(p_order uuid, p_departure uuid, p_submission uuid, p_profile jsonb)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  chosen public.nexa_orders%rowtype;
  workspace jsonb;
  booking_key text;
  link_id text;
  context jsonb;
  slot integer;
  phone text := nexa_private.directory_phone(p_profile->>'phone');
begin
  if p_submission is null or jsonb_typeof(p_profile) is distinct from 'object'
    or phone is null or length(coalesce(btrim(p_profile->>'name'),'')) not between 1 and 120 then
    raise exception 'Invalid tracking profile' using errcode = '22023';
  end if;
  p_profile := nexa_private.reusable_customer_profile(phone,p_profile->>'name')
    || (select coalesce(jsonb_object_agg(key,value),'{}') from jsonb_each(p_profile)
        where jsonb_typeof(value)='string' and nullif(btrim(value #>> '{}'),'') is not null)
    || jsonb_build_object('phone',phone,'consent','tracking-v1');
  if coalesce(p_profile->>'dob','') !~ '^\d{4}-\d{2}-\d{2}$' then
    raise exception 'Missing guest date of birth' using errcode='22023';
  end if;
  select state into workspace from public.nexa_workspace_state where id=1 for update;
  if not found then raise exception 'Workspace unavailable'; end if;
  select * into chosen from public.nexa_orders
    where id=p_order and departure_id=p_departure for update;
  if not found then return null; end if;

  select (changes->>'slot')::integer into slot from public.nexa_order_history
    where order_id=p_order and action='tracking_profile' and changes->>'submission'=p_submission::text
    limit 1;
  if found then return slot; end if;

  context:=public.nexa_tracking_document_context(p_order,p_departure,null);
  if context is null then return null; end if;
  booking_key:=context->>'booking';
  slot:=(context->>'slot')::integer;
  if chosen.legacy_code is not null then
    link_id:=chosen.legacy_detail->'guests'->(slot-1)->'guestLink'->>'id';
    update public.nexa_orders
      set legacy_detail=jsonb_set(legacy_detail,array['guests',(slot-1)::text],
        (legacy_detail->'guests'->(slot-1)) || jsonb_build_object(
          'name',p_profile->>'name','phone',phone,'profile',p_profile))
      where id=p_order;
    update public.nexa_workspace_state set revision=revision+1 where id=1;
  else
    link_id:=workspace->'bookingForms'->booking_key->'guestLink'->>'id';
    update public.nexa_workspace_state set revision=revision+1,
      state=jsonb_set(coalesce(state,'{}'),'{bookingForms}',
        coalesce(state->'bookingForms','{}') || jsonb_build_object(booking_key,
          coalesce(state->'bookingForms'->booking_key,'{}') || jsonb_build_object('name',p_profile->>'name','phone',phone,'profile',p_profile)))
      where id=1;
    update public.nexa_orders set edit_version=edit_version+1 where id=p_order;
  end if;
  perform nexa_private.sync_tracking_link(link_id,p_profile);
  insert into public.nexa_order_history(order_id,actor_name,action,changes)
    values(p_order,'Khách gửi qua portal','tracking_profile',
      jsonb_build_object('booking',booking_key,'slot',slot,'submission',p_submission));
  return slot;
end;
$$;

create table nexa_private.cleared_guest_documents (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.nexa_orders(id) on delete cascade,
  booking text not null,
  cleared_at timestamptz not null,
  documents jsonb not null
);

alter table nexa_private.cleared_guest_documents enable row level security;
revoke all on nexa_private.cleared_guest_documents from public,anon,authenticated;

create function public.nexa_clear_internal_guest_profile(
  p_order text,p_booking text,p_revision bigint,p_actor uuid,p_actor_name text,p_actor_email text
) returns boolean language plpgsql security definer set search_path='' as $$
declare
  workspace jsonb;
  current_revision bigint;
  chosen public.nexa_orders%rowtype;
  guest jsonb;
  cleared_slot integer;
  active boolean;
  cleared_at timestamptz;
  cleared_fields jsonb;
  old_documents jsonb;
begin
  if p_actor is null or nullif(btrim(p_booking),'') is null then return false; end if;
  select state,revision into workspace,current_revision from public.nexa_workspace_state where id=1 for update;
  if not found or current_revision is distinct from p_revision then
    raise exception 'Workspace changed' using errcode='40001';
  end if;
  if p_order ~ '^NX-ORD-[0-9]+$' then
    select * into chosen from public.nexa_orders where legacy_code=p_order for update;
  elsif p_order ~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then
    select * into chosen from public.nexa_orders where id=p_order::uuid and legacy_code is null for update;
  end if;
  if chosen.id is null then return false; end if;
  if chosen.legacy_code is not null then
    select g.value,g.ordinality::integer,g.value->>'status'='Xác nhận' into guest,cleared_slot,active
      from jsonb_array_elements(chosen.legacy_detail->'guests') with ordinality g where g.value->>'id'=p_booking;
  else
    select b.position,b.status='confirmed' into cleared_slot,active from (
      select id,status,row_number() over(order by (customer_id=chosen.representative_id) desc,id)::integer as position
      from public.nexa_bookings where order_id=chosen.id
    ) b where b.id::text=p_booking;
  end if;
  if active is distinct from true then return false; end if;

  cleared_at:=clock_timestamp();
  cleared_fields:=jsonb_build_object('name','Khách '||cleared_slot,'phone','','trackingClearedAt',cleared_at);
  old_documents:=workspace->'documents'->p_booking;
  if jsonb_typeof(old_documents)='object' then
    insert into nexa_private.cleared_guest_documents(order_id,booking,cleared_at,documents)
      values(chosen.id,p_booking,cleared_at,old_documents);
  end if;
  update public.nexa_guest_links set revoked_at=coalesce(revoked_at,now()),profile=null
    where id::text in (
      guest->'guestLink'->>'id',workspace->'bookingForms'->p_booking->'guestLink'->>'id'
    );
  delete from public.nexa_internal_guest_notes where order_id=chosen.id and booking=p_booking;

  if chosen.legacy_code is not null then
    update public.nexa_orders set edit_version=edit_version+1,
      legacy_detail=jsonb_set(legacy_detail,array['guests',(cleared_slot-1)::text],
        (guest-array['profile','guestLink','customerId']) || cleared_fields)
      where id=chosen.id;
  else
    update public.nexa_orders set edit_version=edit_version+1 where id=chosen.id;
  end if;
  update public.nexa_workspace_state set revision=revision+1,
    state=workspace || jsonb_build_object(
      'documents',coalesce(workspace->'documents','{}')-p_booking,
      'bookingForms',(coalesce(workspace->'bookingForms','{}')-p_booking) ||
        case when chosen.legacy_code is null then jsonb_build_object(p_booking,cleared_fields) else '{}'::jsonb end
    ) where id=1;
  delete from nexa_private.tracking_profile_attempts where order_id=chosen.id and slot=cleared_slot;
  insert into public.nexa_order_history(order_id,actor_id,actor_name,actor_email,action,changes)
    values(chosen.id,p_actor,p_actor_name,p_actor_email,'clear_guest_profile',
      jsonb_build_object('booking',p_booking,'slot',cleared_slot,'archivedDocuments',coalesce(jsonb_typeof(old_documents)='object',false)));
  return true;
end;
$$;

create function public.nexa_tracking_slot_state(p_order uuid,p_departure uuid)
returns jsonb language sql stable security definer set search_path='' as $$
  select jsonb_build_object('slots',public.nexa_list_tracking_slots(p_order,p_departure),
    'canAdd',public.nexa_tracking_document_context(p_order,p_departure,null) is not null)
$$;

revoke all on function public.nexa_clear_internal_guest_profile(text,text,bigint,uuid,text,text),
  public.nexa_tracking_slot_state(uuid,uuid) from public,anon,authenticated;
grant execute on function public.nexa_clear_internal_guest_profile(text,text,bigint,uuid,text,text),
  public.nexa_tracking_slot_state(uuid,uuid) to service_role;

commit;

