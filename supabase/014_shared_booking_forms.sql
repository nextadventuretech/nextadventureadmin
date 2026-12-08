begin;

-- The cancellation procedure already locks the workspace row before bookings.
create function nexa_private.guard_booking_form_cancellation()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  workspace jsonb;
begin
  if new.status = 'cancelled' and old.status is distinct from new.status then
    select state into workspace from public.nexa_workspace_state where id = 1;
    if coalesce(workspace->'bookingForms'->(old.id::text), '{}'::jsonb) ? 'guestLink'
      or coalesce(workspace->'documents', '{}'::jsonb) ? (old.id::text) then
      raise exception 'Booking has an active form link or signed document' using errcode = 'P0010';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function nexa_private.guard_booking_form_cancellation() from public;
create trigger nexa_guard_booking_form_cancellation
before update of status on public.nexa_bookings
for each row execute function nexa_private.guard_booking_form_cancellation();

create function nexa_private.guard_cancelled_booking_forms()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (
    select 1 from (
      select key from jsonb_each(coalesce(new.state->'bookingForms', '{}'::jsonb)) row
      where row.value is distinct from old.state->'bookingForms'->row.key
      union
      select key from jsonb_each(coalesce(new.state->'documents', '{}'::jsonb)) row
      where row.value is distinct from old.state->'documents'->row.key
    ) changed
    join public.nexa_bookings booking on booking.id::text = changed.key
    where booking.status = 'cancelled'
  ) then
    raise exception 'Booking is cancelled' using errcode = 'P0010';
  end if;
  return new;
end;
$$;
revoke all on function nexa_private.guard_cancelled_booking_forms() from public;
create trigger nexa_guard_cancelled_booking_forms
before update of state on public.nexa_workspace_state
for each row execute function nexa_private.guard_cancelled_booking_forms();

commit;
