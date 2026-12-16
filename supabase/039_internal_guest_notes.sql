begin;

create table public.nexa_internal_guest_notes (
  order_id uuid not null references public.nexa_orders(id) on delete cascade,
  booking text not null,
  note text not null check (char_length(note) <= 10000),
  primary key (order_id, booking)
);

alter table public.nexa_internal_guest_notes enable row level security;
revoke all on public.nexa_internal_guest_notes from public, anon, authenticated;
grant select on public.nexa_internal_guest_notes to service_role;

create function public.nexa_write_internal_guest_notes(
  p_order text, p_bookings text[], p_note text, p_append boolean, p_request uuid,
  p_actor uuid, p_actor_name text, p_actor_email text,
  p_revision bigint default null, p_profile jsonb default null
) returns boolean language plpgsql security definer set search_path = '' as $$
declare
  chosen public.nexa_orders%rowtype;
  booking_key text;
  current_note text;
begin
  if p_actor is null or p_request is null or cardinality(p_bookings) not between 1 and 100
    or p_note is null or char_length(p_note) > 10000
    or (p_append and (btrim(p_note) = '' or char_length(p_note) > 1000))
    or (not p_append and cardinality(p_bookings) <> 1) then return false; end if;

  -- Match the existing profile writer's lock order.
  perform 1 from public.nexa_workspace_state where id = 1 for update;
  if p_order ~ '^NX-ORD-[0-9]+$' then
    select * into chosen from public.nexa_orders where legacy_code = p_order for update;
  elsif p_order ~* '^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$' then
    select * into chosen from public.nexa_orders where id = p_order::uuid and legacy_code is null for update;
  end if;
  if chosen.id is null then return false; end if;
  if exists (select 1 from public.nexa_order_history
    where order_id = chosen.id and actor_id = p_actor and action = 'internal_guest_note'
      and changes->>'request' = p_request::text) then return true; end if;

  foreach booking_key in array p_bookings loop
    if chosen.legacy_code is not null then
      if not exists (select 1 from jsonb_array_elements(chosen.legacy_detail->'guests') as g
        where g->>'id' = booking_key and g->>'status' <> 'Đã hủy') then return false; end if;
    elsif not exists (select 1 from public.nexa_bookings
      where order_id = chosen.id and id::text = booking_key and status <> 'cancelled') then return false;
    end if;
  end loop;
  if p_profile is not null and not public.nexa_save_internal_guest_profile(
    p_order, p_bookings[1], p_revision, p_profile, p_actor, p_actor_name, p_actor_email
  ) then return false; end if;

  for booking_key in select distinct unnest(p_bookings) loop
    select note into current_note from public.nexa_internal_guest_notes
      where order_id = chosen.id and booking = booking_key;
    current_note := case when p_append and coalesce(current_note, '') <> ''
      then current_note || chr(10) || p_note else p_note end;
    if char_length(current_note) > 10000 then
      raise exception 'Internal note is too long' using errcode = '22001';
    end if;
    insert into public.nexa_internal_guest_notes(order_id, booking, note)
      values (chosen.id, booking_key, current_note)
      on conflict (order_id, booking) do update set note = excluded.note;
  end loop;
  insert into public.nexa_order_history(order_id, actor_id, actor_name, actor_email, action, changes)
    values (chosen.id, p_actor, p_actor_name, p_actor_email, 'internal_guest_note',
      jsonb_build_object('bookings', p_bookings, 'request', p_request, 'append', p_append));
  return true;
end;
$$;

revoke all on function public.nexa_write_internal_guest_notes(text,text[],text,boolean,uuid,uuid,text,text,bigint,jsonb) from public, anon, authenticated;
grant execute on function public.nexa_write_internal_guest_notes(text,text[],text,boolean,uuid,uuid,text,text,bigint,jsonb) to service_role;

commit;
