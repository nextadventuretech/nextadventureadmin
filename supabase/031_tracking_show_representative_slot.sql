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
      g.ordinality=1 as is_representative,s.representative_name,s.representative_phone
    from source s
    cross join lateral jsonb_array_elements(coalesce(s.legacy_detail->'guests','[]')) with ordinality g
    where s.legacy_code is not null
    union all
    select row_number() over(order by (b.customer_id=s.representative_id) desc,b.id)::integer,
      b.id::text,b.status='confirmed',null,null,s.workspace,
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
      when f.slot=1 and f.is_representative and f.representative_name is not null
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

commit;
