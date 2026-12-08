begin;

create function public.nexa_record_booking_payment(
  p_booking uuid, p_receipt uuid, p_amount bigint, p_note text
)
returns bigint language plpgsql security definer set search_path = '' as $$
declare
  workspace jsonb;
  revision_number bigint;
  booking_row public.nexa_bookings%rowtype;
  paid numeric;
  payer text;
  receipt jsonb;
begin
  if nexa_private.staff_role() is distinct from 'owner'
    then raise exception 'No payment access' using errcode = '42501'; end if;
  if p_receipt is null or p_amount is null or p_amount < 1 or length(p_note) > 500
    then raise exception 'Invalid payment' using errcode = '22023'; end if;

  select state, revision into strict workspace, revision_number
  from public.nexa_workspace_state where id = 1 for update;
  select * into booking_row from public.nexa_bookings where id = p_booking for update;
  if not found or booking_row.status is distinct from 'confirmed'
    then raise exception 'Booking unavailable' using errcode = 'P0010'; end if;
  select item into receipt from jsonb_array_elements(coalesce(workspace->'payments','[]')) item
  where item->>'id' = p_receipt::text;
  if found then
    if receipt->>'order' = booking_row.order_id::text and receipt->>'amount' = p_amount::text
      and receipt->'allocations'->0->>'booking' = p_booking::text then return revision_number; end if;
    raise exception 'Receipt already used' using errcode = '22023';
  end if;

  select coalesce(sum((allocation->>'amount')::numeric),0) into paid
  from jsonb_array_elements(coalesce(workspace->'payments','[]')) payment
  cross join lateral jsonb_array_elements(coalesce(payment->'allocations','[]')) allocation
  where payment->>'order' = booking_row.order_id::text and allocation->>'booking' = p_booking::text;
  if paid + p_amount > booking_row.price_vnd
    then raise exception 'Amount exceeds balance' using errcode = 'P0010'; end if;
  select full_name into payer from public.nexa_customers where id = booking_row.customer_id;

  update public.nexa_workspace_state
  set state = coalesce(workspace, '{}'::jsonb) || jsonb_build_object(
    'payments', coalesce(workspace->'payments','[]') || jsonb_build_array(jsonb_build_object(
      'id', p_receipt, 'order', booking_row.order_id, 'payer', payer,
      'amount', p_amount, 'ref', coalesce(p_note, ''), 'at', now(),
      'allocations', jsonb_build_array(jsonb_build_object('booking', p_booking, 'amount', p_amount))
    ))
  ), revision = revision_number + 1 where id = 1;
  return revision_number + 1;
end;
$$;
revoke all on function public.nexa_record_booking_payment(uuid,uuid,bigint,text) from public, anon;
grant execute on function public.nexa_record_booking_payment(uuid,uuid,bigint,text) to authenticated;

commit;
